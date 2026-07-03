import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import {
  AuthConfig,
  AuthDuration,
  AuthMessage,
  JwtSecret,
  TokenExpiry,
} from './enums/auth.enum';

interface JwtPayload {
  sub: string;
  email: string;
}

interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async register(dto: RegisterDto) {
    const userExists = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });

    if (userExists) {
      throw new BadRequestException(AuthMessage.EMAIL_EXISTS);
    }

    const hashedPassword = await bcrypt.hash(
      dto.password,
      AuthConfig.BCRYPT_ROUNDS,
    );

    const newUser = await this.prisma.user.create({
      data: {
        email: dto.email,
        passwordHash: hashedPassword,
        profile: {
          create: {
            handle: this.generateHandle(dto.email),
            displayName: this.buildDisplayName(dto.firstName, dto.lastName),
            bio: dto.bio ?? null,
          },
        },
      },
      select: { id: true },
    });

    return {
      message: AuthMessage.USER_REGISTERED,
      userId: newUser.id,
    };
  }

  async login(dto: LoginDto): Promise<AuthTokens> {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });

    if (!user) {
      throw new UnauthorizedException(AuthMessage.INVALID_CREDENTIALS);
    }

    const isPasswordValid = await bcrypt.compare(
      dto.password,
      user.passwordHash,
    );

    if (!isPasswordValid) {
      throw new UnauthorizedException(AuthMessage.INVALID_CREDENTIALS);
    }

    const tokens = await this.generateTokens(user.id, user.email);
    await this.storeRefreshToken(user.id, tokens.refreshToken);

    return tokens;
  }

  async refresh(refreshToken: string): Promise<AuthTokens> {
    const payload = await this.verifyRefreshToken(refreshToken);
    const storedToken = await this.findActiveRefreshToken(
      payload.sub,
      refreshToken,
    );

    if (!storedToken) {
      throw new UnauthorizedException(AuthMessage.INVALID_REFRESH_TOKEN);
    }

    await this.prisma.refreshToken.update({
      where: { id: storedToken.id },
      data: { revokedAt: new Date() },
    });

    const tokens = await this.generateTokens(
      storedToken.user.id,
      storedToken.user.email,
    );
    await this.storeRefreshToken(storedToken.user.id, tokens.refreshToken);

    return tokens;
  }

  async revokeToken(refreshToken: string): Promise<void> {
    const payload = await this.verifyRefreshToken(refreshToken).catch(
      () => null,
    );

    if (!payload) {
      return;
    }

    const storedToken = await this.findActiveRefreshToken(
      payload.sub,
      refreshToken,
    );

    if (!storedToken) {
      return;
    }

    await this.prisma.refreshToken.update({
      where: { id: storedToken.id },
      data: { revokedAt: new Date() },
    });
  }

  private async generateTokens(
    userId: string,
    email: string,
  ): Promise<AuthTokens> {
    const payload: JwtPayload = { sub: userId, email };

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(payload, {
        expiresIn: TokenExpiry.ACCESS,
        secret: this.configService.getOrThrow<string>(JwtSecret.ACCESS),
      }),
      this.jwtService.signAsync(payload, {
        expiresIn: TokenExpiry.REFRESH,
        secret: this.configService.getOrThrow<string>(JwtSecret.REFRESH),
      }),
    ]);

    return { accessToken, refreshToken };
  }

  private async storeRefreshToken(
    userId: string,
    refreshToken: string,
  ): Promise<void> {
    const tokenHash = await bcrypt.hash(refreshToken, AuthConfig.BCRYPT_ROUNDS);
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + AuthDuration.REFRESH_DAYS);

    await this.prisma.refreshToken.create({
      data: {
        tokenHash,
        userId,
        expiresAt,
      },
    });
  }

  private async verifyRefreshToken(refreshToken: string): Promise<JwtPayload> {
    try {
      return await this.jwtService.verifyAsync<JwtPayload>(refreshToken, {
        secret: this.configService.getOrThrow<string>(JwtSecret.REFRESH),
      });
    } catch {
      throw new UnauthorizedException(AuthMessage.INVALID_REFRESH_TOKEN);
    }
  }

  private async findActiveRefreshToken(userId: string, refreshToken: string) {
    const storedTokens = await this.prisma.refreshToken.findMany({
      where: {
        userId,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      include: { user: true },
    });

    for (const stored of storedTokens) {
      const isMatch = await bcrypt.compare(refreshToken, stored.tokenHash);
      if (isMatch) {
        return stored;
      }
    }

    return null;
  }

  private generateHandle(email: string): string {
    const localPart = email.split('@')[0] ?? 'user';
    const sanitized = localPart.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 20);
    const suffix = randomBytes(4).toString('hex');
    const handle = `${sanitized || 'user'}_${suffix}`;

    return handle.slice(0, AuthConfig.HANDLE_MAX_LENGTH);
  }

  private buildDisplayName(firstName: string, lastName: string): string {
    return `${firstName} ${lastName}`
      .trim()
      .slice(0, AuthConfig.DISPLAY_NAME_MAX_LENGTH);
  }
}

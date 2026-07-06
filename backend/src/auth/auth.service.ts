import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { randomBytes } from 'crypto';
import { ProfileConfig, ProfileMessage } from '../profiles/enums/profile.enum';
import { normalizeHandle } from '../profiles/utils/handle.util';
import { UniqueField } from '../prisma/enums/database.enum';
import { PrismaService } from '../prisma/prisma.service';
import { isUniqueViolationOnField } from '../prisma/utils/prisma-error.util';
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
    const displayName = this.buildDisplayName(dto.firstName, dto.lastName);
    const bio = dto.bio ?? null;

    for (
      let attempt = 0;
      attempt < Number(AuthConfig.HANDLE_RETRY_MAX);
      attempt++
    ) {
      try {
        const newUser = await this.createUserWithProfile(
          dto.email,
          hashedPassword,
          displayName,
          bio,
        );

        return {
          message: AuthMessage.USER_REGISTERED,
          userId: newUser.id,
        };
      } catch (error) {
        if (isUniqueViolationOnField(error, UniqueField.EMAIL)) {
          throw new BadRequestException(AuthMessage.EMAIL_EXISTS);
        }

        if (isUniqueViolationOnField(error, UniqueField.HANDLE)) {
          continue;
        }

        throw error;
      }
    }

    throw new InternalServerErrorException(AuthMessage.REGISTRATION_FAILED);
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

  private async createUserWithProfile(
    email: string,
    passwordHash: string,
    displayName: string,
    bio: string | null,
  ): Promise<{ id: string }> {
    return this.prisma.user.create({
      data: {
        email,
        passwordHash,
        profile: {
          create: {
            handle: this.generateHandle(email),
            displayName,
            bio,
          },
        },
      },
      select: { id: true },
    });
  }

  private generateHandle(email: string): string {
    const localPart = email.split('@')[0] ?? 'user';
    const sanitized = localPart.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 20);
    const suffix = randomBytes(4).toString('hex');
    const handle = `${sanitized || 'user'}_${suffix}`;

    return normalizeHandle(handle.slice(0, ProfileConfig.HANDLE_MAX_LENGTH));
  }

  private buildDisplayName(firstName: string, lastName: string): string {
    const displayName = `${firstName} ${lastName}`
      .trim()
      .slice(0, ProfileConfig.DISPLAY_NAME_MAX_LENGTH);

    if (!displayName) {
      throw new BadRequestException(ProfileMessage.DISPLAY_NAME_EMPTY);
    }

    return displayName;
  }
}

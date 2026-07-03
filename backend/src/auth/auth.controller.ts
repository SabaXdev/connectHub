import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import {
  AuthCookie,
  getRefreshTokenClearCookieOptions,
  getRefreshTokenCookieOptions,
} from './auth.cookie';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { AuthMessage } from './enums/auth.enum';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  async register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const tokens = await this.authService.login(dto);

    res.cookie(
      AuthCookie.REFRESH_TOKEN,
      tokens.refreshToken,
      getRefreshTokenCookieOptions(),
    );

    return { accessToken: tokens.accessToken };
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const oldRefreshToken = req.cookies?.[AuthCookie.REFRESH_TOKEN] as
      string | undefined;

    if (!oldRefreshToken) {
      throw new UnauthorizedException(AuthMessage.REFRESH_TOKEN_MISSING);
    }

    const tokens = await this.authService.refresh(oldRefreshToken);

    res.cookie(
      AuthCookie.REFRESH_TOKEN,
      tokens.refreshToken,
      getRefreshTokenCookieOptions(),
    );

    return { accessToken: tokens.accessToken };
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const refreshToken = req.cookies?.[AuthCookie.REFRESH_TOKEN] as
      string | undefined;

    if (refreshToken) {
      await this.authService.revokeToken(refreshToken);
    }

    res.clearCookie(
      AuthCookie.REFRESH_TOKEN,
      getRefreshTokenClearCookieOptions(),
    );

    return { message: AuthMessage.LOGGED_OUT };
  }
}

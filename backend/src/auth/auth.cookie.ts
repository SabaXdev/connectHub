import type { CookieOptions } from 'express';
import {
  AuthCookie,
  AuthDuration,
  NodeEnv,
  SameSitePolicy,
} from './enums/auth.enum';

export function getRefreshTokenCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === NodeEnv.PRODUCTION,
    sameSite: SameSitePolicy.STRICT,
    maxAge: AuthDuration.REFRESH_MAX_AGE_MS,
  };
}

export function getRefreshTokenClearCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === NodeEnv.PRODUCTION,
    sameSite: SameSitePolicy.STRICT,
  };
}

export { AuthCookie };

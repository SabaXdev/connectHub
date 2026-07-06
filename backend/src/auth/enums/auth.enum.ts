export enum AuthCookie {
  REFRESH_TOKEN = 'refreshToken',
}

export enum AuthMessage {
  USER_REGISTERED = 'User registered successfully',
  LOGGED_OUT = 'Logged out successfully',
  INVALID_CREDENTIALS = 'Invalid credentials.',
  EMAIL_EXISTS = 'User with this email already exists',
  REGISTRATION_FAILED = 'Registration failed. Please try again.',
  REFRESH_TOKEN_MISSING = 'Refresh token not found in cookies.',
  INVALID_REFRESH_TOKEN = 'Invalid or expired refresh token.',
  ACCOUNT_UNAVAILABLE = 'Account is unavailable.',
}

export enum JwtSecret {
  ACCESS = 'JWT_ACCESS_SECRET',
  REFRESH = 'JWT_REFRESH_SECRET',
}

export enum TokenExpiry {
  ACCESS = '15m',
  REFRESH = '7d',
}

export enum AuthDuration {
  REFRESH_DAYS = 7,
  REFRESH_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000,
}

export enum AuthConfig {
  BCRYPT_ROUNDS = 10,
  PASSWORD_MIN_LENGTH = 8,
  PASSWORD_MAX_LENGTH = 72,
  NAME_MAX_LENGTH = 50,
  HANDLE_RETRY_MAX = 3,
}

export enum SameSitePolicy {
  STRICT = 'strict',
}

export enum NodeEnv {
  PRODUCTION = 'production',
}

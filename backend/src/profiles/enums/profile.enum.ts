export enum ProfileConfig {
  HANDLE_MIN_LENGTH = 3,
  HANDLE_MAX_LENGTH = 30,
  DISPLAY_NAME_MAX_LENGTH = 100,
  HEADLINE_MAX_LENGTH = 160,
  BIO_MAX_LENGTH = 500,
  AVATAR_URL_MAX_LENGTH = 2048,
}

export enum ProfileHandlePattern {
  REGEX = '^[a-z0-9_]{3,30}$',
}

export enum ProfileMessage {
  NOT_FOUND = 'Profile not found.',
  HANDLE_TAKEN = 'This handle is already taken.',
  DISPLAY_NAME_EMPTY = 'Display name cannot be empty.',
  EMPTY_UPDATE = 'At least one profile field must be provided.',
}

export enum ProfileRoute {
  ME = 'me',
}

export enum ProfileField {
  ID = 'id',
  USER_ID = 'userId',
  HANDLE = 'handle',
  DISPLAY_NAME = 'displayName',
  HEADLINE = 'headline',
  BIO = 'bio',
  AVATAR_URL = 'avatarUrl',
  CREATED_AT = 'createdAt',
  UPDATED_AT = 'updatedAt',
}

export enum ProfileParam {
  HANDLE = 'handle',
}

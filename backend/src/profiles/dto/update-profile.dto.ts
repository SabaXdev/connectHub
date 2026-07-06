import { Transform } from 'class-transformer';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { ProfileConfig, ProfileHandlePattern } from '../enums/profile.enum';

export class UpdateProfileDto {
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.toLowerCase() : value,
  )
  @IsString()
  @Matches(ProfileHandlePattern.REGEX)
  @MaxLength(ProfileConfig.HANDLE_MAX_LENGTH)
  handle?: string;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(ProfileConfig.DISPLAY_NAME_MAX_LENGTH)
  displayName?: string;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(ProfileConfig.HEADLINE_MAX_LENGTH)
  headline?: string | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(ProfileConfig.BIO_MAX_LENGTH)
  bio?: string | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @IsUrl()
  @MaxLength(ProfileConfig.AVATAR_URL_MAX_LENGTH)
  avatarUrl?: string | null;
}

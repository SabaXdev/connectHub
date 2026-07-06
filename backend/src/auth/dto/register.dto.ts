import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { ProfileConfig } from '../../profiles/enums/profile.enum';
import { AuthConfig } from '../enums/auth.enum';

export class RegisterDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(AuthConfig.PASSWORD_MIN_LENGTH)
  @MaxLength(AuthConfig.PASSWORD_MAX_LENGTH)
  password: string;

  @IsString()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsNotEmpty()
  @MaxLength(AuthConfig.NAME_MAX_LENGTH)
  firstName: string;

  @IsString()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsNotEmpty()
  @MaxLength(AuthConfig.NAME_MAX_LENGTH)
  lastName: string;

  @IsOptional()
  @IsString()
  @MaxLength(ProfileConfig.BIO_MAX_LENGTH)
  bio?: string;
}

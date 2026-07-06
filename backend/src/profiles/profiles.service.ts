import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { UniqueField } from '../prisma/enums/database.enum';
import { PrismaService } from '../prisma/prisma.service';
import {
  isRecordNotFound,
  isUniqueViolationOnField,
} from '../prisma/utils/prisma-error.util';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { ProfileField, ProfileMessage } from './enums/profile.enum';
import { normalizeHandle } from './utils/handle.util';

const ownProfileSelect = {
  [ProfileField.ID]: true,
  [ProfileField.USER_ID]: true,
  [ProfileField.HANDLE]: true,
  [ProfileField.DISPLAY_NAME]: true,
  [ProfileField.HEADLINE]: true,
  [ProfileField.BIO]: true,
  [ProfileField.AVATAR_URL]: true,
  [ProfileField.CREATED_AT]: true,
  [ProfileField.UPDATED_AT]: true,
} as const;

const publicProfileSelect = {
  [ProfileField.HANDLE]: true,
  [ProfileField.DISPLAY_NAME]: true,
  [ProfileField.HEADLINE]: true,
  [ProfileField.BIO]: true,
  [ProfileField.AVATAR_URL]: true,
} as const;

@Injectable()
export class ProfilesService {
  constructor(private readonly prisma: PrismaService) {}

  async getByUserId(userId: string) {
    const profile = await this.prisma.profile.findUnique({
      where: { userId },
      select: ownProfileSelect,
    });

    if (!profile) {
      throw new NotFoundException(ProfileMessage.NOT_FOUND);
    }

    return profile;
  }

  async getByHandle(handle: string) {
    const profile = await this.prisma.profile.findUnique({
      where: { handle: normalizeHandle(handle) },
      select: publicProfileSelect,
    });

    if (!profile) {
      throw new NotFoundException(ProfileMessage.NOT_FOUND);
    }

    return profile;
  }

  async updateOwnProfile(userId: string, dto: UpdateProfileDto) {
    const data = this.buildUpdateData(dto);

    if (Object.keys(data).length === 0) {
      throw new BadRequestException(ProfileMessage.EMPTY_UPDATE);
    }

    try {
      return await this.prisma.profile.update({
        where: { userId },
        data,
        select: ownProfileSelect,
      });
    } catch (error) {
      if (isUniqueViolationOnField(error, UniqueField.HANDLE)) {
        throw new ConflictException(ProfileMessage.HANDLE_TAKEN);
      }

      if (isRecordNotFound(error)) {
        throw new NotFoundException(ProfileMessage.NOT_FOUND);
      }

      throw error;
    }
  }

  private buildUpdateData(dto: UpdateProfileDto): Prisma.ProfileUpdateInput {
    const data: Prisma.ProfileUpdateInput = {};

    if (dto.handle !== undefined) {
      data.handle = normalizeHandle(dto.handle);
    }

    if (dto.displayName !== undefined) {
      data.displayName = dto.displayName;
    }

    if (dto.headline !== undefined) {
      data.headline = dto.headline;
    }

    if (dto.bio !== undefined) {
      data.bio = dto.bio;
    }

    if (dto.avatarUrl !== undefined) {
      data.avatarUrl = dto.avatarUrl;
    }

    return data;
  }
}

import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaErrorCode, UniqueField } from '../prisma/enums/database.enum';
import { PrismaService } from '../prisma/prisma.service';
import { ProfileMessage } from './enums/profile.enum';
import { ProfilesService } from './profiles.service';

describe('ProfilesService', () => {
  let service: ProfilesService;
  let prisma: {
    profile: {
      findUnique: jest.Mock;
      update: jest.Mock;
    };
  };

  const ownProfile = {
    id: 'profile-1',
    userId: 'user-1',
    handle: 'jane_dev',
    displayName: 'Jane Dev',
    headline: null,
    bio: null,
    avatarUrl: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(() => {
    prisma = {
      profile: {
        findUnique: jest.fn(),
        update: jest.fn(),
      },
    };

    service = new ProfilesService(prisma as unknown as PrismaService);
  });

  describe('getByHandle', () => {
    it('normalizes handle to lowercase for lookup', async () => {
      prisma.profile.findUnique.mockResolvedValue({
        handle: 'jane_dev',
        displayName: 'Jane Dev',
        headline: null,
        bio: null,
        avatarUrl: null,
      });

      await service.getByHandle('Jane_Dev');

      const [[callArg]] = prisma.profile.findUnique.mock.calls as Array<
        [{ where: { handle: string } }]
      >;
      expect(callArg.where).toEqual({ handle: 'jane_dev' });
    });

    it('throws NotFoundException when handle does not exist', async () => {
      prisma.profile.findUnique.mockResolvedValue(null);

      await expect(service.getByHandle('missing')).rejects.toThrow(
        new NotFoundException(ProfileMessage.NOT_FOUND),
      );
    });
  });

  describe('updateOwnProfile', () => {
    it('throws BadRequestException when no fields are provided', async () => {
      await expect(service.updateOwnProfile('user-1', {})).rejects.toThrow(
        new BadRequestException(ProfileMessage.EMPTY_UPDATE),
      );
    });

    it('throws ConflictException when handle is already taken', async () => {
      const error = new Prisma.PrismaClientKnownRequestError(
        'Unique constraint failed',
        {
          code: PrismaErrorCode.UNIQUE_VIOLATION,
          clientVersion: '7.8.0',
          meta: { target: [UniqueField.HANDLE] },
        },
      );
      prisma.profile.update.mockRejectedValue(error);

      await expect(
        service.updateOwnProfile('user-1', { handle: 'taken_handle' }),
      ).rejects.toThrow(new ConflictException(ProfileMessage.HANDLE_TAKEN));
    });

    it('throws NotFoundException when profile row is missing', async () => {
      const error = new Prisma.PrismaClientKnownRequestError(
        'Record not found',
        {
          code: PrismaErrorCode.RECORD_NOT_FOUND,
          clientVersion: '7.8.0',
        },
      );
      prisma.profile.update.mockRejectedValue(error);

      await expect(
        service.updateOwnProfile('user-1', { displayName: 'Jane Dev' }),
      ).rejects.toThrow(new NotFoundException(ProfileMessage.NOT_FOUND));
    });

    it('allows clearing nullable fields', async () => {
      prisma.profile.update.mockResolvedValue({
        ...ownProfile,
        headline: null,
        bio: null,
        avatarUrl: null,
      });

      const result = await service.updateOwnProfile('user-1', {
        headline: null,
        bio: null,
        avatarUrl: null,
      });

      const [[updateArg]] = prisma.profile.update.mock.calls as Array<
        [
          {
            where: { userId: string };
            data: { headline: null; bio: null; avatarUrl: null };
          },
        ]
      >;
      expect(updateArg.where).toEqual({ userId: 'user-1' });
      expect(updateArg.data).toEqual({
        headline: null,
        bio: null,
        avatarUrl: null,
      });
      expect(result.headline).toBeNull();
    });

    it('updates profile when valid fields are provided', async () => {
      prisma.profile.update.mockResolvedValue({
        ...ownProfile,
        displayName: 'Jane Smith',
      });

      const result = await service.updateOwnProfile('user-1', {
        displayName: 'Jane Smith',
      });

      expect(result.displayName).toBe('Jane Smith');
    });
  });
});

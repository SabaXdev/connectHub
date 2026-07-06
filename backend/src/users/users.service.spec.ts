import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UserMessage } from './enums/user.enum';
import { UsersService } from './users.service';

describe('UsersService', () => {
  let service: UsersService;
  let prisma: {
    user: {
      findUnique: jest.Mock;
    };
  };

  const user = {
    id: 'user-1',
    email: 'jane@example.com',
    status: 'ACTIVE',
    createdAt: new Date(),
  };

  beforeEach(() => {
    prisma = {
      user: {
        findUnique: jest.fn(),
      },
    };

    service = new UsersService(prisma as unknown as PrismaService);
  });

  describe('getMe', () => {
    it('returns the authenticated user', async () => {
      prisma.user.findUnique.mockResolvedValue(user);

      await expect(service.getMe('user-1')).resolves.toEqual(user);
    });

    it('throws NotFoundException when user does not exist', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(service.getMe('missing')).rejects.toThrow(
        new NotFoundException(UserMessage.NOT_FOUND),
      );
    });
  });
});

import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UserField, UserMessage } from './enums/user.enum';

const userSelect = {
  [UserField.ID]: true,
  [UserField.EMAIL]: true,
  [UserField.STATUS]: true,
  [UserField.CREATED_AT]: true,
} as const;

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async findById(id: string) {
    return this.prisma.user.findUnique({
      where: { id },
      select: userSelect,
    });
  }

  async getMe(userId: string) {
    const user = await this.findById(userId);

    if (!user) {
      throw new NotFoundException(UserMessage.NOT_FOUND);
    }

    return user;
  }
}

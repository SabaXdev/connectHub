import {
  getUniqueViolationFields,
  isRecordNotFound,
  isUniqueViolationOnField,
} from './prisma-error.util';
import { Prisma } from '@prisma/client';
import { PrismaErrorCode, UniqueField } from '../enums/database.enum';

describe('prisma-error.util', () => {
  it('detects unique violations on a specific field', () => {
    const error = new Prisma.PrismaClientKnownRequestError(
      'Unique constraint failed',
      {
        code: PrismaErrorCode.UNIQUE_VIOLATION,
        clientVersion: '7.8.0',
        meta: { target: [UniqueField.HANDLE] },
      },
    );

    expect(isUniqueViolationOnField(error, UniqueField.HANDLE)).toBe(true);
    expect(isUniqueViolationOnField(error, UniqueField.EMAIL)).toBe(false);
  });

  it('parses string unique violation targets', () => {
    const error = new Prisma.PrismaClientKnownRequestError(
      'Unique constraint failed',
      {
        code: PrismaErrorCode.UNIQUE_VIOLATION,
        clientVersion: '7.8.0',
        meta: { target: UniqueField.EMAIL },
      },
    );

    expect(getUniqueViolationFields(error)).toEqual([UniqueField.EMAIL]);
  });

  it('detects record-not-found errors', () => {
    const error = new Prisma.PrismaClientKnownRequestError('Record not found', {
      code: PrismaErrorCode.RECORD_NOT_FOUND,
      clientVersion: '7.8.0',
    });

    expect(isRecordNotFound(error)).toBe(true);
  });
});

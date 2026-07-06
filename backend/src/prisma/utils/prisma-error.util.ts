import { Prisma } from '@prisma/client';
import { PrismaErrorCode, UniqueField } from '../enums/database.enum';

export function isPrismaKnownError(
  error: unknown,
  code: PrismaErrorCode,
): error is Prisma.PrismaClientKnownRequestError {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === (code as string)
  );
}

export function getUniqueViolationFields(error: unknown): string[] {
  if (!isPrismaKnownError(error, PrismaErrorCode.UNIQUE_VIOLATION)) {
    return [];
  }

  const target = error.meta?.target;

  if (Array.isArray(target)) {
    return target.map(String);
  }

  if (typeof target === 'string') {
    return [target];
  }

  return [];
}

export function isUniqueViolationOnField(
  error: unknown,
  field: UniqueField,
): boolean {
  return getUniqueViolationFields(error).includes(field);
}

export function isRecordNotFound(error: unknown): boolean {
  return isPrismaKnownError(error, PrismaErrorCode.RECORD_NOT_FOUND);
}

import { Prisma } from '../generated/prisma/client.js';

// 지정한 유니크 제약 위반인지 확인한다 (driver adapter가 위반한 제약 이름을 meta에 담는다)
export function isUniqueViolation(e: unknown, constraint: string): boolean {
  if (!(e instanceof Prisma.PrismaClientKnownRequestError) || e.code !== 'P2002') return false;
  const adapterError = e.meta?.driverAdapterError as { cause?: { constraint?: { index?: string } } } | undefined;
  return adapterError?.cause?.constraint?.index === constraint;
}

// Json 칸에 null을 넣으면 DB NULL로, undefined는 그대로 둔다 (Prisma는 Json 칸에 null을 바로 받지 않는다)
export function jsonOrDbNull<T>(value: T | null | undefined): T | typeof Prisma.DbNull | undefined {
  return value === null ? Prisma.DbNull : value;
}

// YYYY-MM-DD를 @db.Date 칸에 넣을 Date로. null·undefined는 그대로 둔다
export function toDate(value: string | null | undefined): Date | null | undefined {
  return typeof value === 'string' ? new Date(`${value}T00:00:00Z`) : value;
}

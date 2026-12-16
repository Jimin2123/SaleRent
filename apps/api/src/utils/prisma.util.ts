import { Prisma } from '../generated/prisma/client.js';

// 지정한 유니크 제약 위반인지 확인한다 (driver adapter가 위반한 제약 이름을 meta에 담는다)
export function isUniqueViolation(e: unknown, constraint: string): boolean {
  if (!(e instanceof Prisma.PrismaClientKnownRequestError) || e.code !== 'P2002') return false;
  const adapterError = e.meta?.driverAdapterError as { cause?: { constraint?: { index?: string } } } | undefined;
  return adapterError?.cause?.constraint?.index === constraint;
}

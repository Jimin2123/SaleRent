// class-transformer @Transform용: 문자열이면 앞뒤 공백을 없앤다
export function trim({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

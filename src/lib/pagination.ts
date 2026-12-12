export const TABLE_PAGE_SIZE = 25;
export const TABLE_PAGE_SIZES = [TABLE_PAGE_SIZE, 50, 100] as const;
export type TablePageSize = (typeof TABLE_PAGE_SIZES)[number];

export function parsePageSize(value: string | string[] | undefined): TablePageSize {
  return TABLE_PAGE_SIZES.find((size) => String(size) === value) ?? TABLE_PAGE_SIZE;
}

export function parsePage(value: string | string[] | undefined): number {
  if (typeof value !== "string" || !/^\d+$/.test(value)) return 1;
  const page = Number(value);
  const maxSize = TABLE_PAGE_SIZES[TABLE_PAGE_SIZES.length - 1];
  return Number.isSafeInteger(page) && page > 0 && page <= Math.floor(Number.MAX_SAFE_INTEGER / maxSize) ? page : 1;
}

export function pageSizeLinks(href: (size: TablePageSize) => string): Record<number, string> {
  return Object.fromEntries(TABLE_PAGE_SIZES.map((size) => [size, href(size)]));
}

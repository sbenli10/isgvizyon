export const DEFAULT_LIST_PAGE_SIZE = 25;
export const FETCH_ALL_PAGE_SIZE = 500;

export type PageRange = {
  from: number;
  to: number;
  page: number;
  pageSize: number;
};

export type QueryError = {
  message?: string;
} | null;

export type RangeQueryResult<T> = {
  data: T[] | readonly unknown[] | null;
  error: QueryError;
  count?: number | null;
};

export function clampPage(page: number, totalCount: number, pageSize: number): number {
  const safeSize = Math.max(1, pageSize);
  const totalPages = Math.max(1, Math.ceil(Math.max(0, totalCount) / safeSize));
  if (!Number.isFinite(page) || page < 1) return 1;
  return Math.min(Math.floor(page), totalPages);
}

export function pageRange(page: number, pageSize = DEFAULT_LIST_PAGE_SIZE): PageRange {
  const safePage = Math.max(1, Math.floor(page) || 1);
  const safeSize = Math.max(1, Math.floor(pageSize) || DEFAULT_LIST_PAGE_SIZE);
  const from = (safePage - 1) * safeSize;
  return {
    from,
    to: from + safeSize - 1,
    page: safePage,
    pageSize: safeSize,
  };
}

export function totalPages(totalCount: number, pageSize = DEFAULT_LIST_PAGE_SIZE): number {
  return Math.max(1, Math.ceil(Math.max(0, totalCount) / Math.max(1, pageSize)));
}

export function sanitizeSearchTerm(value: string): string {
  return value
    .trim()
    .replace(/[%_,()]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

export function ilikePattern(value: string): string | null {
  const term = sanitizeSearchTerm(value);
  return term ? `%${term}%` : null;
}

export async function fetchAllRows<T>(
  buildQuery: (from: number, to: number) => PromiseLike<RangeQueryResult<T>>,
  pageSize = FETCH_ALL_PAGE_SIZE,
): Promise<T[]> {
  const rows: T[] = [];
  let from = 0;
  const safeSize = Math.max(1, pageSize);

  while (true) {
    const { data, error } = await buildQuery(from, from + safeSize - 1);
    if (error) throw error;
    const batch = (data || []) as T[];
    rows.push(...batch);
    if (batch.length < safeSize) break;
    from += safeSize;
  }

  return rows;
}

export function slicePage<T>(rows: T[], page: number, pageSize = DEFAULT_LIST_PAGE_SIZE): T[] {
  const range = pageRange(page, pageSize);
  return rows.slice(range.from, range.to + 1);
}

export function assertCompleteCoverage(totalCount: number, loadedCount: number): boolean {
  return loadedCount === totalCount;
}

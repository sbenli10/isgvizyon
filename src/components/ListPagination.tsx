import { Button } from "@/components/ui/button";
import { totalPages } from "@/lib/serverPagination";

type ListPaginationProps = {
  page: number;
  pageSize: number;
  totalCount: number;
  onPageChange: (page: number) => void;
  disabled?: boolean;
};

export function ListPagination({
  page,
  pageSize,
  totalCount,
  onPageChange,
  disabled = false,
}: ListPaginationProps) {
  const pages = totalPages(totalCount, pageSize);
  const safePage = Math.min(Math.max(1, page), pages);
  const from = totalCount === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const to = Math.min(totalCount, safePage * pageSize);

  return (
    <div className="flex flex-col gap-3 border-t border-border pt-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm tabular-nums text-muted-foreground">
        {totalCount === 0 ? "Kayıt yok" : `${from}–${to} / ${totalCount} kayıt`}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="max-md:min-h-11"
          disabled={disabled || safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
        >
          Önceki
        </Button>
        <span className="min-w-10 rounded-md bg-surface-subtle px-2 py-1 text-center text-sm font-medium tabular-nums">
          {safePage} / {pages}
        </span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="max-md:min-h-11"
          disabled={disabled || safePage >= pages}
          onClick={() => onPageChange(safePage + 1)}
        >
          Sonraki
        </Button>
      </div>
    </div>
  );
}

import { Card } from "@/components/ui/card";
import { categoryShares, type CategorySlice } from "@/lib/category-share";
import { formatVnd } from "@/lib/format";

interface CategoryShareCardProps {
  title: string;
  data: CategorySlice[];
  /** Fold the smallest categories beyond this many rows. */
  limit?: number;
}

export function CategoryShareCard({ title, data, limit }: CategoryShareCardProps) {
  const rows = categoryShares(data, limit);

  return (
    <Card className="gap-3 p-4 md:p-5">
      <h2 className="text-[1.0625rem] leading-6 font-semibold">{title}</h2>
      {rows.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">Chưa có dữ liệu</p>
      ) : (
        <>
          <div className="flex h-4 gap-0.5 overflow-hidden rounded-full" aria-hidden>
            {rows.map((row, index) => (
              <div
                key={`${row.name}-${index}`}
                className="min-w-1"
                style={{ flexGrow: row.value, flexBasis: 0, backgroundColor: row.color }}
              />
            ))}
          </div>
          <ul>
            {rows.map((row, index) => (
              <li
                key={`${row.name}-${index}`}
                className="flex min-h-9 items-center gap-2.5 text-[0.9375rem]"
              >
                <span
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: row.color }}
                />
                <span className="min-w-0 flex-1 truncate">{row.name}</span>
                <span className="text-[0.8125rem] font-medium text-muted-foreground">
                  {row.percent < 1 ? "<1" : row.percent}%
                </span>
                <span className="font-semibold">{formatVnd(row.value)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}

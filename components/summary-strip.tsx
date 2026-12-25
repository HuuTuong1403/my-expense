import { Card } from "@/components/ui/card";
import { formatVnd } from "@/lib/format";
import { cn } from "@/lib/utils";

interface SummaryStripProps {
  items: { label: string; amount: number; tone?: "income" | "expense" }[];
}

/** Thu / Chi / Còn lại in one compact card. */
export function SummaryStrip({ items }: SummaryStripProps) {
  return (
    <Card className="flex-row flex-wrap justify-between gap-x-4 gap-y-2 px-3.5 py-3 md:justify-start md:gap-x-16 md:px-5 md:py-4">
      {items.map((item) => (
        <div key={item.label}>
          <p className="text-xs leading-4 font-medium text-muted-foreground">{item.label}</p>
          <p
            className={cn(
              "text-[0.8125rem] leading-5 font-semibold md:text-lg md:leading-7",
              item.tone === "income" && "text-income",
              item.tone === "expense" && "text-expense",
            )}
          >
            {formatVnd(item.amount)}
          </p>
        </div>
      ))}
    </Card>
  );
}

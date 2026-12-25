"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CalendarDays, Download, FileSpreadsheet, List, Paperclip, Pencil, Repeat, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AppIcon } from "@/components/app-icon";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { ReceiptViewer } from "@/components/receipt-viewer";
import { TransactionDialog } from "@/components/transactions/transaction-dialog";
import { TransactionBulkEditDialog } from "@/components/transactions/transaction-bulk-edit-dialog";
import {
  TransactionFilters,
  type TransactionFilterState,
} from "@/components/transactions/transaction-filters";
import { ImportDialog } from "@/components/transactions/import-dialog";
import { TransactionCalendar } from "@/components/transactions/transaction-calendar";
import {
  deleteTransactionsAction,
  getTransactionTotalsAction,
  listTransactionIdsByDayAction,
  listTransactionsAction,
} from "@/actions/transactions";
import { listCategories } from "@/actions/categories";
import { useSelectedWallet } from "@/components/wallets/selected-wallet-context";
import { useDebounce } from "@/hooks/use-debounce";
import { formatTime, formatVnd, formatWeekdayDate, TRANSACTION_TYPE_LABEL } from "@/lib/format";
import { toVnDateKey } from "@/lib/date-range";
import { cn } from "@/lib/utils";
import type { ReceiptImage } from "@/lib/receipt-image";
import type { TransactionClient } from "@/types";

const DEFAULT_FILTER: TransactionFilterState = {
  period: "this-month",
  keyword: "",
  categoryIds: [],
};

interface DayGroup {
  dateKey: string;
  items: TransactionClient[];
  income: number;
  expense: number;
}

function groupByDay(items: TransactionClient[]): DayGroup[] {
  const groups: DayGroup[] = [];
  const index = new Map<string, DayGroup>();
  for (const item of items) {
    const dateKey = toVnDateKey(item.occurredAt);
    let group = index.get(dateKey);
    if (!group) {
      group = { dateKey, items: [], income: 0, expense: 0 };
      index.set(dateKey, group);
      groups.push(group);
    }
    group.items.push(item);
    if (item.type === "income") {
      group.income += item.amount;
    }
    if (item.type === "expense") {
      group.expense += item.amount;
    }
  }
  return groups;
}

export function TransactionList() {
  const queryClient = useQueryClient();
  const { selectedWalletId } = useSelectedWallet();
  const [filters, setFilters] = useState<TransactionFilterState>(DEFAULT_FILTER);
  const [view, setView] = useState<"list" | "calendar">("list");
  const [selected, setSelected] = useState<string[]>([]);
  const [pendingDay, setPendingDay] = useState<string | null>(null);
  const [editing, setEditing] = useState<TransactionClient | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [bulkEditOpen, setBulkEditOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [viewer, setViewer] = useState<{ images: ReceiptImage[]; open: boolean }>({
    images: [],
    open: false,
  });
  const sentinel = useRef<HTMLDivElement>(null);

  const debouncedKeyword = useDebounce(filters.keyword, 300);
  // Amounts update on every keystroke; wait for the user to stop typing.
  const debouncedMin = useDebounce(filters.minAmount, 400);
  const debouncedMax = useDebounce(filters.maxAmount, 400);
  const queryFilters = useMemo(
    () => ({
      ...filters,
      keyword: debouncedKeyword,
      minAmount: debouncedMin,
      maxAmount: debouncedMax,
      walletId: selectedWalletId,
    }),
    [filters, debouncedKeyword, debouncedMin, debouncedMax, selectedWalletId],
  );

  const categoriesQuery = useQuery({ queryKey: ["categories"], queryFn: listCategories });

  const totalsQuery = useQuery({
    queryKey: ["transaction-totals", queryFilters],
    queryFn: async () => {
      const result = await getTransactionTotalsAction(queryFilters);
      if (!result.success) {
        throw new Error(result.error);
      }
      return result.data;
    },
  });

  const listQuery = useInfiniteQuery({
    queryKey: ["transactions", queryFilters],
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) => {
      const result = await listTransactionsAction({
        ...queryFilters,
        cursor: pageParam,
      });
      if (!result.success) {
        throw new Error(result.error);
      }
      return result.data;
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: view === "list",
  });

  const items = useMemo(
    () => listQuery.data?.pages.flatMap((page) => page.items) ?? [],
    [listQuery.data],
  );
  const groups = useMemo(() => groupByDay(items), [items]);

  useEffect(() => {
    if (view !== "list") {
      return;
    }
    const node = sentinel.current;
    if (!node) {
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting && listQuery.hasNextPage && !listQuery.isFetchingNextPage) {
        void listQuery.fetchNextPage();
      }
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [listQuery, view]);

  const deleteMutation = useMutation({
    mutationFn: async (ids: string[]) => {
      const result = await deleteTransactionsAction({ ids });
      if (!result.success) {
        throw new Error(result.error);
      }
    },
    onSuccess: async () => {
      toast.success("Đã xóa giao dịch");
      setSelected([]);
      await queryClient.invalidateQueries();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const allSelected = items.length > 0 && items.every((item) => selected.includes(item.id));

  async function toggleDay(dateKey: string, checked: boolean) {
    setPendingDay(dateKey);
    const result = await listTransactionIdsByDayAction({
      ...queryFilters,
      date: dateKey,
    });
    setPendingDay(null);
    if (!result.success) {
      toast.error(result.error ?? "Không lấy được giao dịch của ngày");
      return;
    }
    const ids = result.data ?? [];
    setSelected((current) => {
      if (!checked) {
        const remove = new Set(ids);
        return current.filter((id) => !remove.has(id));
      }
      return [...new Set([...current, ...ids])];
    });
  }

  function exportUrl(format: "xlsx" | "csv") {
    const params = new URLSearchParams({
      format,
      period: queryFilters.period,
      keyword: queryFilters.keyword,
      walletId: queryFilters.walletId,
    });
    if (queryFilters.categoryIds.length > 0) {
      params.set("categoryIds", queryFilters.categoryIds.join(","));
    }
    if (queryFilters.minAmount !== undefined) {
      params.set("minAmount", String(queryFilters.minAmount));
    }
    if (queryFilters.maxAmount !== undefined) {
      params.set("maxAmount", String(queryFilters.maxAmount));
    }
    if (queryFilters.from) params.set("from", queryFilters.from);
    if (queryFilters.to) params.set("to", queryFilters.to);
    return `/api/export/transactions?${params.toString()}`;
  }

  return (
    <div className="space-y-4">
      <Tabs
        value={view}
        onValueChange={(value) => setView(value as "list" | "calendar")}
      >
        <TabsList>
          <TabsTrigger value="list">
            <List />
            Danh sách
          </TabsTrigger>
          <TabsTrigger value="calendar">
            <CalendarDays />
            Lịch
          </TabsTrigger>
        </TabsList>
      </Tabs>
      <TransactionFilters
        value={filters}
        onChange={setFilters}
        categories={categoriesQuery.data ?? []}
        hidePeriod={view === "calendar"}
      />
      {view === "list" ? (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <Card>
              <CardHeader>
                <CardTitle>Tổng thu</CardTitle>
              </CardHeader>
              <CardContent className="text-xl font-semibold text-emerald-600">
                {formatVnd(totalsQuery.data?.income ?? 0)}
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Tổng chi</CardTitle>
              </CardHeader>
              <CardContent className="text-xl font-semibold text-rose-600">
                {formatVnd(totalsQuery.data?.expense ?? 0)}
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Tổng thu - chi</CardTitle>
              </CardHeader>
              <CardContent
                className={cn(
                  "text-xl font-semibold",
                  (totalsQuery.data?.income ?? 0) - (totalsQuery.data?.expense ?? 0) >= 0
                    ? "text-emerald-700"
                    : "text-rose-700",
                )}
              >
                {formatVnd(
                  (totalsQuery.data?.income ?? 0) - (totalsQuery.data?.expense ?? 0),
                )}
              </CardContent>
            </Card>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => setImportOpen(true)}>
              <Upload className="size-4" />
              Import Excel
            </Button>
            <Button variant="outline" size="sm" asChild>
              <a href={exportUrl("xlsx")}>
                <Download className="size-4" />
                Xuất Excel
              </a>
            </Button>
            <Button variant="outline" size="sm" asChild>
              <a href={exportUrl("csv")}>Xuất CSV</a>
            </Button>
            <Button variant="outline" size="sm" asChild>
              <a href="/api/export/template">
                <FileSpreadsheet className="size-4" />
                Tải template
              </a>
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={selected.length === 0}
              onClick={() => setBulkEditOpen(true)}
            >
              <Pencil className="size-4" />
              Sửa ({selected.length})
            </Button>
            <Button
              variant="destructive"
              size="sm"
              disabled={selected.length === 0}
              onClick={() => setConfirmOpen(true)}
            >
              <Trash2 className="size-4" />
              Xóa đã chọn ({selected.length})
            </Button>
          </div>

          <Card className="overflow-hidden p-0">
            <div className="flex items-center gap-3 border-b px-4 py-2 text-sm">
              <Checkbox
                checked={allSelected}
                onCheckedChange={(checked) =>
                  setSelected(checked === true ? items.map((item) => item.id) : [])
                }
              />
              <span>Chọn tất cả dòng đã tải</span>
            </div>
            <div>
              {groups.map((group) => {
                const remaining = group.income - group.expense;
                const loadedIds = group.items.map((item) => item.id);
                const selectedLoaded = loadedIds.filter((id) => selected.includes(id)).length;
                const dayChecked = loadedIds.length > 0 && selectedLoaded === loadedIds.length;
                return (
                  <section key={group.dateKey} className="border-b last:border-b-0">
                    <div className="flex items-start gap-3 bg-muted/50 px-4 py-2.5">
                      <span className="pt-0.5">
                        <Checkbox
                          checked={dayChecked}
                          disabled={pendingDay === group.dateKey}
                          onCheckedChange={(checked) => {
                            void toggleDay(group.dateKey, checked === true);
                          }}
                          aria-label={`Chọn giao dịch ${group.dateKey}`}
                        />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="font-medium capitalize">
                          {formatWeekdayDate(group.dateKey)}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {group.items.length} giao dịch
                        </p>
                      </div>
                      <div className="shrink-0 text-right text-xs sm:text-sm">
                        <p className="text-emerald-600">Thu {formatVnd(group.income)}</p>
                        <p className="text-rose-600">Chi {formatVnd(group.expense)}</p>
                        <p
                          className={cn(
                            "font-medium",
                            remaining >= 0 ? "text-emerald-700" : "text-rose-700",
                          )}
                        >
                          Còn lại {formatVnd(remaining)}
                        </p>
                      </div>
                    </div>
                    <div className="divide-y">
                      {group.items.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-muted/50"
                          onClick={() => setEditing(item)}
                        >
                          <span onClick={(event) => event.stopPropagation()}>
                            <Checkbox
                              checked={selected.includes(item.id)}
                              onCheckedChange={(checked) =>
                                setSelected((current) =>
                                  checked === true
                                    ? [...current, item.id]
                                    : current.filter((id) => id !== item.id),
                                )
                              }
                            />
                          </span>
                          <div
                            className="flex size-9 items-center justify-center rounded-full"
                            style={{
                              backgroundColor: `${item.categoryColor ?? "#64748b"}22`,
                              color: item.categoryColor,
                            }}
                          >
                            <AppIcon
                              name={item.categoryIcon ?? "MdSwapHoriz"}
                              className="size-4"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="flex items-center gap-1.5 font-medium">
                              <span className="truncate">
                                {item.type === "transfer"
                                  ? `${item.fromWalletName} → ${item.toWalletName}`
                                  : item.categoryName}
                              </span>
                              {item.recurringId ? (
                                <Repeat
                                  className="size-3.5 shrink-0 text-muted-foreground"
                                  role="img"
                                  aria-label="Giao dịch định kỳ"
                                />
                              ) : null}
                              {item.receipts.length > 0 ? (
                                <span
                                  role="link"
                                  tabIndex={0}
                                  title="Xem ảnh hoá đơn"
                                  className="inline-flex shrink-0 items-center gap-0.5 text-muted-foreground hover:text-foreground"
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    setViewer({ images: item.receipts, open: true });
                                  }}
                                  onKeyDown={(event) => {
                                    if (event.key === "Enter") {
                                      event.stopPropagation();
                                      event.preventDefault();
                                      setViewer({ images: item.receipts, open: true });
                                    }
                                  }}
                                >
                                  <Paperclip className="size-3.5" />
                                  {item.receipts.length > 1 ? (
                                    <span className="text-[11px] tabular-nums">
                                      {item.receipts.length}
                                    </span>
                                  ) : null}
                                </span>
                              ) : null}
                            </p>
                            <p className="truncate text-xs text-muted-foreground">
                              {formatTime(item.occurredAt)}
                              {item.note ? ` · ${item.note}` : ""}
                            </p>
                          </div>
                          <div className="text-right">
                            <p
                              className={
                                item.type === "income"
                                  ? "font-semibold text-emerald-600"
                                  : item.type === "expense"
                                    ? "font-semibold text-rose-600"
                                    : "font-semibold"
                              }
                            >
                              {item.type === "income" ? "+" : item.type === "expense" ? "-" : ""}
                              {formatVnd(item.amount)}
                            </p>
                            <Badge variant="outline">{TRANSACTION_TYPE_LABEL[item.type]}</Badge>
                          </div>
                        </button>
                      ))}
                    </div>
                  </section>
                );
              })}
              {items.length === 0 && !listQuery.isLoading ? (
                <p className="px-4 py-10 text-center text-sm text-muted-foreground">
                  Chưa có giao dịch trong bộ lọc này.
                </p>
              ) : null}
            </div>
            <div ref={sentinel} className="h-8" />
            {listQuery.isFetchingNextPage ? (
              <p className="pb-3 text-center text-xs text-muted-foreground">Đang tải thêm...</p>
            ) : null}
          </Card>
        </>
      ) : (
        <TransactionCalendar
          keyword={queryFilters.keyword}
          walletId={queryFilters.walletId}
          categoryIds={queryFilters.categoryIds}
          minAmount={queryFilters.minAmount}
          maxAmount={queryFilters.maxAmount}
          onSelectDay={(date) => {
            setFilters({
              ...filters,
              period: "custom",
              from: date,
              to: date,
            });
            setView("list");
          }}
        />
      )}

      <TransactionDialog
        open={Boolean(editing)}
        onOpenChange={(open) => {
          if (!open) {
            setEditing(null);
          }
        }}
        transaction={editing}
      />
      <ImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        onDone={() => {
          void queryClient.invalidateQueries();
        }}
      />
      <TransactionBulkEditDialog
        open={bulkEditOpen}
        onOpenChange={setBulkEditOpen}
        ids={selected}
        transactions={items.filter((item) => selected.includes(item.id))}
        onDone={() => setSelected([])}
      />
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Xóa giao dịch đã chọn?"
        description={`Bạn đang xóa ${selected.length} giao dịch (kể cả cả ngày đã chọn). Số dư ví sẽ được hoàn lại.`}
        confirmLabel="Xóa"
        destructive
        onConfirm={() => deleteMutation.mutate(selected)}
      />
      <ReceiptViewer
        images={viewer.images}
        open={viewer.open}
        onOpenChange={(open) => setViewer((current) => ({ ...current, open }))}
      />
    </div>
  );
}

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { format } from "date-fns";
import { CalendarDays, Ellipsis, List, Search, SlidersHorizontal, X } from "lucide-react";
import { toast } from "sonner";
import { listCategories } from "@/actions/categories";
import {
  deleteTransactionsAction,
  getTransactionTotalsAction,
  listTransactionIdsByDayAction,
  listTransactionsAction,
} from "@/actions/transactions";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DateRangePicker } from "@/components/date-range-picker";
import { PageHeader } from "@/components/layout/page-header";
import { PeriodChip } from "@/components/period-chip";
import { ReceiptViewer } from "@/components/receipt-viewer";
import { sectionLinkClass } from "@/components/section-title";
import { SummaryStrip } from "@/components/summary-strip";
import { ImportDialog } from "@/components/transactions/import-dialog";
import { TransactionBulkEditDialog } from "@/components/transactions/transaction-bulk-edit-dialog";
import { TransactionCalendar } from "@/components/transactions/transaction-calendar";
import { TransactionDialog } from "@/components/transactions/transaction-dialog";
import {
  DEFAULT_FILTER,
  TransactionFilters,
  hiddenFilterCount,
  type TransactionFilterState,
} from "@/components/transactions/transaction-filters";
import { TransactionRow } from "@/components/transactions/transaction-row";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { useSelectedWallet } from "@/components/wallets/selected-wallet-context";
import { WalletSwitcher } from "@/components/wallets/wallet-switcher";
import { useDebounce } from "@/hooks/use-debounce";
import { toVnDateKey } from "@/lib/date-range";
import { formatDayLabel, formatVnd } from "@/lib/format";
import type { ReceiptImage } from "@/lib/receipt-image";
import { cn } from "@/lib/utils";
import type { TransactionClient } from "@/types";

interface DayGroup {
  dateKey: string;
  items: TransactionClient[];
  /** Thu − chi of the day. */
  net: number;
}

function groupByDay(items: TransactionClient[]): DayGroup[] {
  const groups = new Map<string, DayGroup>();
  for (const item of items) {
    const dateKey = toVnDateKey(item.occurredAt);
    const group = groups.get(dateKey) ?? { dateKey, items: [], net: 0 };
    groups.set(dateKey, group);
    group.items.push(item);
    if (item.type !== "transfer") {
      group.net += item.type === "income" ? item.amount : -item.amount;
    }
  }
  return [...groups.values()];
}

export function TransactionList({ initialSearch = false }: { initialSearch?: boolean }) {
  const queryClient = useQueryClient();
  const { selectedWalletId } = useSelectedWallet();
  const [filters, setFilters] = useState<TransactionFilterState>(DEFAULT_FILTER);
  const [filterOpen, setFilterOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(initialSearch);
  const [view, setView] = useState<"list" | "calendar">("list");
  const [selecting, setSelecting] = useState(false);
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
      stopSelecting();
      await queryClient.invalidateQueries();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const allSelected = items.length > 0 && items.every((item) => selected.includes(item.id));

  function stopSelecting() {
    setSelecting(false);
    setSelected([]);
  }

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

  function exportUrl(fileFormat: "xlsx" | "csv") {
    const params = new URLSearchParams({
      format: fileFormat,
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

  const today = toVnDateKey(new Date());
  const income = totalsQuery.data?.income ?? 0;
  const expense = totalsQuery.data?.expense ?? 0;
  const filterCount = hiddenFilterCount(filters);

  return (
    <div className={cn("space-y-4 md:space-y-5", selecting && "pb-16")}>
      {selecting ? (
        <header className="sticky top-0 z-30 -mx-4 flex min-h-11 items-center gap-1 bg-background px-4 py-1 md:mx-0 md:px-0">
          <Button
            variant="ghost"
            size="icon"
            className="-ml-2.5"
            aria-label="Thoát chọn nhiều"
            onClick={stopSelecting}
          >
            <X />
          </Button>
          <h1 className="flex-1 text-[1.0625rem] font-semibold" aria-live="polite">
            Đã chọn {selected.length}
          </h1>
          <Button
            variant="link"
            className="-mr-2 px-2 text-[0.8125rem] font-medium"
            onClick={() => setSelected(allSelected ? [] : items.map((item) => item.id))}
          >
            {allSelected ? "Bỏ chọn" : "Chọn tất cả"}
          </Button>
        </header>
      ) : (
        <>
          <PageHeader title="Giao dịch">
            <Button
              variant={searchOpen ? "soft" : "outline"}
              size="icon"
              aria-label="Tìm giao dịch"
              aria-expanded={searchOpen}
              onClick={() => {
                if (searchOpen) {
                  setFilters({ ...filters, keyword: "" });
                }
                setSearchOpen(!searchOpen);
              }}
            >
              <Search />
            </Button>
            <Button
              variant="outline"
              size="icon"
              aria-label={view === "list" ? "Xem dạng lịch" : "Xem dạng danh sách"}
              onClick={() => setView(view === "list" ? "calendar" : "list")}
            >
              {view === "list" ? <CalendarDays /> : <List />}
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="icon" aria-label="Thao tác khác">
                  <Ellipsis />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuItem
                  disabled={view !== "list" || items.length === 0}
                  onSelect={() => setSelecting(true)}
                >
                  Chọn nhiều
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => setImportOpen(true)}>
                  Nhập từ Excel
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <a href={exportUrl("xlsx")}>Xuất Excel</a>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <a href={exportUrl("csv")}>Xuất CSV</a>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <a href="/api/export/template">Tải file mẫu</a>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </PageHeader>
          {searchOpen ? (
            <Input
              type="search"
              autoFocus
              aria-label="Tìm theo ghi chú"
              placeholder="Tìm theo ghi chú"
              value={filters.keyword}
              onChange={(event) => setFilters({ ...filters, keyword: event.target.value })}
            />
          ) : null}
          <div className="flex items-center gap-2">
            {view === "list" ? (
              <PeriodChip
                value={filters.period}
                onChange={(period) => setFilters({ ...filters, period })}
              />
            ) : null}
            <WalletSwitcher />
            <Button
              variant={filterCount > 0 ? "soft" : "outline"}
              size="icon"
              className="relative ml-auto text-primary md:ml-0"
              aria-label={filterCount > 0 ? `Bộ lọc, đang dùng ${filterCount}` : "Bộ lọc"}
              onClick={() => setFilterOpen(true)}
            >
              <SlidersHorizontal />
              {filterCount > 0 ? (
                <span className="absolute -top-0.5 -right-0.5 flex size-5 items-center justify-center rounded-full bg-primary text-xs text-primary-foreground">
                  {filterCount}
                </span>
              ) : null}
            </Button>
          </div>
          {view === "list" && filters.period === "custom" ? (
            <div className="sm:w-72">
              <DateRangePicker
                from={filters.from ? new Date(filters.from) : undefined}
                to={filters.to ? new Date(filters.to) : undefined}
                onChange={(range) =>
                  setFilters({
                    ...filters,
                    from: range.from ? format(range.from, "yyyy-MM-dd") : undefined,
                    to: range.to ? format(range.to, "yyyy-MM-dd") : undefined,
                  })
                }
              />
            </div>
          ) : null}
        </>
      )}

      {view === "calendar" ? (
        <TransactionCalendar
          keyword={queryFilters.keyword}
          walletId={queryFilters.walletId}
          categoryIds={queryFilters.categoryIds}
          minAmount={queryFilters.minAmount}
          maxAmount={queryFilters.maxAmount}
          onSelectDay={(date) => {
            setFilters({ ...filters, period: "custom", from: date, to: date });
            setView("list");
          }}
        />
      ) : (
        <>
          {selecting ? null : (
            <SummaryStrip
              items={[
                { label: "Thu", amount: income, tone: "income" },
                { label: "Chi", amount: expense, tone: "expense" },
                { label: "Còn lại", amount: income - expense },
              ]}
            />
          )}
          {groups.map((group) => {
            const dayChecked = group.items.every((item) => selected.includes(item.id));
            return (
              <section key={group.dateKey} className="space-y-2">
                <div className="flex items-center justify-between gap-3 px-1 text-[0.8125rem] leading-[1.125rem] font-medium">
                  <h2 className="text-muted-foreground">
                    {formatDayLabel(group.dateKey, today)}
                  </h2>
                  {selecting ? (
                    <button
                      type="button"
                      className={sectionLinkClass}
                      disabled={pendingDay === group.dateKey}
                      onClick={() => void toggleDay(group.dateKey, !dayChecked)}
                    >
                      {dayChecked ? "Bỏ chọn ngày" : "Chọn cả ngày"}
                    </button>
                  ) : (
                    <p className={group.net < 0 ? "text-expense" : "text-income"}>
                      {group.net > 0 ? "+" : ""}
                      {formatVnd(group.net)}
                    </p>
                  )}
                </div>
                <Card className="gap-0 py-1">
                  {group.items.map((item) => (
                    <TransactionRow
                      key={item.id}
                      item={item}
                      selected={selecting ? selected.includes(item.id) : undefined}
                      onClick={() =>
                        selecting
                          ? setSelected((current) =>
                              current.includes(item.id)
                                ? current.filter((id) => id !== item.id)
                                : [...current, item.id],
                            )
                          : setEditing(item)
                      }
                      onViewReceipts={() => setViewer({ images: item.receipts, open: true })}
                    />
                  ))}
                </Card>
              </section>
            );
          })}
          {items.length === 0 ? (
            listQuery.isLoading ? (
              <div className="h-48 animate-pulse rounded-xl bg-muted" />
            ) : (
              <Card className="px-4 py-10 text-center text-muted-foreground">
                Chưa có giao dịch trong bộ lọc này.
              </Card>
            )
          ) : null}
          <div ref={sentinel} className="h-4" />
          {listQuery.isFetchingNextPage ? (
            <p className="text-center text-xs text-muted-foreground">Đang tải thêm...</p>
          ) : null}
        </>
      )}

      {selecting ? (
        // Covers the bottom navigation while choosing.
        <div className="fixed inset-x-0 bottom-0 z-45 border-t bg-card px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] md:left-62 md:px-8">
          <div className="mx-auto flex max-w-6xl gap-2 md:justify-end">
            <Button
              variant="soft"
              className="flex-1 md:flex-none"
              disabled={selected.length === 0}
              onClick={() => setBulkEditOpen(true)}
            >
              Sửa {selected.length} dòng
            </Button>
            <Button
              variant="destructive"
              className="flex-1 md:flex-none md:px-8"
              disabled={selected.length === 0 || deleteMutation.isPending}
              onClick={() => setConfirmOpen(true)}
            >
              Xóa
            </Button>
          </div>
        </div>
      ) : null}

      <TransactionFilters
        open={filterOpen}
        onOpenChange={setFilterOpen}
        value={filters}
        onChange={setFilters}
        categories={categoriesQuery.data ?? []}
        hidePeriod={view === "calendar"}
      />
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
        onDone={stopSelecting}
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

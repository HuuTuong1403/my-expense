"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { format } from "date-fns";
import { useRouter } from "next/navigation";
import { CalendarDays, Ellipsis, List, Search, SlidersHorizontal, X } from "lucide-react";
import { toast } from "sonner";
import { listCategories } from "@/actions/categories";
import {
  getTransactionTotalsAction,
  listTransactionIdsByDayAction,
  listTransactionsAction,
} from "@/actions/transactions";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DateRangePicker } from "@/components/date-range-picker";
import { PageHeader } from "@/components/layout/page-header";
import { PeriodChip } from "@/components/period-chip";
import { ReceiptViewer } from "@/components/receipt-viewer";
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
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { useSelectedWallet } from "@/components/wallets/selected-wallet-context";
import { WalletSwitcher } from "@/components/wallets/wallet-switcher";
import { useUndoableDelete } from "@/components/transactions/use-undoable-delete";
import { useDebounce } from "@/hooks/use-debounce";
import { toVnDateKey } from "@/lib/date-range";
import { formatDayLabel, formatVnd } from "@/lib/format";
import type { ReceiptImage } from "@/lib/receipt-image";
import { groupByDay } from "@/lib/transaction-groups";
import type { TransactionClient } from "@/types";

/** Debts are changed on their own page, so their rows cannot be ticked. */
const isSelectable = (item: TransactionClient) => item.type !== "debt";

export function TransactionList({ initialSearch = false }: { initialSearch?: boolean }) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const { selectedWalletId } = useSelectedWallet();
  const [filters, setFilters] = useState<TransactionFilterState>(DEFAULT_FILTER);
  const [filterOpen, setFilterOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(initialSearch);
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
  // Rows hidden by a new filter must not stay selected: "Xóa" would take them too.
  const [selectionFilters, setSelectionFilters] = useState(queryFilters);
  if (selectionFilters !== queryFilters) {
    setSelectionFilters(queryFilters);
    setSelected([]);
  }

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

  const { pending: deleting, remove } = useUndoableDelete();

  const deletesInstallment = items.some(
    (item) => item.installmentId && selected.includes(item.id),
  );
  const selectableIds = items.filter(isSelectable).map((item) => item.id);
  const allSelected = selectableIds.every((id) => selected.includes(id));

  function toggleItem(id: string) {
    setSelected((current) =>
      current.includes(id) ? current.filter((other) => other !== id) : [...current, id],
    );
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
    <div className="space-y-4 md:space-y-5">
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
          <SummaryStrip
            items={[
              { label: "Thu", amount: income, tone: "income" },
              { label: "Chi", amount: expense, tone: "expense" },
              { label: "Còn lại", amount: income - expense },
            ]}
          />
          {selectableIds.length > 0 ? (
            <label className="flex min-h-11 w-fit cursor-pointer items-center gap-3 pr-2 pl-4.25 text-sm font-medium">
              <Checkbox
                checked={allSelected}
                onCheckedChange={(checked) =>
                  setSelected(checked === true ? selectableIds : [])
                }
              />
              {listQuery.hasNextPage ? "Chọn tất cả dòng đã tải" : "Chọn tất cả"}
            </label>
          ) : null}
          {groups.map((group) => {
            const selectable = group.items.filter(isSelectable);
            const dayChecked = selectable.every((item) => selected.includes(item.id));
            return (
              <section key={group.dateKey} className="space-y-2">
                <div className="flex items-center justify-between gap-3 pr-1 pl-4.25 text-[0.8125rem] leading-[1.125rem] font-medium">
                  <label className="flex min-h-9 cursor-pointer items-center gap-3 text-muted-foreground">
                    {selectable.length > 0 ? (
                      <Checkbox
                        checked={dayChecked}
                        disabled={pendingDay === group.dateKey}
                        aria-label={`Chọn cả ngày ${formatDayLabel(group.dateKey, today)}`}
                        onCheckedChange={(checked) =>
                          void toggleDay(group.dateKey, checked === true)
                        }
                      />
                    ) : (
                      // Keeps the heading in line with those of the other days.
                      <span className="size-6 shrink-0" aria-hidden />
                    )}
                    <h2>{formatDayLabel(group.dateKey, today)}</h2>
                  </label>
                  <p className={group.net < 0 ? "text-expense" : "text-income"}>
                    {group.net > 0 ? "+" : ""}
                    {formatVnd(group.net)}
                  </p>
                </div>
                <Card className="gap-0 py-1">
                  {group.items.map((item) => (
                    <TransactionRow
                      key={item.id}
                      item={item}
                      selected={selected.includes(item.id)}
                      onSelectedChange={
                        isSelectable(item) ? () => toggleItem(item.id) : undefined
                      }
                      keepCheckboxSpace
                      // Once something is ticked, the whole row ticks too.
                      onClick={() => {
                        if (selected.length > 0) {
                          if (isSelectable(item)) toggleItem(item.id);
                        } else if (isSelectable(item)) {
                          setEditing(item);
                        } else {
                          router.push(`/debts?confirm=${item.debtId}`);
                        }
                      }}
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

      {view === "list" && selected.length > 0 ? (
        // Covers the bottom navigation while choosing.
        <div className="fixed inset-x-0 bottom-0 z-45 border-t bg-card px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] md:left-62 md:px-8">
          <div className="mx-auto flex max-w-6xl items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              className="-ml-2.5"
              aria-label="Bỏ chọn tất cả"
              onClick={() => setSelected([])}
            >
              <X />
            </Button>
            <p className="min-w-0 flex-1 truncate text-sm font-semibold" aria-live="polite">
              Đã chọn {selected.length}
            </p>
            <Button variant="soft" onClick={() => setBulkEditOpen(true)}>
              Sửa
            </Button>
            <Button
              variant="destructive"
              disabled={deleting}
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
        onDone={() => setSelected([])}
      />
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Xóa giao dịch đã chọn?"
        description={`Bạn đang xóa ${selected.length} giao dịch. Số dư ví sẽ được hoàn lại.${
          deletesInstallment
            ? " Kỳ trả góp vẫn được tính là đã trả. Muốn ghi lại, hãy sửa số kỳ đã trả của khoản."
            : ""
        }`}
        confirmLabel="Xóa"
        destructive
        onConfirm={async () => {
          if (await remove(selected)) {
            setSelected([]);
          }
        }}
      />
      <ReceiptViewer
        images={viewer.images}
        open={viewer.open}
        onOpenChange={(open) => setViewer((current) => ({ ...current, open }))}
      />
    </div>
  );
}

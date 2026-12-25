"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { format } from "date-fns";
import { vi } from "date-fns/locale";
import { Landmark, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SavingsAccountDialog } from "@/components/savings/savings-account-dialog";
import { SavingsDepositDialog } from "@/components/savings/savings-deposit-dialog";
import { SavingsWithdrawDialog } from "@/components/savings/savings-withdraw-dialog";
import { SavingsCloseDialog } from "@/components/savings/savings-close-dialog";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { HeroTotal } from "@/components/hero-total";
import { PageHeader } from "@/components/layout/page-header";
import {
  deleteSavingsAccountAction,
  listSavingsAccountsAction,
  previewDeleteSavingsAction,
} from "@/actions/savings";
import { formatVnd } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { SavingsAccountClient } from "@/types";

function termProgress(account: SavingsAccountClient): number {
  const start = new Date(account.startDate).getTime();
  const end = new Date(account.maturityDate).getTime();
  const now = Date.now();
  if (end <= start) {
    return 100;
  }
  return Math.min(100, Math.max(0, ((now - start) / (end - start)) * 100));
}

export function SavingsManager() {
  const query = useQuery({
    queryKey: ["savings-accounts"],
    queryFn: async () => {
      const result = await listSavingsAccountsAction();
      if (!result.success || !result.data) {
        throw new Error("Không tải được sổ tiết kiệm");
      }
      return result.data;
    },
  });

  const [createOpen, setCreateOpen] = useState(false);
  const [depositTarget, setDepositTarget] = useState<SavingsAccountClient | null>(
    null,
  );
  const [withdrawTarget, setWithdrawTarget] =
    useState<SavingsAccountClient | null>(null);
  const [closeTarget, setCloseTarget] = useState<SavingsAccountClient | null>(
    null,
  );

  const queryClient = useQueryClient();
  const router = useRouter();
  const [deleteTarget, setDeleteTarget] = useState<{
    account: SavingsAccountClient;
    count: number;
  } | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  async function requestDelete(account: SavingsAccountClient) {
    setDeletingId(account.id);
    const result = await previewDeleteSavingsAction(account.id);
    setDeletingId(null);
    if (!result.success) {
      toast.error(result.error);
      return;
    }
    setDeleteTarget({ account, count: result.data.transactionCount });
  }

  async function confirmDelete() {
    if (!deleteTarget) {
      return;
    }
    const { account } = deleteTarget;
    setDeleteTarget(null);
    setDeletingId(account.id);
    const result = await deleteSavingsAccountAction(account.id);
    setDeletingId(null);
    if (!result.success) {
      toast.error(result.error);
      return;
    }
    toast.success("Đã xoá sổ tiết kiệm");
    await queryClient.invalidateQueries();
    router.refresh();
  }

  const items = query.data?.items ?? [];
  const totalPrincipal = query.data?.totalPrincipal ?? 0;

  return (
    <div className="space-y-4 md:space-y-5">
      <PageHeader title="Sổ tiết kiệm" back>
        <Button
          variant="outline"
          size="icon"
          className="text-primary"
          aria-label="Mở sổ mới"
          onClick={() => setCreateOpen(true)}
        >
          <Plus />
        </Button>
      </PageHeader>
      <HeroTotal label="Tổng gốc đang gửi" amount={totalPrincipal} />

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {items.map((account) => {
          const progress = termProgress(account);
          const matured =
            account.status === "active" &&
            new Date(account.maturityDate).getTime() <= Date.now();
          return (
            <Card key={account.id}>
              <CardHeader className="flex flex-row items-start gap-3 space-y-0">
                <div className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
                  <Landmark className="size-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle className="truncate">{account.name}</CardTitle>
                    <Badge
                      variant={
                        account.status === "closed"
                          ? "secondary"
                          : matured
                            ? "default"
                            : "outline"
                      }
                    >
                      {account.status === "closed"
                        ? "Đã tất toán"
                        : matured
                          ? "Đến hạn"
                          : "Đang gửi"}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {account.bankName || "—"} · {account.interestRate}%/năm ·{" "}
                    {account.termMonths} tháng
                  </p>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-end justify-between gap-2">
                  <div>
                    <p className="text-xs text-muted-foreground">Số dư gốc</p>
                    <p className="text-xl font-semibold">
                      {formatVnd(account.currentBalance)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-muted-foreground">
                      Lãi dự kiến (đáo hạn)
                    </p>
                    <p className="font-medium text-income">
                      {formatVnd(account.expectedInterest)}
                    </p>
                  </div>
                </div>
                <div>
                  <div className="mb-1 flex justify-between text-xs text-muted-foreground">
                    <span>
                      {format(new Date(account.startDate), "dd/MM/yyyy", {
                        locale: vi,
                      })}
                    </span>
                    <span>
                      Đáo hạn{" "}
                      {format(new Date(account.maturityDate), "dd/MM/yyyy", {
                        locale: vi,
                      })}
                      {account.status === "active"
                        ? ` · còn ${Math.max(0, account.daysRemaining)} ngày`
                        : ""}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-muted">
                    <div
                      className={cn(
                        "h-full rounded-full bg-primary transition-all",
                        account.status === "closed" && "bg-muted-foreground",
                      )}
                      style={{
                        width: `${account.status === "closed" ? 100 : progress}%`,
                      }}
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {account.status === "active" ? (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setDepositTarget(account)}
                        disabled={deletingId === account.id}
                      >
                        Gửi thêm
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setWithdrawTarget(account)}
                        disabled={
                          account.currentBalance <= 0 ||
                          deletingId === account.id
                        }
                      >
                        Rút
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => setCloseTarget(account)}
                        disabled={deletingId === account.id}
                      >
                        Tất toán
                      </Button>
                    </>
                  ) : null}
                  <Button
                    size="sm"
                    variant="ghost"
                    className="ml-auto text-expense"
                    disabled={deletingId === account.id}
                    onClick={() => void requestDelete(account)}
                  >
                    <Trash2 className="size-4" />
                    {deletingId === account.id ? "Đang xoá..." : "Xoá"}
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {items.length === 0 && !query.isLoading ? (
        <Card className="items-center gap-2 px-4 py-8 text-center">
          <Landmark className="size-8 text-muted-foreground" />
          <p className="font-semibold">Chưa có sổ tiết kiệm</p>
          <Button className="mt-2" onClick={() => setCreateOpen(true)}>
            Mở sổ mới
          </Button>
        </Card>
      ) : null}

      <SavingsAccountDialog open={createOpen} onOpenChange={setCreateOpen} />
      <SavingsDepositDialog
        open={Boolean(depositTarget)}
        account={depositTarget}
        onOpenChange={(open) => {
          if (!open) setDepositTarget(null);
        }}
      />
      <SavingsWithdrawDialog
        open={Boolean(withdrawTarget)}
        account={withdrawTarget}
        onOpenChange={(open) => {
          if (!open) setWithdrawTarget(null);
        }}
      />
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Xoá sổ tiết kiệm"
        description={
          deleteTarget
            ? `Xoá sổ "${deleteTarget.account.name}" sẽ xoá ${deleteTarget.count} giao dịch liên quan và hoàn lại số dư cho các ví. Không thể hoàn tác.`
            : ""
        }
        confirmLabel="Xoá"
        destructive
        onConfirm={() => void confirmDelete()}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      />
      <SavingsCloseDialog
        open={Boolean(closeTarget)}
        account={closeTarget}
        onOpenChange={(open) => {
          if (!open) setCloseTarget(null);
        }}
      />
    </div>
  );
}

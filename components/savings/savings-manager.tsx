"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { vi } from "date-fns/locale";
import { Landmark, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SavingsAccountDialog } from "@/components/savings/savings-account-dialog";
import { SavingsDepositDialog } from "@/components/savings/savings-deposit-dialog";
import { SavingsWithdrawDialog } from "@/components/savings/savings-withdraw-dialog";
import { SavingsCloseDialog } from "@/components/savings/savings-close-dialog";
import { listSavingsAccountsAction } from "@/actions/savings";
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

  const items = query.data?.items ?? [];
  const totalPrincipal = query.data?.totalPrincipal ?? 0;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Tổng gốc đang gửi</CardTitle>
        </CardHeader>
        <CardContent className="text-2xl font-semibold">
          {formatVnd(totalPrincipal)}
        </CardContent>
      </Card>

      <Button onClick={() => setCreateOpen(true)}>
        <Plus className="size-4" />
        Mở sổ mới
      </Button>

      <div className="grid gap-3 lg:grid-cols-2">
        {items.map((account) => {
          const progress = termProgress(account);
          const matured =
            account.status === "active" &&
            new Date(account.maturityDate).getTime() <= Date.now();
          return (
            <Card key={account.id}>
              <CardHeader className="flex flex-row items-start gap-3 space-y-0">
                <div className="flex size-10 items-center justify-center rounded-full bg-teal-500/15 text-teal-700">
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
                    <p className="font-medium text-emerald-600">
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
                        "h-full rounded-full bg-teal-600 transition-all",
                        account.status === "closed" && "bg-muted-foreground",
                      )}
                      style={{
                        width: `${account.status === "closed" ? 100 : progress}%`,
                      }}
                    />
                  </div>
                </div>
                {account.status === "active" ? (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setDepositTarget(account)}
                    >
                      Gửi thêm
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setWithdrawTarget(account)}
                      disabled={account.currentBalance <= 0}
                    >
                      Rút
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => setCloseTarget(account)}
                    >
                      Tất toán
                    </Button>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          );
        })}
      </div>

      {items.length === 0 && !query.isLoading ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          Chưa có sổ tiết kiệm. Bấm “Mở sổ mới” để bắt đầu.
        </p>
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

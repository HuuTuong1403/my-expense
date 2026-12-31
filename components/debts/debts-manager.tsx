"use client";

import { useState } from "react";
import { HandCoins, Plus } from "lucide-react";
import { deleteDebtAction, removeDebtPaymentAction } from "@/actions/debts";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DebtDialog } from "@/components/debts/debt-dialog";
import { DebtPaymentDialog, type PayMode } from "@/components/debts/debt-payment-dialog";
import { DebtPersonDetail } from "@/components/debts/debt-person-detail";
import { DebtPersonList } from "@/components/debts/debt-person-list";
import {
  DEBT_TABS,
  debtTitle,
  useDebtView,
  useDebts,
  walletLabel,
  type DebtTab,
} from "@/components/debts/use-debts";
import { useSelectedItem } from "@/components/installments/use-installments";
import { PageHeader } from "@/components/layout/page-header";
import { PushInvite } from "@/components/push/push-invite";
import { SummaryStrip } from "@/components/summary-strip";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAction } from "@/components/use-action";
import { debtTotals, groupByPerson } from "@/lib/debt";
import { formatVnd } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { DebtClient, DebtPaymentClient } from "@/types";

interface DeleteTarget {
  debt: DebtClient;
  /** Only this payment; the whole debt without it. */
  payment?: DebtPaymentClient;
}

export function DebtsManager() {
  const query = useDebts();
  const items = query.data?.items;
  // Without data, or with a refresh waiting for the network, nothing is known to be missing.
  const view = useDebtView(items, query.isSuccess && query.fetchStatus === "idle");
  const { run } = useAction();
  const [form, setForm] = useState<{ open: boolean; item: DebtClient | null }>({
    open: false,
    item: null,
  });
  const [paying, setPayingId] = useSelectedItem(items, (item) => item.status === "active");
  const [payMode, setPayMode] = useState<PayMode>("partial");
  // The target stays while the dialog is closing.
  const [deleting, setDeleting] = useState<{ open: boolean; target: DeleteTarget | null }>({
    open: false,
    target: null,
  });

  if (query.isError && !query.data) {
    return (
      <div className="space-y-3">
        <PageHeader title="Ghi nợ" back />
        <p className="text-sm text-muted-foreground">Không tải được khoản nợ.</p>
        <Button variant="outline" onClick={() => query.refetch()}>
          Thử lại
        </Button>
      </div>
    );
  }
  if (!query.data || !items) {
    return (
      <div className="space-y-4">
        <PageHeader title="Ghi nợ" back />
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  const { today } = query.data;
  const active = items.filter((item) => item.status === "active");
  const totals = debtTotals(active);
  const { tab, groups, opened } = view;
  // A wide screen always has a person beside the list.
  const shown = opened ?? groups[0];
  const deletingDebt =
    items.find((item) => item.id === deleting.target?.debt.id) ?? deleting.target?.debt;
  const deletingPayment = deleting.target?.payment;
  const formItem = items.find((item) => item.id === form.item?.id) ?? form.item;

  const add = () => setForm({ open: true, item: null });
  const addButtons = (
    <>
      <Button
        variant="outline"
        size="icon"
        className="text-primary md:hidden"
        aria-label="Thêm khoản nợ"
        onClick={add}
      >
        <Plus />
      </Button>
      <Button variant="outline" className="hidden md:inline-flex" onClick={add}>
        Thêm khoản nợ
      </Button>
    </>
  );

  async function onDelete({ debt, payment }: DeleteTarget) {
    if (payment) {
      await run(
        () => removeDebtPaymentAction({ id: debt.id, paymentId: payment.id }),
        `Đã xóa lần trả ${formatVnd(payment.amount)}`,
      );
    } else {
      await run(() => deleteDebtAction({ id: debt.id }), "Đã xóa khoản nợ");
    }
  }

  return (
    <div className="space-y-4 md:space-y-5">
      <div className={cn(opened && "hidden lg:block")}>
        <PageHeader title="Ghi nợ" back>
          {addButtons}
        </PageHeader>
      </div>
      {opened ? (
        <div className="lg:hidden">
          <PageHeader title={opened.person} onBack={view.closePerson}>
            {addButtons}
          </PageHeader>
        </div>
      ) : null}

      {items.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-8 text-center">
            <HandCoins className="size-8 text-muted-foreground" />
            <p className="font-medium">Chưa có khoản nợ</p>
            <p className="text-sm text-muted-foreground">
              Ghi lại ai đang nợ bạn và bạn đang nợ ai, trả dần hoặc tất toán.
            </p>
            <Button className="mt-2" onClick={add}>
              Thêm khoản đầu tiên
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-start">
          <div className={cn("space-y-4", opened && "hidden lg:block")}>
            <SummaryStrip
              items={[
                { label: "Người khác nợ mình", amount: totals.lend, tone: "income" },
                { label: "Mình nợ", amount: totals.borrow, tone: "expense" },
              ]}
            />
            {active.some((item) => item.dueDate !== null) ? <PushInvite /> : null}
            <Tabs value={tab} onValueChange={(value) => view.setTab(value as DebtTab)}>
              <TabsList className="w-full" aria-label="Loại khoản nợ">
                {DEBT_TABS.map(({ value, label }) => (
                  <TabsTrigger key={value} value={value}>
                    {label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
            <DebtPersonList
              tab={tab}
              groups={groups}
              today={today}
              openedKey={opened?.key}
              shownKey={shown?.key}
              onOpen={view.openPerson}
            />
          </div>
          {shown ? (
            <div className={cn(!opened && "hidden lg:block")}>
              <DebtPersonDetail
                tab={tab}
                group={shown}
                today={today}
                linkedId={opened ? view.linkedId : null}
                onPay={(debt, mode) => {
                  setPayMode(mode);
                  setPayingId(debt.id);
                }}
                onEdit={(debt) => {
                  // Keeps this person beside the list if the edit changes the order.
                  view.pinPerson(shown.key);
                  setForm({ open: true, item: debt });
                }}
                onDelete={(debt) => setDeleting({ open: true, target: { debt } })}
                onDeletePayment={(debt, payment) =>
                  setDeleting({ open: true, target: { debt, payment } })
                }
              />
            </div>
          ) : null}
        </div>
      )}

      <DebtDialog
        open={form.open}
        item={formItem}
        direction={tab === "borrow" ? "borrow" : "lend"}
        people={groupByPerson(items).map((group) => group.person)}
        today={today}
        onOpenChange={(open) => setForm((current) => ({ ...current, open }))}
      />
      <DebtPaymentDialog
        item={paying}
        mode={payMode}
        today={today}
        onOpenChange={(open) => {
          if (!open) setPayingId(null);
        }}
      />
      <ConfirmDialog
        open={deleting.open}
        onOpenChange={(open) => setDeleting((current) => ({ ...current, open }))}
        title={
          deletingPayment
            ? `Xóa lần trả ${formatVnd(deletingPayment.amount)}?`
            : `Xóa ${deletingDebt ? debtTitle(deletingDebt) : "khoản nợ"}?`
        }
        description={
          deletingDebt
            ? deleteDescription({ debt: deletingDebt, payment: deletingPayment })
            : ""
        }
        confirmLabel="Xóa"
        destructive
        onConfirm={() => {
          if (deleting.target) void onDelete(deleting.target);
        }}
      />
    </div>
  );
}

/** Says what deleting does to the wallets. */
function deleteDescription({ debt, payment }: DeleteTarget): string {
  if (payment) {
    const balance = payment.walletId
      ? `Số dư ${walletLabel(payment)} được hoàn lại.`
      : "Lần trả này không dùng ví nên số dư không đổi.";
    return debt.status === "settled" ? `${balance} Khoản này trở lại đang nợ.` : balance;
  }
  return debt.walletId || debt.payments.some((entry) => entry.walletId)
    ? "Mọi giao dịch của khoản này cũng bị xóa và số dư các ví được hoàn lại."
    : "Khoản này không dùng ví nên số dư không đổi.";
}

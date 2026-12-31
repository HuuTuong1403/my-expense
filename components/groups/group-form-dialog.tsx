"use client";

import { useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useSession } from "next-auth/react";
import { Lock, Minus, Plus, X } from "lucide-react";
import { createGroupAction, updateGroupAction } from "@/actions/groups";
import { AmountInput, parseAmountInput } from "@/components/amount-input";
import { focusDialog } from "@/components/groups/focus-dialog";
import { MemberAvatar } from "@/components/groups/member-avatar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useAction } from "@/components/use-action";
import { cleanPerson } from "@/lib/debt";
import { formatVnd } from "@/lib/format";
import {
  GROUP_CHANGED,
  MAX_MEMBERS,
  MIN_MEMBERS,
  addMember,
  memberNameErrors,
  memberRows,
  removeLastMember,
  removeMember,
  type MemberList,
  type NameError,
} from "@/lib/group-form";
import type { GroupSheet } from "@/types";

/** The server's bound: 12 digits. */
const MAX_FUND = 999_999_999_999;

const NAME_ERRORS: Record<Exclude<NameError, null>, string> = {
  empty: "Nhập tên người này",
  duplicate: "Tên này đã có trong nhóm",
};

interface GroupFormProps {
  /** The group being edited; without it a new one is created. */
  sheet?: GroupSheet;
  onSaved: (id: string) => void;
}

interface GroupFormDialogProps extends GroupFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function GroupFormDialog({ open, onOpenChange, ...form }: GroupFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        aria-describedby={undefined}
        // A new group starts at its name; an existing one is not meant to be retyped.
        onOpenAutoFocus={form.sheet ? focusDialog : undefined}
      >
        <DialogHeader>
          <DialogTitle>{form.sheet ? "Sửa nhóm" : "Tạo nhóm"}</DialogTitle>
        </DialogHeader>
        {/* Keyed by the group only: a refetch must not reset what is typed. */}
        <GroupForm key={form.sheet?.id ?? "new"} {...form} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function startMembers(sheet: GroupSheet | undefined): MemberList {
  return {
    members: sheet
      ? sheet.members.map(({ id, name }) => ({ key: id, id, name }))
      : [
          { key: "owner", name: null },
          { key: "new-0", name: "" },
        ],
    removed: [],
  };
}

function GroupForm({ sheet, onSaved, onClose }: GroupFormProps & { onClose: () => void }) {
  const fieldId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const nextKey = useRef(1);
  const session = useSession();
  const { pending, run } = useAction();
  // The version the form was filled from: saving over a newer one is refused.
  const [settingsVersion] = useState(sheet?.settingsVersion ?? 0);
  const [name, setName] = useState(sheet?.name ?? "");
  const [list, setList] = useState(() => startMembers(sheet));
  const [fundEnabled, setFundEnabled] = useState(sheet?.fundEnabled ?? false);
  const [fund, setFund] = useState<number | "">(sheet?.fundPerPerson || "");
  const [submitted, setSubmitted] = useState(false);
  // Saving over a newer version is refused for good: the form must be reopened.
  const [stale, setStale] = useState(false);

  const accountName = cleanPerson(session.data?.user?.name ?? "").slice(0, 30);
  const names = list.members.map((member) => member.name ?? accountName);
  const nameErrors = memberNameErrors(names).map((error) =>
    // An empty field is only a mistake once saving was tried.
    error === "empty" && !submitted ? null : error,
  );
  const rows = list.members.map((member) =>
    sheet && member.id ? memberRows(sheet.rows, member.id) : 0,
  );
  const count = list.members.length;
  const perPerson = parseAmountInput(fund);
  const groupNameError = submitted && !name.trim() ? "Nhập tên nhóm" : null;
  const fundError = !fundEnabled
    ? null
    : perPerson > MAX_FUND
      ? "Mức góp quỹ không hợp lệ"
      : submitted && perPerson <= 0
        ? "Nhập mức góp quỹ lớn hơn 0"
        : null;

  function setMemberName(index: number, value: string) {
    setList((current) => ({
      ...current,
      members: current.members.map((member, at) =>
        at === index ? { ...member, name: value } : member,
      ),
    }));
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (pending) return;
    const invalid =
      !name.trim() ||
      memberNameErrors(names).some(Boolean) ||
      (fundEnabled && (perPerson <= 0 || perPerson > MAX_FUND));
    if (invalid) {
      flushSync(() => setSubmitted(true));
      formRef.current?.querySelector<HTMLInputElement>("[aria-invalid=true]")?.focus();
      return;
    }
    const fields = {
      name,
      members: list.members.map((member, index) => ({
        ...(member.id && { id: member.id }),
        name: names[index],
      })),
      fundEnabled,
      fundPerPerson: perPerson > MAX_FUND ? 0 : perPerson,
    };
    let savedId = sheet?.id;
    const saved = await run(
      async () => {
        if (sheet) {
          const result = await updateGroupAction({ ...fields, id: sheet.id, settingsVersion });
          if (!result.success && result.error === GROUP_CHANGED) setStale(true);
          return result;
        }
        const result = await createGroupAction(fields);
        if (result.success) savedId = result.data?.id;
        return result;
      },
      sheet ? "Đã lưu nhóm" : "Đã tạo nhóm",
    );
    if (saved && savedId) {
      onClose();
      onSaved(savedId);
    }
  }

  const lastLocked = rows[count - 1] > 0;

  return (
    <form ref={formRef} noValidate onSubmit={onSubmit} className="grid grid-cols-1 gap-4">
      <div className="grid grid-cols-1 gap-1.5">
        <Label htmlFor={`${fieldId}-name`}>Tên nhóm</Label>
        <Input
          id={`${fieldId}-name`}
          value={name}
          maxLength={60}
          autoComplete="off"
          aria-invalid={groupNameError ? true : undefined}
          aria-describedby={groupNameError ? `${fieldId}-name-error` : undefined}
          onChange={(event) => setName(event.target.value)}
        />
        <FieldError id={`${fieldId}-name-error`} message={groupNameError} />
      </div>

      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-[0.9375rem] leading-[1.375rem] font-semibold">Số người</p>
          <p className="text-[0.8125rem] leading-[1.125rem] text-muted-foreground">
            Từ {MIN_MEMBERS} đến {MAX_MEMBERS} người
          </p>
        </div>
        <Button
          type="button"
          variant="secondary"
          size="icon"
          aria-label="Bớt người"
          disabled={count <= MIN_MEMBERS || lastLocked}
          onClick={() => setList(removeLastMember)}
        >
          <Minus />
        </Button>
        <output aria-label="Số người" className="min-w-7 text-center text-xl font-bold">
          {count}
        </output>
        <Button
          type="button"
          variant="secondary"
          size="icon"
          aria-label="Thêm người"
          disabled={count >= MAX_MEMBERS}
          onClick={() => {
            const key = `new-${nextKey.current++}`;
            setList((current) => addMember(current, key));
          }}
        >
          <Plus />
        </Button>
      </div>

      <fieldset className="grid grid-cols-1 gap-2">
        <legend className="mb-1.5 text-sm font-medium">Tên từng người</legend>
        {list.members.map((member, index) => {
          const id = `${fieldId}-${member.key}`;
          const error = nameErrors[index];
          const locked = sheet !== undefined && (index === 0 || rows[index] > 0);
          const removable = sheet !== undefined && !locked && count > MIN_MEMBERS;
          const lockText =
            index === 0 ? "Người tạo, không bớt được" : `Có ${rows[index]} dòng chi, không bớt được`;
          const describedBy = [error && `${id}-error`, locked && `${id}-lock`]
            .filter(Boolean)
            .join(" ");
          return (
            <div key={member.key} className="flex items-start gap-2.5">
              <MemberAvatar name={names[index]} index={index} className="mt-1.5 md:mt-1" />
              <div className="grid min-w-0 flex-1 grid-cols-1 gap-1">
                <div className="relative">
                  <Label htmlFor={id} className="sr-only">
                    Tên người thứ {index + 1}
                  </Label>
                  <Input
                    id={id}
                    value={names[index]}
                    maxLength={30}
                    autoComplete="off"
                    placeholder="Nhập tên"
                    className={locked || removable ? "pr-12" : undefined}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={describedBy || undefined}
                    onChange={(event) => setMemberName(index, event.target.value)}
                  />
                  {locked ? (
                    <span
                      title={lockText}
                      className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted-foreground"
                    >
                      <Lock aria-hidden className="size-4" />
                      <span id={`${id}-lock`} className="sr-only">
                        {lockText}
                      </span>
                    </span>
                  ) : removable ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="absolute top-1/2 right-0.5 -translate-y-1/2 text-muted-foreground active:not-aria-[haspopup]:-translate-y-1/2"
                      aria-label={`Bớt ${names[index].trim() || `người thứ ${index + 1}`}`}
                      onClick={() => setList((current) => removeMember(current, index))}
                    >
                      <X className="size-4" />
                    </Button>
                  ) : null}
                </div>
                <FieldError id={`${id}-error`} message={error ? NAME_ERRORS[error] : null} />
              </div>
            </div>
          );
        })}
        {sheet ? (
          <p className="text-[0.8125rem] leading-[1.125rem] text-muted-foreground">
            Người đã trả tiền hoặc có ô nhập tay thì không bớt được. Thêm người thì các ô tự chia
            được chia lại.
          </p>
        ) : null}
      </fieldset>

      <div className="grid grid-cols-1 gap-3 rounded-xl border bg-card p-4">
        <div className="flex min-h-11 items-center justify-between gap-3">
          <Label
            htmlFor={`${fieldId}-fund`}
            className="flex-1 flex-col items-start gap-0.5 leading-5"
          >
            <span className="text-[0.9375rem] font-semibold">Dùng quỹ nhóm</span>
            <span className="text-[0.8125rem] font-normal text-muted-foreground">
              Mọi người góp trước một khoản
            </span>
          </Label>
          <Switch id={`${fieldId}-fund`} checked={fundEnabled} onCheckedChange={setFundEnabled} />
        </div>
        {fundEnabled ? (
          <>
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor={`${fieldId}-amount`} className="text-muted-foreground">
                Mỗi người góp
              </Label>
              <AmountInput
                id={`${fieldId}-amount`}
                value={fund}
                onChange={setFund}
                className="w-44"
                invalid={fundError !== null}
                describedBy={fundError ? `${fieldId}-amount-error` : undefined}
              />
            </div>
            <FieldError id={`${fieldId}-amount-error`} message={fundError} />
            <p className="flex flex-wrap items-center justify-between gap-x-3">
              <span className="text-sm text-muted-foreground">Tổng quỹ ({count} người)</span>
              <span className="ml-auto text-[0.9375rem] font-semibold text-primary">
                {formatVnd(perPerson * count)}
              </span>
            </p>
          </>
        ) : null}
      </div>

      {stale ? (
        <p role="alert" className="text-sm text-destructive">
          Nhóm vừa được sửa ở máy khác. Hãy đóng và mở lại để xem bản mới rồi sửa tiếp.
        </p>
      ) : null}

      <Button type="submit" className="mt-1 w-full" disabled={pending}>
        {pending ? "Đang lưu..." : sheet ? "Lưu" : "Tạo nhóm và lấy link"}
      </Button>
    </form>
  );
}

function FieldError({ id, message }: { id: string; message: string | null }) {
  return message ? (
    <p id={id} className="text-xs text-destructive">
      {message}
    </p>
  ) : null;
}

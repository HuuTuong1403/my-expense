"use client";

import { useId, useRef, useState, useSyncExternalStore } from "react";
import { Copy, Eye, Pencil, Repeat, Share, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { releaseMemberAction, rotateGroupLinkAction, setGroupModeAction } from "@/actions/groups";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { focusDialog } from "@/components/groups/focus-dialog";
import { MemberAvatar } from "@/components/groups/member-avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAction } from "@/components/use-action";
import { toVnDateKey } from "@/lib/date-range";
import { formatTime } from "@/lib/format";
import type { GroupMemberClient, GroupMode, GroupSheet } from "@/types";

const MODES: { value: GroupMode; label: string; detail: string; icon: LucideIcon }[] = [
  { value: "read", label: "Người đọc", detail: "Ai có link cũng xem được, không sửa được", icon: Eye },
  { value: "edit", label: "Người chỉnh sửa", detail: "Chọn tên rồi cùng nhập vào bảng", icon: Pencil },
];

interface GroupShareDialogProps {
  sheet: GroupSheet;
  /** Ids of the people who have the sheet open. */
  viewing: string[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function GroupShareDialog({ sheet, viewing, open, onOpenChange }: GroupShareDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby={undefined} onOpenAutoFocus={focusDialog}>
        <DialogHeader>
          <DialogTitle>Chia sẻ nhóm</DialogTitle>
        </DialogHeader>
        <SharePanel key={sheet.id} sheet={sheet} viewing={viewing} />
      </DialogContent>
    </Dialog>
  );
}

const noSubscription = () => () => {};

function SharePanel({ sheet, viewing }: Pick<GroupShareDialogProps, "sheet" | "viewing">) {
  const fieldId = useId();
  const linkRef = useRef<HTMLInputElement>(null);
  const { pending, run } = useAction();
  // The choice shown while it is being saved; dropping it goes back to the sheet's.
  const [savingMode, setSavingMode] = useState<GroupMode | null>(null);
  const [rotating, setRotating] = useState(false);
  // The person stays while the dialog is closing.
  const [releasing, setReleasing] = useState<{ open: boolean; member: GroupMemberClient | null }>({
    open: false,
    member: null,
  });
  const origin = useSyncExternalStore(
    noSubscription,
    () => window.location.origin,
    () => "",
  );
  const canShare = useSyncExternalStore(
    noSubscription,
    () => typeof navigator.share === "function",
    () => false,
  );

  const link = sheet.linkPath ? `${origin}${sheet.linkPath}` : "";
  const mode = savingMode ?? sheet.mode;
  const joined = sheet.members.filter((member) => member.claimed).length;

  async function changeMode(next: GroupMode) {
    setSavingMode(next);
    await run(
      () => setGroupModeAction({ id: sheet.id, mode: next }),
      "Đã đổi chế độ của link",
    );
    setSavingMode(null);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      // No clipboard, for example on a page without HTTPS.
      linkRef.current?.select();
      if (!document.execCommand("copy")) {
        toast.error("Không sao chép được, hãy chọn link rồi chép tay");
        return;
      }
    }
    toast.success("Đã sao chép link");
  }

  async function share() {
    try {
      await navigator.share({ title: sheet.name, url: link });
    } catch (error) {
      // Closing the share sheet is not a failure.
      if (error instanceof Error && error.name === "AbortError") return;
      toast.error("Không chia sẻ được, hãy sao chép link");
    }
  }

  return (
    <div className="grid grid-cols-1 gap-4">
      <Card className="gap-3 p-4">
        <div className="flex items-center gap-2">
          <Label htmlFor={`${fieldId}-link`} className="sr-only">
            Link nhóm
          </Label>
          <Input
            ref={linkRef}
            id={`${fieldId}-link`}
            readOnly
            value={link}
            className="flex-1 truncate bg-muted"
            onFocus={(event) => event.target.select()}
          />
          <Button
            variant="soft"
            size="icon"
            aria-label="Sao chép"
            title="Sao chép"
            disabled={!link}
            onClick={copy}
          >
            <Copy />
          </Button>
          {canShare ? (
            <Button
              variant="soft"
              size="icon"
              aria-label="Chia sẻ"
              title="Chia sẻ"
              disabled={!link}
              onClick={share}
            >
              <Share />
            </Button>
          ) : null}
        </div>
        <div className="grid grid-cols-1 gap-1.5">
          <Label htmlFor={`${fieldId}-mode`} className="text-muted-foreground">
            Người có link là
          </Label>
          <Select
            value={mode}
            disabled={pending}
            onValueChange={(value) => void changeMode(value as GroupMode)}
          >
            <SelectTrigger
              id={`${fieldId}-mode`}
              className="w-full"
              aria-describedby={`${fieldId}-mode-hint`}
            >
              <SelectValue>{MODES.find((entry) => entry.value === mode)?.label}</SelectValue>
            </SelectTrigger>
            <SelectContent position="popper" className="w-(--radix-select-trigger-width)">
              {MODES.map(({ value, label, detail, icon: Icon }) => (
                <SelectItem
                  key={value}
                  value={value}
                  textValue={label}
                  className="py-2 data-[state=checked]:bg-primary-soft *:[span]:last:min-w-0 *:[span]:last:gap-3"
                >
                  <Icon className="size-5 text-primary" />
                  <span className="min-w-0 whitespace-normal">
                    <span className="block font-semibold">{label}</span>
                    <span className="block text-xs text-muted-foreground">{detail}</span>
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <p
          id={`${fieldId}-mode-hint`}
          className="text-[0.8125rem] leading-[1.125rem] text-muted-foreground"
        >
          Đổi chế độ thì mọi máy đang mở link đổi theo ngay, không cần gửi lại link.
        </p>
        <Button
          variant="link"
          className="h-auto min-h-11 justify-start px-0 text-left text-[0.8125rem] whitespace-normal md:h-auto"
          disabled={pending}
          onClick={() => setRotating(true)}
        >
          <Repeat />
          Đổi link mới (link cũ hết dùng được)
        </Button>
      </Card>

      <section className="grid grid-cols-1 gap-2" aria-labelledby={`${fieldId}-joined`}>
        <h3 id={`${fieldId}-joined`} className="text-[1.0625rem] leading-6 font-semibold">
          Đã vào {joined}/{sheet.members.length} người
        </h3>
        <Card className="gap-0 py-1">
          <ul>
            {sheet.members.map((member, index) => (
              <li key={member.id} className="flex min-h-14 items-center gap-3 px-4 py-2">
                <MemberAvatar name={member.name} index={index} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[0.9375rem] leading-[1.375rem] font-semibold">
                    {member.name}
                  </span>
                  <span className="block text-[0.8125rem] leading-[1.125rem] text-muted-foreground">
                    {index === 0
                      ? "Bạn · người tạo"
                      : viewing.includes(member.id)
                        ? "Đang xem"
                        : joinedText(member, sheet.today)}
                  </span>
                </span>
                {index > 0 && member.claimed ? (
                  <Button
                    variant="ghost"
                    className="-mr-2 h-11 min-w-11 px-2 text-expense hover:text-expense"
                    aria-label={`Gỡ ${member.name}`}
                    disabled={pending}
                    onClick={() => setReleasing({ open: true, member })}
                  >
                    Gỡ
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        </Card>
        <p className="text-[0.8125rem] leading-[1.125rem] text-muted-foreground">
          Gỡ khi ai đó đổi máy hoặc chọn nhầm tên. Số liệu của người đó vẫn giữ nguyên.
        </p>
      </section>

      <ConfirmDialog
        open={rotating}
        onOpenChange={setRotating}
        title="Đổi link mới?"
        description="Link cũ hết dùng được ngay. Tên đã chọn vẫn giữ nguyên, nên mọi người mở link mới là vào thẳng."
        confirmLabel="Đổi link"
        onConfirm={() =>
          void run(() => rotateGroupLinkAction({ id: sheet.id }), "Đã đổi link mới")
        }
      />
      <ConfirmDialog
        open={releasing.open}
        onOpenChange={(open) => setReleasing((current) => ({ ...current, open }))}
        title={`Gỡ ${releasing.member?.name ?? ""}?`}
        description="Số liệu vẫn giữ nguyên và tên này trở lại trống. Người bị gỡ còn link thì vẫn chọn lại tên được; muốn chặn hẳn thì đổi link mới."
        confirmLabel="Gỡ"
        destructive
        onConfirm={() => {
          const member = releasing.member;
          if (!member) return;
          void run(
            () => releaseMemberAction({ id: sheet.id, memberId: member.id }),
            `Đã gỡ ${member.name}`,
          );
        }}
      />
    </div>
  );
}

function joinedText({ claimed, joinedAt }: GroupMemberClient, today: string): string {
  if (!claimed) return "Chưa vào";
  if (!joinedAt) return "Đã vào";
  const day = toVnDateKey(joinedAt);
  return day === today
    ? `Vào lúc ${formatTime(joinedAt)}`
    : `Vào ngày ${day.slice(8)}/${day.slice(5, 7)}`;
}

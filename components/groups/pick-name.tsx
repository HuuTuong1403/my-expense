"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { claimMemberAction } from "@/actions/group-sheet";
import { deviceReady } from "@/components/groups/live-connection";
import { MemberAvatar } from "@/components/groups/member-avatar";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { GroupView } from "@/types";

interface PickNameProps {
  token: string;
  view: Extract<GroupView, { state: "pick" }>;
  signedIn: boolean;
  refetch: () => Promise<void>;
}

/** "Who are you in the group?", before the first change on a device. */
export function PickName({ token, view, signedIn, refetch }: PickNameProps) {
  const [picked, setPicked] = useState("");
  const [pending, setPending] = useState(false);
  const someTaken = view.members.some((member) => member.claimed);
  // Someone else may take the picked name while this page is open.
  const chosen = view.members.find((member) => member.id === picked && !member.claimed);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!chosen || pending) return;
    setPending(true);
    try {
      // If the answer below gets lost, the next try has to come from the same device.
      await deviceReady({ token });
      const result = await claimMemberAction({ token, memberId: chosen.id });
      if (!result.success) toast.error(result.error);
      // Shows the sheet, or who took the name.
      await refetch();
    } catch {
      toast.error("Không kết nối được, hãy thử lại");
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4" onSubmit={onSubmit}>
      <div className="grid grid-cols-1 gap-1">
        <h1 className="text-[1.375rem] leading-7 font-semibold break-words">{view.name}</h1>
        <p id="pick-name" className="text-[0.9375rem] leading-[1.375rem] text-muted-foreground">
          Bạn là ai trong nhóm? Tên này sẽ hiện ở ô bạn đang nhập.
        </p>
      </div>

      <div role="radiogroup" aria-labelledby="pick-name" className="grid grid-cols-1 gap-2.5">
        {view.members.map(({ id, name, claimed }, index) => {
          const on = chosen?.id === id;
          return (
            <label
              key={id}
              className={cn(
                "relative flex min-h-16 items-center gap-3 rounded-xl border bg-card px-4 py-2 has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                claimed ? "bg-muted text-muted-foreground" : "cursor-pointer",
                on && "border-primary bg-primary-soft",
              )}
            >
              <input
                type="radio"
                name="member"
                value={id}
                className="sr-only"
                checked={on}
                disabled={claimed || pending}
                onChange={() => setPicked(id)}
              />
              {/* The tint of the avatar is made for a card, not for a coloured row. */}
              <span className="shrink-0 rounded-full bg-card">
                <MemberAvatar name={name} index={index} />
              </span>
              <span className="min-w-0 flex-1 text-[0.9375rem] leading-[1.375rem] font-semibold break-words">
                {name}
              </span>
              {claimed ? (
                <span className="shrink-0 text-[0.8125rem] font-medium">Đã có người chọn</span>
              ) : null}
              {on ? <Check aria-hidden className="size-5 shrink-0 text-primary" /> : null}
            </label>
          );
        })}
      </div>

      {someTaken ? (
        <p className="text-[0.8125rem] leading-[1.125rem] font-medium text-muted-foreground">
          Tên của bạn đã có người chọn? Hãy{" "}
          {signedIn ? "" : "đăng nhập tài khoản đã dùng, hoặc "}nhờ người tạo nhóm gỡ thiết bị cũ.
        </p>
      ) : null}
      <p className="text-[0.8125rem] leading-[1.125rem] font-medium text-muted-foreground">
        {signedIn
          ? "Tên gắn với tài khoản của bạn, đổi máy vẫn vào được."
          : "Không cần tài khoản, lần sau mở link trên máy này sẽ vào thẳng. Đăng nhập thì tên gắn với tài khoản, đổi máy vẫn vào được."}
      </p>

      <div className="sticky bottom-0 mt-auto bg-background pt-2 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:mt-0">
        <Button type="submit" className="w-full" disabled={!chosen || pending}>
          <span className="truncate">
            {chosen ? `Vào nhóm với tên ${chosen.name}` : "Chọn tên để vào nhóm"}
          </span>
        </Button>
      </div>
    </form>
  );
}

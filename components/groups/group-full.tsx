"use client";

import { useState } from "react";
import Link from "next/link";
import { Link2Off, Users } from "lucide-react";
import { loginHref } from "@/components/groups/group-link-header";
import { Button } from "@/components/ui/button";
import type { GroupView } from "@/types";

interface GroupFullProps {
  token: string;
  view: Extract<GroupView, { state: "full" }>;
  signedIn: boolean;
  refetch: () => Promise<void>;
}

export function GroupFull({ token, view, signedIn, refetch }: GroupFullProps) {
  const [pending, setPending] = useState(false);

  async function retry() {
    setPending(true);
    await refetch();
    setPending(false);
  }

  return (
    <LinkMessage
      icon={<Users aria-hidden className="size-7" />}
      title="Đã đủ người"
      text={`Nhóm ${view.name} đã đủ ${view.memberCount} người. Nếu bạn là thành viên, hãy ${
        signedIn ? "" : "đăng nhập tài khoản đã dùng, hoặc "
      }nhờ người tạo nhóm gỡ thiết bị cũ.`}
    >
      <Button variant="secondary" disabled={pending} onClick={() => void retry()}>
        Thử lại
      </Button>
      {signedIn ? null : (
        <Button asChild>
          <Link href={loginHref(token)} prefetch={false}>
            Đăng nhập
          </Link>
        </Button>
      )}
    </LinkMessage>
  );
}

export function GroupGone() {
  return (
    <LinkMessage
      icon={<Link2Off aria-hidden className="size-7" />}
      title="Link này không còn dùng được"
      text="Người tạo đã đổi link hoặc xóa nhóm. Hãy hỏi người tạo để lấy link mới."
    />
  );
}

interface LinkMessageProps {
  icon: React.ReactNode;
  title: string;
  text: string;
  children?: React.ReactNode;
}

function LinkMessage({ icon, title, text, children }: LinkMessageProps) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 px-2 pb-20 text-center">
      <span className="flex size-18 items-center justify-center rounded-full bg-warning-soft text-warning">
        {icon}
      </span>
      <h1 className="text-[1.375rem] leading-7 font-semibold">{title}</h1>
      <p className="max-w-[18.75rem] text-[0.9375rem] leading-[1.375rem] break-words text-muted-foreground">
        {text}
      </p>
      {children ? <div className="flex flex-wrap justify-center gap-2">{children}</div> : null}
    </div>
  );
}

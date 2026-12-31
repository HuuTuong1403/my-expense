"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, Ellipsis, Pencil, Share, Trash2, Users } from "lucide-react";
import { DeleteGroupDialog } from "@/components/groups/delete-group-dialog";
import { GroupFormDialog } from "@/components/groups/group-form-dialog";
import { GroupShareDialog } from "@/components/groups/group-share-dialog";
import { GroupSheetView } from "@/components/groups/group-sheet-view";
import { GroupSummary } from "@/components/groups/group-summary";
import { GroupViewers } from "@/components/groups/group-viewers";
import { useLiveGroupSheet } from "@/components/groups/use-group-realtime";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { withCallbackUrl } from "@/lib/callback-url";
import type { GroupRef } from "@/lib/group-access";
import type { OtherPerson } from "@/lib/group-live";
import type { CellAt } from "@/lib/sheet-navigation";
import type { GroupSheet } from "@/types";

/** The owner's page of one group. Mount it with the id as key. */
export function GroupPage({ id }: { id: string }) {
  const groupRef = useMemo<GroupRef>(() => ({ groupId: id }), [id]);
  // Already on the way to the list: the group is gone, which is no news here.
  const [deleted, setDeleted] = useState(false);
  const { view, isError, refetch, others, setActiveCell } = useLiveGroupSheet(groupRef, {
    enabled: !deleted,
  });

  if (deleted || (!view && !isError)) {
    return (
      <div className="grid grid-cols-1 gap-3 md:gap-4.5">
        <GroupHeader title="Chi tiêu nhóm" />
        <Skeleton className="h-12 w-full lg:hidden" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }
  if (!view) {
    return (
      <div className="space-y-3">
        <GroupHeader title="Chi tiêu nhóm" />
        <p className="text-sm text-muted-foreground">Không tải được bảng chi.</p>
        <Button variant="outline" onClick={() => void refetch()}>
          Thử lại
        </Button>
      </div>
    );
  }
  if (view.state === "signedOut") return <GroupSignedOut id={id} />;
  if (view.state !== "sheet") return <GroupMissing />;

  return (
    <OwnerSheet
      sheet={view.sheet}
      groupRef={groupRef}
      others={others}
      onActiveCell={setActiveCell}
      onDeleted={() => setDeleted(true)}
    />
  );
}

export function GroupMissing() {
  return (
    <GroupMessage
      title="Không tìm thấy nhóm này"
      text="Nhóm đã bị xóa, hoặc không phải nhóm do bạn tạo."
    >
      <Link href="/groups">Về danh sách nhóm</Link>
    </GroupMessage>
  );
}

/** Unsaved text stays with the page's data and is there again after signing in. */
function GroupSignedOut({ id }: { id: string }) {
  return (
    <GroupMessage
      title="Phiên đăng nhập đã hết hạn"
      text="Đăng nhập lại để xem và sửa tiếp nhóm này."
    >
      <Link href={withCallbackUrl("/login", `/groups/${id}`)} prefetch={false}>
        Đăng nhập
      </Link>
    </GroupMessage>
  );
}

interface GroupMessageProps {
  title: string;
  text: string;
  /** The link of the button. */
  children: React.ReactNode;
}

function GroupMessage({ title, text, children }: GroupMessageProps) {
  return (
    <div className="grid grid-cols-1 gap-4">
      <GroupHeader title="Chi tiêu nhóm" />
      <Card>
        <CardContent className="flex flex-col items-center gap-2 py-8 text-center">
          <Users className="size-8 text-muted-foreground" />
          <p className="font-medium">{title}</p>
          <p className="text-sm text-muted-foreground">{text}</p>
          <Button className="mt-2" asChild>
            {children}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

interface OwnerSheetProps {
  sheet: GroupSheet;
  groupRef: GroupRef;
  others: OtherPerson[];
  onActiveCell: (at: CellAt | null) => void;
  onDeleted: () => void;
}

function OwnerSheet({ sheet, groupRef, others, onActiveCell, onDeleted }: OwnerSheetProps) {
  const router = useRouter();
  const [dialog, setDialog] = useState<"edit" | "share" | "delete" | null>(null);
  useShareLink(() => setDialog("share"));

  const viewing = others.map((person) => person.memberId);
  // Oneself only in company: alone it says nothing.
  if (sheet.memberId && viewing.length) viewing.push(sheet.memberId);

  const show = (name: typeof dialog) => (open: boolean) => setDialog(open ? name : null);

  return (
    <div className="grid grid-cols-1 gap-3 md:gap-4.5">
      <GroupHeader title={sheet.name} subtitle={<GroupSummary sheet={sheet} />}>
        <GroupViewers members={sheet.members} viewing={viewing} ownId={sheet.memberId} counted />
        <Button
          variant="secondary"
          className="hidden md:inline-flex"
          onClick={() => setDialog("edit")}
        >
          Sửa nhóm
        </Button>
        <Button className="hidden md:inline-flex" onClick={() => setDialog("share")}>
          Chia sẻ
        </Button>
        <Button
          variant="outline"
          size="icon"
          className="text-primary md:hidden"
          aria-label="Chia sẻ"
          onClick={() => setDialog("share")}
        >
          <Share />
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="icon" aria-label="Thao tác khác">
              <Ellipsis />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            <DropdownMenuItem onSelect={() => setDialog("edit")}>
              <Pencil />
              Sửa nhóm
            </DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onSelect={() => setDialog("delete")}>
              <Trash2 />
              Xóa nhóm
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </GroupHeader>

      <GroupSheetView sheet={sheet} groupRef={groupRef} others={others} onActiveCell={onActiveCell} />

      <GroupFormDialog
        sheet={sheet}
        open={dialog === "edit"}
        onOpenChange={show("edit")}
        onSaved={() => {}}
      />
      <GroupShareDialog
        sheet={sheet}
        viewing={viewing}
        open={dialog === "share"}
        onOpenChange={show("share")}
      />
      <DeleteGroupDialog
        group={sheet}
        open={dialog === "delete"}
        onOpenChange={show("delete")}
        onDeleted={() => {
          onDeleted();
          router.replace("/groups");
        }}
      />
    </div>
  );
}

/** Opens the share dialog for `?share=1` once, then drops the parameter. */
function useShareLink(open: () => void) {
  const asked = useSearchParams().get("share") === "1";
  const [handled, setHandled] = useState(false);
  if (asked && !handled) {
    setHandled(true);
    open();
  }

  useEffect(() => {
    if (!handled) return;
    const url = new URL(window.location.href);
    if (url.searchParams.has("share")) {
      url.searchParams.delete("share");
      window.history.replaceState(null, "", url);
    }
  }, [handled]);
}

interface GroupHeaderProps {
  title: string;
  /** Only on wide screens. */
  subtitle?: React.ReactNode;
  children?: React.ReactNode;
}

function GroupHeader({ title, subtitle, children }: GroupHeaderProps) {
  return (
    <header className="flex min-h-11 items-center gap-2 md:gap-2.5">
      <Button variant="ghost" size="icon" className="-ml-2 md:ml-0 md:border-border md:bg-card" asChild>
        <Link href="/groups" aria-label="Quay lại">
          <ChevronLeft />
        </Link>
      </Button>
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-[1.0625rem] leading-6 font-semibold md:text-[1.375rem] md:leading-7">
          {title}
        </h1>
        {subtitle ? (
          <p className="hidden truncate text-[0.8125rem] leading-[1.125rem] font-medium text-muted-foreground md:block">
            {subtitle}
          </p>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center gap-2">{children}</div>
    </header>
  );
}

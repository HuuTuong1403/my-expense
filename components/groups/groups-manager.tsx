"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, Plus, Users } from "lucide-react";
import { GroupFormDialog } from "@/components/groups/group-form-dialog";
import { MemberAvatar } from "@/components/groups/member-avatar";
import { useGroups } from "@/components/groups/use-groups";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatVnd } from "@/lib/format";
import type { GroupSummary } from "@/types";

/** Avatars on a card before the rest becomes "+N". */
const SHOWN_PEOPLE = 5;

export function GroupsManager() {
  const router = useRouter();
  const query = useGroups();
  const [creating, setCreating] = useState(false);
  const groups = query.data;

  if (query.isError && !groups) {
    return (
      <div className="space-y-3">
        <PageHeader title="Chi tiêu nhóm" back />
        <p className="text-sm text-muted-foreground">Không tải được danh sách nhóm.</p>
        <Button variant="outline" onClick={() => query.refetch()}>
          Thử lại
        </Button>
      </div>
    );
  }
  if (!groups) {
    return (
      <div className="space-y-4">
        <PageHeader title="Chi tiêu nhóm" back />
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-28 w-full" />
      </div>
    );
  }

  const add = () => setCreating(true);

  return (
    // At least a screen high on phones, so that the create button sits at the bottom.
    <div className="flex flex-col gap-4 max-md:min-h-[calc(100dvh-3rem-env(safe-area-inset-bottom))] md:gap-5">
      <PageHeader title="Chi tiêu nhóm" back>
        <Button
          variant="outline"
          size="icon"
          className="text-primary md:hidden"
          aria-label="Thêm nhóm"
          onClick={add}
        >
          <Plus />
        </Button>
        <Button variant="outline" className="hidden md:inline-flex" onClick={add}>
          Tạo nhóm
        </Button>
      </PageHeader>

      <p className="text-[0.9375rem] leading-[1.375rem] text-muted-foreground">
        Cùng ghi một bảng chi tiêu, app tự chia tiền và tính ai phải trả ai.
      </p>

      {groups.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-8 text-center">
            <Users className="size-8 text-muted-foreground" />
            <p className="font-medium">Chưa có nhóm nào</p>
            <p className="text-sm text-muted-foreground">
              Tạo nhóm, gửi link cho mọi người rồi cùng nhập các khoản chi.
            </p>
          </CardContent>
        </Card>
      ) : (
        <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {groups.map((group) => (
            <li key={group.id} className="min-w-0">
              <GroupCard group={group} />
            </li>
          ))}
        </ul>
      )}

      <Button className="mt-auto w-full md:hidden" onClick={add}>
        Tạo nhóm
      </Button>

      <GroupFormDialog
        open={creating}
        onOpenChange={setCreating}
        onSaved={(id) => router.push(`/groups/${id}?share=1`)}
      />
    </div>
  );
}

function GroupCard({ group }: { group: GroupSummary }) {
  const count = group.memberNames.length;
  const hidden = count - SHOWN_PEOPLE;
  return (
    <Link
      href={`/groups/${group.id}`}
      className="flex h-full flex-col gap-3 rounded-xl border bg-card p-4 outline-none hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <span className="flex items-center gap-2">
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[0.9375rem] leading-[1.375rem] font-semibold">
            {group.name}
          </span>
          <span className="block text-[0.8125rem] leading-[1.125rem] font-medium text-muted-foreground">
            {count} người · {group.rowCount} khoản chi
          </span>
        </span>
        <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
      </span>
      <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <span className="flex items-center gap-1">
          {group.memberNames.slice(0, SHOWN_PEOPLE).map((name, index) => (
            <MemberAvatar key={index} name={name} index={index} size={28} />
          ))}
          {hidden > 0 ? (
            <span className="pl-1 text-[0.8125rem] font-medium text-muted-foreground">
              +{hidden}
            </span>
          ) : null}
        </span>
        <span className="ml-auto text-[0.9375rem] leading-[1.375rem] font-semibold">
          {formatVnd(group.total)}
        </span>
      </span>
    </Link>
  );
}

"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Eye } from "lucide-react";
import { GroupFull, GroupGone } from "@/components/groups/group-full";
import { GroupLinkHeader, ReaderTag } from "@/components/groups/group-link-header";
import { GroupSheetView } from "@/components/groups/group-sheet-view";
import { GroupSummary } from "@/components/groups/group-summary";
import { GroupViewers, type GroupCompany } from "@/components/groups/group-viewers";
import { PickName } from "@/components/groups/pick-name";
import { useLiveGroupSheet } from "@/components/groups/use-group-realtime";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { GroupRef } from "@/lib/group-access";
import type { OtherPerson } from "@/lib/group-live";
import { linkScreen, type LinkScreen } from "@/lib/group-view";
import type { CellAt } from "@/lib/sheet-navigation";
import type { GroupSheet, GroupView } from "@/types";

interface GroupLinkPageProps {
  token: string;
  signedIn: boolean;
}

/** The page behind a group's link, for people with and without an account. */
export function GroupLinkPage({ token, signedIn }: GroupLinkPageProps) {
  const router = useRouter();
  const groupRef = useMemo<GroupRef>(() => ({ token }), [token]);
  const { view, isError, refetch, others, company, setActiveCell } = useLiveGroupSheet(groupRef);
  const screen = view && linkScreen(view);
  const madeReader = useMadeReader(screen);

  // The server redirects the owner; this is for one who signed in meanwhile elsewhere.
  const ownGroupId = view?.state === "sheet" && screen === "owner" ? view.sheet.id : null;
  useEffect(() => {
    if (ownGroupId) router.replace(`/groups/${ownGroupId}`);
  }, [ownGroupId, router]);

  return (
    <div className="flex min-h-dvh flex-col">
      <GroupLinkHeader token={token} signedIn={signedIn} reader={screen === "reader"} />
      <main className="mx-auto flex w-full max-w-[76rem] flex-1 flex-col px-4 pt-2 pb-[env(safe-area-inset-bottom)] md:px-8 md:pt-6">
        {view && !ownGroupId ? (
          <Screen
            token={token}
            signedIn={signedIn}
            view={view}
            groupRef={groupRef}
            madeReader={madeReader}
            others={others}
            company={company}
            onActiveCell={setActiveCell}
            refetch={refetch}
          />
        ) : isError && !ownGroupId ? (
          <div className="space-y-3">
            <h1 className="text-[1.375rem] leading-7 font-semibold">Chi tiêu nhóm</h1>
            <p className="text-sm text-muted-foreground">Không tải được nhóm.</p>
            <Button variant="outline" onClick={() => void refetch()}>
              Thử lại
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:gap-4.5">
            <Skeleton className="h-11 w-56" />
            <Skeleton className="h-96 w-full" />
          </div>
        )}
      </main>
    </div>
  );
}

/** True after the link was changed to read-only with this page open, until it changes back. */
function useMadeReader(screen: LinkScreen | undefined): boolean {
  const [before, setBefore] = useState(screen);
  const [madeReader, setMadeReader] = useState(false);
  if (screen !== before) {
    setBefore(screen);
    setMadeReader(screen === "reader" && before !== undefined);
  }
  return madeReader;
}

interface LiveProps {
  groupRef: GroupRef;
  madeReader: boolean;
  others: OtherPerson[];
  company: GroupCompany | null;
  onActiveCell: (at: CellAt | null) => void;
}

interface ScreenProps extends GroupLinkPageProps, LiveProps {
  view: GroupView;
  refetch: () => Promise<void>;
}

function Screen({ token, signedIn, view, refetch, ...live }: ScreenProps) {
  switch (view.state) {
    case "pick":
      return <PickName token={token} view={view} signedIn={signedIn} refetch={refetch} />;
    case "full":
      return <GroupFull token={token} view={view} signedIn={signedIn} refetch={refetch} />;
    case "gone":
    // Never the answer to a link, which needs no login.
    case "signedOut":
      return <GroupGone />;
    case "sheet":
      return <GuestSheet sheet={view.sheet} {...live} />;
  }
}

interface GuestSheetProps extends LiveProps {
  sheet: GroupSheet;
}

function GuestSheet({
  sheet,
  groupRef,
  madeReader,
  others,
  company,
  onActiveCell,
}: GuestSheetProps) {
  const reader = sheet.role === "reader";
  const ownName = sheet.members.find((member) => member.id === sheet.memberId)?.name;

  return (
    <div className="grid grid-cols-1 gap-3 pb-8 md:gap-4.5">
      <div>
        <div className="flex items-start gap-2">
          <h1 className="min-w-0 flex-1 text-[1.0625rem] leading-6 font-semibold break-words md:text-[1.375rem] md:leading-7">
            {sheet.name}
          </h1>
          <GroupViewers sheet={sheet} company={company} />
          {reader ? <ReaderTag className="sm:hidden" /> : null}
        </div>
        <p className="text-[0.8125rem] leading-[1.125rem] font-medium break-words text-muted-foreground">
          {reader ? (
            <>
              <GroupSummary sheet={sheet} /> · Tự cập nhật khi có thay đổi
            </>
          ) : (
            <>
              <span className="hidden md:inline">
                <GroupSummary sheet={sheet} /> ·{" "}
              </span>
              Bạn đang nhập với tên {ownName}
            </>
          )}
        </p>
        {/* Always there, also when empty: a status is only read out when its text changes. */}
        <div role="status">
          {madeReader ? (
            <p className="mt-3 flex items-start gap-2.5 rounded-lg bg-primary-soft px-3.5 py-2.5 text-[0.8125rem] leading-[1.125rem] font-medium text-primary-soft-foreground md:mt-4.5">
              <Eye aria-hidden className="size-4.5 shrink-0" />
              Người tạo vừa chuyển link sang Người đọc. Bạn vẫn xem được, chưa sửa được.
            </p>
          ) : null}
        </div>
      </div>
      <GroupSheetView sheet={sheet} groupRef={groupRef} others={others} onActiveCell={onActiveCell} />
    </div>
  );
}

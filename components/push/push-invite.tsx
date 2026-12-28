"use client";

import Link from "next/link";
import { Bell } from "lucide-react";
import {
  PUSH_DESCRIPTION,
  PUSH_ENABLING,
  PUSH_NEEDS_INSTALL,
  usePush,
} from "@/components/push/use-push";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

/** Suggests turning on reminders while this device does not have them. */
export function PushInvite() {
  const { state, pending, enabling, enable } = usePush();

  if (state !== "off" && state !== "needs-install") {
    return null;
  }
  return (
    <Card>
      <CardContent className="space-y-3">
        <div className="flex items-start gap-3">
          <Bell className="size-[1.375rem] shrink-0 text-primary" />
          <p className="min-w-0 flex-1 text-sm text-muted-foreground">
            {state === "off" ? PUSH_DESCRIPTION : PUSH_NEEDS_INSTALL}
          </p>
        </div>
        {state === "off" ? (
          <Button
            variant="soft"
            className="w-full sm:w-auto"
            disabled={pending}
            onClick={() => void enable()}
          >
            {enabling ? PUSH_ENABLING : "Bật thông báo"}
          </Button>
        ) : (
          <Button variant="soft" className="w-full sm:w-auto" asChild>
            <Link href="/more">Xem cách cài</Link>
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

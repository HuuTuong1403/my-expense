"use client";

import Link from "next/link";
import {
  PUSH_DENIED,
  PUSH_DESCRIPTION,
  PUSH_ENABLING,
  PUSH_NEEDS_INSTALL,
  usePush,
} from "@/components/push/use-push";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";

const TITLE = "Thông báo nhắc trả";
const MESSAGE = {
  off: PUSH_DESCRIPTION,
  on: PUSH_DESCRIPTION,
  denied: PUSH_DENIED,
  "needs-install": PUSH_NEEDS_INSTALL,
  unsupported: "Trình duyệt này không hỗ trợ thông báo.",
};

/** Settings card that turns reminders on or off for this device. */
export function PushCard() {
  const { state, pending, enabling, enable, disable } = usePush();

  if (state === "loading" || state === "hidden") {
    return null;
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>{TITLE}</CardTitle>
      </CardHeader>
      <CardContent className="flex items-center justify-between gap-4">
        <div className="text-sm text-muted-foreground">
          <p>{MESSAGE[state]}</p>
          {enabling ? (
            <p role="status" className="mt-1 font-medium text-primary">
              {PUSH_ENABLING}
            </p>
          ) : null}
          {state === "needs-install" ? (
            <Link
              className="inline-block py-1.5 font-medium text-primary hover:underline"
              href="/more"
            >
              Xem cách cài
            </Link>
          ) : null}
        </div>
        {state === "on" || state === "off" ? (
          <Switch
            aria-label={TITLE}
            checked={state === "on"}
            disabled={pending}
            onCheckedChange={(checked) => void (checked ? enable() : disable())}
          />
        ) : null}
      </CardContent>
    </Card>
  );
}

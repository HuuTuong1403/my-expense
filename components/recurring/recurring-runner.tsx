"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { runRecurringAction } from "@/actions/recurring";
import { DEBTS_QUERY_KEY } from "@/components/debts/use-debts";
import { INSTALLMENTS_QUERY_KEY } from "@/components/installments/use-installments";
import { RECURRING_QUERY_KEY } from "@/components/recurring/use-recurring-action";
import { toVnDateKey } from "@/lib/date-range";

/** Records due recurring transactions when the app opens or a new day starts. */
export function RecurringRunner() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const lastRunDay = useRef<string | null>(null);
  const running = useRef(false);

  useEffect(() => {
    async function runOncePerDay() {
      const today = toVnDateKey(new Date());
      if (running.current || lastRunDay.current === today) {
        return;
      }
      running.current = true;
      try {
        const { data } = await runRecurringAction();
        lastRunDay.current = today;
        if (!data || (data.created === 0 && data.paused === 0)) {
          // A new day can still bring periods to confirm.
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: RECURRING_QUERY_KEY }),
            queryClient.invalidateQueries({ queryKey: INSTALLMENTS_QUERY_KEY }),
            // Also supplies `today` to the debts feature, and marks what is due.
            queryClient.invalidateQueries({ queryKey: DEBTS_QUERY_KEY }),
          ]);
          return;
        }
        if (data.created > 0) {
          toast.success(`Đã ghi ${data.created} khoản định kỳ`, {
            action: { label: "Xem", onClick: () => router.push("/transactions") },
          });
        }
        if (data.paused > 0) {
          toast.warning(`${data.paused} khoản định kỳ đã tạm dừng, cần kiểm tra`, {
            action: { label: "Xem", onClick: () => router.push("/recurring") },
          });
        }
        router.refresh();
        await queryClient.invalidateQueries();
      } catch (error) {
        // Stays quiet: nothing is lost, the next visit tries again.
        console.error("[recurring]", error);
      } finally {
        running.current = false;
      }
    }

    function onVisibilityChange() {
      if (document.visibilityState === "visible") {
        void runOncePerDay();
      }
    }

    void runOncePerDay();
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, [queryClient, router]);

  return null;
}

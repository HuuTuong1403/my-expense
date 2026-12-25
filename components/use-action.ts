"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

type Result<T> = { success: true; data?: T } | { success: false; error: string };

/** Runs one write action, reports the outcome and refreshes everything it may touch. */
export function useAction() {
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);

  async function run<T>(
    action: () => Promise<Result<T>>,
    successMessage: string | ((data: T | undefined) => string),
  ): Promise<boolean> {
    setPending(true);
    try {
      const result = await action();
      if (result.success) {
        toast.success(
          typeof successMessage === "string" ? successMessage : successMessage(result.data),
        );
      } else {
        toast.error(result.error);
      }
      // A failure often means the data changed elsewhere, so refresh then too.
      await queryClient.invalidateQueries();
      return result.success;
    } catch (error) {
      console.error(error);
      toast.error("Không kết nối được, hãy thử lại");
      return false;
    } finally {
      setPending(false);
    }
  }

  return { pending, run };
}

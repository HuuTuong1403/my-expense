"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { deleteTransactionsAction, restoreTransactionsAction } from "@/actions/transactions";
import { undoToast } from "@/components/undo-toast";

/** Deletes transactions and offers "Hoàn tác" on the toast. */
export function useUndoableDelete() {
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);

  async function remove(ids: string[]): Promise<boolean> {
    setPending(true);
    try {
      const result = await deleteTransactionsAction({ ids });
      if (!result.success) {
        toast.error(result.error);
        return false;
      }
      const { deleted, batchId } = result.data;
      await queryClient.invalidateQueries();
      if (deleted === 0) {
        toast.info("Giao dịch đã được xóa trước đó");
        return true;
      }
      undoToast(`Đã xóa ${deleted} giao dịch`, async () => {
        const restored = await restoreTransactionsAction({ batchId });
        if (!restored.success) {
          throw new Error(restored.error);
        }
        await queryClient.invalidateQueries();
        return `Đã khôi phục ${restored.data.restored} giao dịch`;
      });
      return true;
    } catch (error) {
      console.error(error);
      toast.error("Không xóa được giao dịch");
      return false;
    } finally {
      setPending(false);
    }
  }

  return { pending, remove };
}

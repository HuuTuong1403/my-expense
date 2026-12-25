"use client";

import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { listTemplatesAction, recordTemplateAction } from "@/actions/templates";
import { deleteTransactionsAction } from "@/actions/transactions";
import { undoToast } from "@/components/undo-toast";
import { formatVnd } from "@/lib/format";
import type { QuickTemplateClient } from "@/types";

export const TEMPLATES_QUERY_KEY = ["templates"];

export function useTemplates() {
  return useQuery({
    queryKey: TEMPLATES_QUERY_KEY,
    queryFn: async () => (await listTemplatesAction()).data,
  });
}

/** Records a template with one tap; the toast can take it back. */
export function useRecordTemplate() {
  const queryClient = useQueryClient();
  const [recordingId, setRecordingId] = useState<string | null>(null);
  // State only locks the button after a render; a double tap can be faster.
  const busy = useRef(false);

  async function record(template: QuickTemplateClient): Promise<void> {
    if (busy.current) {
      return;
    }
    busy.current = true;
    setRecordingId(template.id);
    try {
      const result = await recordTemplateAction({ id: template.id });
      if (result.success) {
        const { transactionId } = result.data;
        undoToast(`Đã ghi ${template.name} ${formatVnd(template.amount)}`, async () => {
          const undone = await deleteTransactionsAction({ ids: [transactionId] });
          if (!undone.success) {
            throw new Error(undone.error);
          }
          await queryClient.invalidateQueries();
          return "Đã bỏ khoản vừa ghi";
        });
      } else {
        toast.error(result.error);
      }
      void queryClient.invalidateQueries();
    } catch (error) {
      console.error(error);
      toast.error("Không kết nối được. Hãy xem lại Giao dịch trước khi ghi lại");
    } finally {
      busy.current = false;
      setRecordingId(null);
    }
  }

  return { recordingId, record };
}

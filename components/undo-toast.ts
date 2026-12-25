import { toast } from "sonner";

export const UNDO_MS = 8000;

/** A success toast with "Hoàn tác". `onUndo` returns the message for when it worked. */
export function undoToast(message: string, onUndo: () => Promise<string>): void {
  let used = false;
  toast.success(message, {
    duration: UNDO_MS,
    action: {
      label: "Hoàn tác",
      onClick: async () => {
        // The toast fades out after a press and could be pressed again meanwhile.
        if (used) {
          return;
        }
        used = true;
        try {
          toast.success(await onUndo());
        } catch (error) {
          toast.error(error instanceof Error ? error.message : "Không hoàn tác được");
        }
      },
    },
  });
}

"use client";

import { deleteGroupAction } from "@/actions/groups";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { useAction } from "@/components/use-action";

interface DeleteGroupDialogProps {
  group: { id: string; name: string };
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted: () => void;
}

/** "Xóa nhóm", asked first. */
export function DeleteGroupDialog({ group, open, onOpenChange, onDeleted }: DeleteGroupDialogProps) {
  const { run } = useAction();

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Xóa nhóm ${group.name}?`}
      description="Bảng chi và mọi dòng của nhóm bị xóa, link không còn dùng được. Không hoàn tác được."
      confirmLabel="Xóa nhóm"
      destructive
      onConfirm={() =>
        void run(async () => {
          const result = await deleteGroupAction({ id: group.id });
          // Before everything is refreshed: the page of this group has nothing to show then.
          if (result.success) onDeleted();
          return result;
        }, "Đã xóa nhóm")
      }
    />
  );
}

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

/** "Xoá nhóm", asked first. */
export function DeleteGroupDialog({ group, open, onOpenChange, onDeleted }: DeleteGroupDialogProps) {
  const { run } = useAction();

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Xoá nhóm ${group.name}?`}
      description="Bảng chi và mọi dòng của nhóm bị xoá, link không còn dùng được. Không hoàn tác được."
      confirmLabel="Xoá nhóm"
      destructive
      onConfirm={async () => {
        if (await run(() => deleteGroupAction({ id: group.id }), "Đã xoá nhóm")) {
          onDeleted();
        }
      }}
    />
  );
}

"use client";

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { IconPicker } from "@/components/icon-picker";
import { CategoryTreeSelect } from "@/components/category-tree-select";
import {
  createCategoryAction,
  updateCategoryAction,
} from "@/actions/categories";
import type { CategoryClient, CategoryKind } from "@/types";

interface CategoryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  category?: CategoryClient | null;
  kind: CategoryKind;
  parentId?: string | null;
  parents: CategoryClient[];
}

export function CategoryDialog({
  open,
  onOpenChange,
  category,
  kind,
  parentId,
  parents,
}: CategoryDialogProps) {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [icon, setIcon] = useState("MdCategory");
  const [color, setColor] = useState("#64748b");
  const [selectedParent, setSelectedParent] = useState<string>("none");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    setName(category?.name ?? "");
    setIcon(category?.icon ?? "MdCategory");
    setColor(category?.color ?? "#64748b");
    setSelectedParent(category?.parentId ?? parentId ?? "none");
  }, [category, parentId, open]);

  async function onSubmit() {
    setPending(true);
    const payload = {
      id: category?.id,
      name,
      kind,
      icon,
      color,
      parentId: selectedParent === "none" ? null : selectedParent,
    };
    const result = category
      ? await updateCategoryAction(payload)
      : await createCategoryAction(payload);
    setPending(false);
    if (!result.success) {
      toast.error(result.error);
      return;
    }
    toast.success(category ? "Đã cập nhật danh mục" : "Đã thêm danh mục");
    await queryClient.invalidateQueries({ queryKey: ["categories"] });
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[90dvh] overflow-y-auto"
        onPointerDownOutside={(event) => {
          if (
            event.target instanceof Element &&
            event.target.closest("[data-slot=popover-content]")
          ) {
            event.preventDefault();
          }
        }}
        onInteractOutside={(event) => {
          if (
            event.target instanceof Element &&
            event.target.closest("[data-slot=popover-content]")
          ) {
            event.preventDefault();
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>
            {category ? "Sửa danh mục" : "Thêm danh mục"}
          </DialogTitle>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid gap-1.5">
            <Label>Tên</Label>
            <Input
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          <div className="grid gap-1.5">
            <Label>Danh mục cha</Label>
            <CategoryTreeSelect
              categories={parents.filter((item) => item.id !== category?.id)}
              value={selectedParent}
              onChange={setSelectedParent}
              parentsOnly
              extraOptions={[{ value: "none", label: "Không (cấp cha)" }]}
            />
          </div>
          <IconPicker
            icon={icon}
            color={color}
            onIconChange={setIcon}
            onColorChange={setColor}
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Hủy
          </Button>
          <Button onClick={onSubmit} disabled={pending}>
            Lưu
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

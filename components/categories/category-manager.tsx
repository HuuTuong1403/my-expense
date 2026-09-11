"use client";

import { useMemo, useState } from "react";
import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { GripVertical, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AppIcon } from "@/components/app-icon";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { CategoryDialog } from "@/components/categories/category-dialog";
import {
  deleteCategoryAction,
  listCategories,
  reorderCategoriesAction,
} from "@/actions/categories";
import type { CategoryClient, CategoryKind } from "@/types";

export function CategoryManager() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["categories"], queryFn: listCategories });
  const [kind, setKind] = useState<CategoryKind>("expense");
  const [editing, setEditing] = useState<CategoryClient | null | undefined>(undefined);
  const [parentId, setParentId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<CategoryClient | null>(null);

  const items = useMemo(
    () => (query.data ?? []).filter((item) => item.kind === kind),
    [query.data, kind]
  );
  const parents = items.filter((item) => !item.parentId).sort((a, b) => a.sortOrder - b.sortOrder);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  async function persist(nextParents: CategoryClient[]) {
    const payload = nextParents.flatMap((parent, index) => {
      const children = items
        .filter((item) => item.parentId === parent.id)
        .sort((a, b) => a.sortOrder - b.sortOrder);
      return [
        { id: parent.id, parentId: null, sortOrder: index },
        ...children.map((child, childIndex) => ({
          id: child.id,
          parentId: parent.id,
          sortOrder: childIndex,
        })),
      ];
    });
    const result = await reorderCategoriesAction({ items: payload });
    if (!result.success) {
      toast.error(result.error);
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["categories"] });
  }

  function onDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) {
      return;
    }
    const oldIndex = parents.findIndex((item) => item.id === active.id);
    const newIndex = parents.findIndex((item) => item.id === over.id);
    if (oldIndex < 0 || newIndex < 0) {
      return;
    }
    void persist(arrayMove(parents, oldIndex, newIndex));
  }

  return (
    <div className="space-y-4">
      <Tabs value={kind} onValueChange={(value) => setKind(value as CategoryKind)}>
        <TabsList>
          <TabsTrigger value="expense">Chi tiêu</TabsTrigger>
          <TabsTrigger value="income">Thu nhập</TabsTrigger>
        </TabsList>
        <TabsContent value={kind} className="space-y-3">
          <Button
            onClick={() => {
              setParentId(null);
              setEditing(null);
            }}
          >
            <Plus className="size-4" />
            Thêm danh mục
          </Button>
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={parents.map((item) => item.id)} strategy={verticalListSortingStrategy}>
              <div className="space-y-2">
                {parents.map((parent) => (
                  <SortableCategory
                    key={parent.id}
                    category={parent}
                    childrenItems={items
                      .filter((item) => item.parentId === parent.id)
                      .sort((a, b) => a.sortOrder - b.sortOrder)}
                    onEdit={setEditing}
                    onAddChild={() => {
                      setParentId(parent.id);
                      setEditing(null);
                    }}
                    onDelete={setDeleting}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        </TabsContent>
      </Tabs>
      <CategoryDialog
        open={editing !== undefined}
        onOpenChange={(open) => {
          if (!open) {
            setEditing(undefined);
            setParentId(null);
          }
        }}
        category={editing ?? null}
        kind={kind}
        parentId={parentId}
        parents={parents}
      />
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
        title="Xóa danh mục?"
        description="Không thể xóa nếu danh mục đang được dùng trong giao dịch."
        confirmLabel="Xóa"
        destructive
        onConfirm={async () => {
          if (!deleting) return;
          const result = await deleteCategoryAction(deleting.id);
          if (!result.success) {
            toast.error(result.error);
            return;
          }
          toast.success("Đã xóa danh mục");
          setDeleting(null);
          await queryClient.invalidateQueries({ queryKey: ["categories"] });
        }}
      />
    </div>
  );
}

interface SortableCategoryProps {
  category: CategoryClient;
  childrenItems: CategoryClient[];
  onEdit: (category: CategoryClient) => void;
  onAddChild: () => void;
  onDelete: (category: CategoryClient) => void;
}

function SortableCategory({
  category,
  childrenItems,
  onEdit,
  onAddChild,
  onDelete,
}: SortableCategoryProps) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({
    id: category.id,
  });

  return (
    <Card
      ref={setNodeRef}
      className="p-3"
      style={{ transform: CSS.Transform.toString(transform), transition }}
    >
      <div className="flex items-center gap-2">
        <button type="button" className="text-muted-foreground" {...attributes} {...listeners}>
          <GripVertical className="size-4" />
        </button>
        <span
          className="flex size-8 items-center justify-center rounded-full"
          style={{ backgroundColor: `${category.color}22`, color: category.color }}
        >
          <AppIcon name={category.icon} className="size-4" />
        </span>
        <button type="button" className="flex-1 text-left font-medium" onClick={() => onEdit(category)}>
          {category.name}
        </button>
        <Button size="sm" variant="ghost" onClick={onAddChild}>
          Thêm con
        </Button>
        <Button size="sm" variant="ghost" onClick={() => onDelete(category)}>
          Xóa
        </Button>
      </div>
      {childrenItems.length > 0 ? (
        <div className="mt-2 space-y-1 pl-10">
          {childrenItems.map((child) => (
            <div key={child.id} className="flex items-center gap-2 rounded-md px-2 py-1 hover:bg-muted">
              <AppIcon name={child.icon} className="size-4" style={{ color: child.color }} />
              <button type="button" className="flex-1 text-left text-sm" onClick={() => onEdit(child)}>
                {child.name}
              </button>
              <Button size="xs" variant="ghost" onClick={() => onDelete(child)}>
                Xóa
              </Button>
            </div>
          ))}
        </div>
      ) : null}
    </Card>
  );
}

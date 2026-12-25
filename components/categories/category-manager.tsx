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
import { Ellipsis, GripVertical, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AppIcon } from "@/components/app-icon";
import { CategoryIcon } from "@/components/category-icon";
import { PageHeader } from "@/components/layout/page-header";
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
    <div className="space-y-4 md:space-y-5">
      <PageHeader title="Danh mục" back>
        <Button
          variant="outline"
          size="icon"
          className="text-primary"
          aria-label="Thêm danh mục"
          onClick={() => {
            setParentId(null);
            setEditing(null);
          }}
        >
          <Plus />
        </Button>
      </PageHeader>
      <Tabs value={kind} onValueChange={(value) => setKind(value as CategoryKind)}>
        <TabsList className="w-full md:w-80">
          <TabsTrigger value="expense">Chi tiêu</TabsTrigger>
          <TabsTrigger value="income">Thu nhập</TabsTrigger>
        </TabsList>
        <TabsContent value={kind} className="pt-2">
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
      className="gap-0 p-2"
      style={{ transform: CSS.Transform.toString(transform), transition }}
    >
      <div className="flex items-center gap-1">
        <button
          type="button"
          aria-label={`Kéo để sắp xếp ${category.name}`}
          className="flex h-11 w-8 shrink-0 cursor-grab touch-none items-center justify-center text-muted-foreground"
          {...attributes} {...listeners}>
          <GripVertical className="size-4" />
        </button>
        <button
          type="button"
          className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-lg text-left text-[0.9375rem] font-semibold"
          onClick={() => onEdit(category)}
        >
          <CategoryIcon icon={category.icon} color={category.color} />
          <span className="truncate">{category.name}</span>
        </button>
        <CategoryMenu
          name={category.name}
          onEdit={() => onEdit(category)}
          onAddChild={onAddChild}
          onDelete={() => onDelete(category)}
        />
      </div>
      {childrenItems.length > 0 ? (
        <div className="pt-1 pl-9">
          {childrenItems.map((child) => (
            <div key={child.id} className="flex items-center">
              <button
                type="button"
                className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-lg px-3 text-left text-[0.9375rem] hover:bg-muted"
                onClick={() => onEdit(child)}
              >
                <AppIcon name={child.icon} className="size-5" style={{ color: child.color }} />
                <span className="truncate">{child.name}</span>
              </button>
              <CategoryMenu
                name={child.name}
                onEdit={() => onEdit(child)}
                onDelete={() => onDelete(child)}
              />
            </div>
          ))}
        </div>
      ) : null}
    </Card>
  );
}

function CategoryMenu({
  name,
  onEdit,
  onAddChild,
  onDelete,
}: {
  name: string;
  onEdit: () => void;
  onAddChild?: () => void;
  onDelete: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="text-muted-foreground"
          aria-label={`Tùy chọn cho ${name}`}
        >
          <Ellipsis />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem onSelect={onEdit}>Sửa</DropdownMenuItem>
        {onAddChild ? (
          <DropdownMenuItem onSelect={onAddChild}>Thêm danh mục con</DropdownMenuItem>
        ) : null}
        <DropdownMenuItem variant="destructive" onSelect={onDelete}>
          Xóa
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

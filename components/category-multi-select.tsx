"use client";

import { useMemo, useState } from "react";
import { ChevronsUpDown } from "lucide-react";
import { AppIcon } from "@/components/app-icon";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  checkState,
  toggleCategory,
  triggerLabel,
} from "@/lib/category-selection";
import { cn } from "@/lib/utils";
import type { CategoryClient, CategoryKind } from "@/types";

interface CategoryMultiSelectProps {
  categories: CategoryClient[];
  value: string[];
  onChange: (value: string[]) => void;
  placeholder?: string;
  /** Replaces the default full-width button. */
  trigger?: React.ReactNode;
}

const GROUPS: { kind: CategoryKind; label: string }[] = [
  { kind: "expense", label: "Chi tiêu" },
  { kind: "income", label: "Thu nhập" },
];

export function CategoryMultiSelect({
  categories,
  value,
  onChange,
  placeholder = "Tất cả danh mục",
  trigger,
}: CategoryMultiSelectProps) {
  const [open, setOpen] = useState(false);
  const label = useMemo(
    () => triggerLabel(categories, value, placeholder),
    [categories, value, placeholder],
  );

  function item(category: CategoryClient, parentName?: string) {
    const state = checkState(categories, value, category.id);
    return (
      <CommandItem
        key={category.id}
        value={`${category.name} ${parentName ?? ""} ${category.id}`}
        className={cn(parentName && "pl-8")}
        onSelect={() => onChange(toggleCategory(categories, value, category.id))}
      >
        <Checkbox checked={state} className="pointer-events-none" tabIndex={-1} />
        <span
          className="flex size-6 shrink-0 items-center justify-center rounded-full"
          style={{ color: category.color, backgroundColor: `${category.color}22` }}
        >
          <AppIcon name={category.icon} className="size-3.5" />
        </span>
        <span className="truncate">{category.name}</span>
      </CommandItem>
    );
  }

  return (
    <Popover modal open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        {trigger ?? (
          <Button variant="outline" role="combobox" className="w-full justify-between font-normal">
            <span className={cn("truncate", value.length === 0 && "text-muted-foreground")}>
              {label}
            </span>
            <ChevronsUpDown className="size-4 shrink-0 opacity-50" />
          </Button>
        )}
      </PopoverTrigger>
      <PopoverContent
        className="w-(--radix-popover-trigger-width) min-w-64 overflow-hidden p-0"
        align="start"
        collisionPadding={16}
        onWheel={(event) => event.stopPropagation()}
        onTouchMove={(event) => event.stopPropagation()}
      >
        <Command className="overflow-hidden">
          <CommandInput placeholder="Tìm danh mục..." />
          <CommandList className="max-h-[min(18rem,calc(var(--radix-popover-content-available-height,20rem)-3.5rem))] overflow-y-auto overscroll-contain">
            <CommandEmpty>Không tìm thấy danh mục</CommandEmpty>
            {GROUPS.map((group) => {
              const parents = categories
                .filter((category) => category.kind === group.kind && !category.parentId)
                .sort((a, b) => a.sortOrder - b.sortOrder);
              if (parents.length === 0) {
                return null;
              }
              return (
                <CommandGroup key={group.kind} heading={group.label}>
                  {parents.map((parent) => [
                    item(parent),
                    ...categories
                      .filter((child) => child.parentId === parent.id)
                      .sort((a, b) => a.sortOrder - b.sortOrder)
                      .map((child) => item(child, parent.name)),
                  ])}
                </CommandGroup>
              );
            })}
            {value.length > 0 ? (
              <>
                <CommandSeparator />
                <CommandGroup>
                  <CommandItem value="__clear__" onSelect={() => onChange([])}>
                    Bỏ chọn tất cả
                  </CommandItem>
                </CommandGroup>
              </>
            ) : null}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

"use client";

import { useMemo, useState } from "react";
import { ChevronsUpDown } from "lucide-react";
import { AppIcon } from "@/components/app-icon";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import type { CategoryClient } from "@/types";

interface ExtraOption {
  value: string;
  label: string;
}

interface CategoryTreeSelectProps {
  categories: CategoryClient[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  parentsOnly?: boolean;
  extraOptions?: ExtraOption[];
  /** Replaces the default full-width button. */
  trigger?: React.ReactNode;
}

export function CategoryTreeSelect({
  categories,
  value,
  onChange,
  placeholder = "Chọn danh mục",
  parentsOnly = false,
  extraOptions,
  trigger,
}: CategoryTreeSelectProps) {
  const [open, setOpen] = useState(false);

  const parents = useMemo(
    () => categories.filter((item) => !item.parentId).sort((a, b) => a.sortOrder - b.sortOrder),
    [categories],
  );

  const selected = categories.find((item) => item.id === value);
  const extra = extraOptions?.find((item) => item.value === value);

  function select(next: string) {
    onChange(next);
    setOpen(false);
  }

  return (
    <Popover modal open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        {trigger ?? <Button variant="outline" role="combobox" className="w-full justify-between font-normal">
          {selected ? (
            <span className="flex min-w-0 items-center gap-2">
              <span
                className="flex size-6 shrink-0 items-center justify-center rounded-full"
                style={{ color: selected.color, backgroundColor: `${selected.color}22` }}
              >
                <AppIcon name={selected.icon} className="size-3.5" />
              </span>
              <span className="truncate">{selected.name}</span>
            </span>
          ) : (
            <span className="truncate text-muted-foreground">{extra?.label ?? placeholder}</span>
          )}
          <ChevronsUpDown className="size-4 shrink-0 opacity-50" />
        </Button>}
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
          <CommandList className="max-h-[min(16rem,calc(var(--radix-popover-content-available-height,20rem)-3.5rem))] overflow-y-auto overscroll-contain">
            <CommandEmpty>Không tìm thấy danh mục</CommandEmpty>
            <CommandGroup className="overflow-visible">
              {extraOptions?.map((option) => (
                <CommandItem
                  key={option.value}
                  value={option.label}
                  data-checked={value === option.value || undefined}
                  onSelect={() => select(option.value)}
                >
                  {option.label}
                </CommandItem>
              ))}
              {parents.map((parent) => {
                const children = categories
                  .filter((item) => item.parentId === parent.id)
                  .sort((a, b) => a.sortOrder - b.sortOrder);
                return (
                  <div key={parent.id}>
                    <CommandItem
                      value={`${parent.name} ${parent.id}`}
                      data-checked={value === parent.id || undefined}
                      onSelect={() => select(parent.id)}
                    >
                      <span
                        className="flex size-6 shrink-0 items-center justify-center rounded-full"
                        style={{ color: parent.color, backgroundColor: `${parent.color}22` }}
                      >
                        <AppIcon name={parent.icon} className="size-3.5" />
                      </span>
                      <span className="truncate">{parent.name}</span>
                    </CommandItem>
                    {parentsOnly
                      ? null
                      : children.map((child) => (
                          <CommandItem
                            key={child.id}
                            value={`${child.name} ${parent.name} ${child.id}`}
                            className={cn("pl-8")}
                            data-checked={value === child.id || undefined}
                            onSelect={() => select(child.id)}
                          >
                            <span
                              className="flex size-6 shrink-0 items-center justify-center rounded-full"
                              style={{ color: child.color, backgroundColor: `${child.color}22` }}
                            >
                              <AppIcon name={child.icon} className="size-3.5" />
                            </span>
                            <span className="truncate">{child.name}</span>
                          </CommandItem>
                        ))}
                  </div>
                );
              })}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

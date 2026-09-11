"use client";

import { useMemo, useState } from "react";
import { AppIcon } from "@/components/app-icon";
import { Input } from "@/components/ui/input";
import { COLOR_OPTIONS, searchIcons } from "@/lib/icons";
import { cn } from "@/lib/utils";

interface IconPickerProps {
  icon: string;
  color: string;
  onIconChange: (icon: string) => void;
  onColorChange: (color: string) => void;
}

export function IconPicker({ icon, color, onIconChange, onColorChange }: IconPickerProps) {
  const [query, setQuery] = useState("");
  const icons = useMemo(() => {
    const results = searchIcons(query);
    if (icon && !results.includes(icon)) {
      return [icon, ...results];
    }
    return results;
  }, [query, icon]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {COLOR_OPTIONS.map((item) => (
          <button
            key={item}
            type="button"
            className={cn(
              "size-6 rounded-full ring-offset-background",
              color === item && "ring-2 ring-ring ring-offset-2",
            )}
            style={{ backgroundColor: item }}
            onClick={() => onColorChange(item)}
            aria-label={item}
          />
        ))}
      </div>
      <Input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Tìm icon (vd: flight, cake, car)"
      />
      <div className="grid max-h-48 grid-cols-8 gap-1 overflow-y-auto rounded-lg border p-2">
        {icons.map((item) => (
          <button
            key={item}
            type="button"
            title={item}
            className={cn(
              "flex size-8 items-center justify-center rounded-md hover:bg-muted",
              icon === item && "bg-muted ring-1 ring-ring",
            )}
            onClick={() => onIconChange(item)}
          >
            <AppIcon name={item} className="size-4" style={{ color }} />
          </button>
        ))}
      </div>
    </div>
  );
}

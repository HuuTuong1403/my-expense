"use client";

import { useMemo, useState } from "react";
import { AppIcon } from "@/components/app-icon";
import { Input } from "@/components/ui/input";
import { ICON_GROUPS } from "@/lib/icon-groups";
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
  const groups = useMemo(() => {
    if (query.trim()) {
      return [{ label: "Kết quả", names: searchIcons(query) }];
    }
    const all = ICON_GROUPS.map((group) => ({
      label: group.label,
      names: Object.keys(group.icons),
    }));
    // An icon picked by its English name may sit outside the groups.
    const listed = all.some((group) => group.names.includes(icon));
    return icon && !listed ? [{ label: "Đang dùng", names: [icon] }, ...all] : all;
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
        placeholder="Tìm icon (vd: cà phê, xăng, tiền điện)"
      />
      <div className="max-h-56 space-y-3 overflow-y-auto rounded-lg border p-2">
        {groups.map((group) => (
          <div key={group.label} role="group" aria-label={group.label}>
            <p className="mb-1 px-1 text-xs font-medium text-muted-foreground">{group.label}</p>
            {group.names.length === 0 ? (
              <p className="px-1 py-4 text-center text-sm text-muted-foreground">
                Không tìm thấy icon. Thử từ khác hoặc tên tiếng Anh.
              </p>
            ) : (
              <div className="grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-1">
                {group.names.map((item) => (
                  <button
                    key={item}
                    type="button"
                    title={item}
                    aria-label={item}
                    aria-pressed={icon === item}
                    className={cn(
                      "flex h-11 items-center justify-center rounded-md hover:bg-muted",
                      icon === item && "bg-muted ring-1 ring-ring",
                    )}
                    onClick={() => onIconChange(item)}
                  >
                    <AppIcon name={item} className="size-5" style={{ color }} />
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

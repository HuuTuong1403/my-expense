import { AppIcon } from "@/components/app-icon";
import { cn } from "@/lib/utils";

interface CategoryIconProps {
  icon?: string;
  color?: string;
  fallback?: string;
  className?: string;
}

/** Round icon on a soft tint of its own colour. */
export function CategoryIcon({
  icon,
  color = "#64748b",
  fallback = "MdCategory",
  className,
}: CategoryIconProps) {
  return (
    <span
      className={cn(
        "flex size-11 shrink-0 items-center justify-center rounded-full text-[1.375rem]",
        className,
      )}
      style={{ color, backgroundColor: `${color}24` }}
    >
      <AppIcon name={icon ?? fallback} />
    </span>
  );
}

import { cn } from "@/lib/utils";

const COLORS = 8;

/** Colour of a person, by the position of their column. */
export function memberColor(index: number): string {
  return `var(--member-${(index % COLORS) + 1})`;
}

/** Decorative: always shown next to the name, or with the name said elsewhere. */
export function MemberAvatar({
  name,
  index,
  size = 36,
  className,
}: {
  name: string;
  index: number;
  size?: number;
  className?: string;
}) {
  const color = memberColor(index);
  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full text-[0.8125rem] font-semibold",
        className,
      )}
      style={{
        width: size,
        height: size,
        // Mixed with the text colour, so that the initial stays readable on the tint.
        color: `color-mix(in srgb, ${color} 75%, var(--foreground))`,
        backgroundColor: `color-mix(in srgb, ${color} 16%, transparent)`,
      }}
    >
      {Array.from(name.trim())[0]?.toLocaleUpperCase("vi")}
    </span>
  );
}

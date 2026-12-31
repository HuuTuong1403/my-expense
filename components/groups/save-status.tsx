import { rowOfKey } from "@/lib/sheet-overlay";

interface SaveStatusProps {
  /** Keys of cells and rows, see `useSheetWrites`. */
  unsaved: ReadonlySet<string>;
  slow: ReadonlySet<string>;
}

/** "2 dòng chưa lưu": the rows themselves may be off the screen. */
export function SaveStatus({ unsaved, slow }: SaveStatusProps) {
  const rows = new Set([...unsaved].map(rowOfKey)).size;
  const text = rows > 0 ? `${rows} dòng chưa lưu` : slow.size > 0 ? "Đang lưu…" : "";
  return (
    // Always there, also when empty: a status is only read out when its text changes.
    <p
      role="status"
      className="text-[0.8125rem] leading-[1.125rem] font-medium text-warning not-empty:mb-2"
    >
      {text}
    </p>
  );
}

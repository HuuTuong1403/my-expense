export const NOTE_MAX_LENGTH = 1000;
export const NOTE_SEPARATOR = " · ";

export function applyNoteEdit(
  existing: string,
  edit: { mode: "replace" | "append"; text: string },
): string {
  const next =
    edit.mode === "replace"
      ? edit.text
      : existing
        ? `${existing}${NOTE_SEPARATOR}${edit.text}`
        : edit.text;
  return next.slice(0, NOTE_MAX_LENGTH);
}

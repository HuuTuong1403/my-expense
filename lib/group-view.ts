import type { GroupSheet, GroupView } from "@/types";

/** Whether the server would take changes of the sheet from this visitor. */
export function canWrite(view: GroupView): boolean {
  return view.state === "sheet" && view.sheet.role !== "reader";
}

export type LinkScreen = Exclude<GroupView["state"], "sheet"> | GroupSheet["role"];

/** What the page opened from a link shows for a view. */
export function linkScreen(view: GroupView): LinkScreen {
  return view.state === "sheet" ? view.sheet.role : view.state;
}

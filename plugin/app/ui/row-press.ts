// A row that opens what it is about: a press anywhere on it leads there, as a press on its name
// does. The name stays the row's link (or button) for the keyboard and for a screen reader; the
// row's own press is for a pointer. A press on a control inside the row (a button, a link, a
// field, a menu) is that control's own, and so is one that ends a selection of the row's text.
import type { MouseEvent } from "react";

const INNER = "a, button, input, textarea, select, summary, label, [role='menu'], [role='dialog'], [role='switch']";
/** The look of a row that opens: the pointer says so, and the row fills under it. */
export const ROW_OPENS = "cursor-pointer hover:bg-accent/50";

export function rowPress(open: ((event: MouseEvent<HTMLElement>) => void) | null | undefined): { "data-opens"?: ""; onClick?: (event: MouseEvent<HTMLElement>) => void } {
  if (open === null || open === undefined) return {};
  return {
    "data-opens": "",
    onClick: (event) => {
      if (event.defaultPrevented) return;
      const inner = (event.target as HTMLElement).closest?.(INNER);
      if (inner !== null && inner !== undefined && event.currentTarget.contains(inner)) return;
      const selection = typeof window === "undefined" ? null : window.getSelection();
      if (selection !== null && !selection.isCollapsed && event.currentTarget.contains(selection.anchorNode)) return;
      open(event);
    },
  };
}

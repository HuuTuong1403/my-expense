/**
 * For `onOpenAutoFocus`: focuses the dialog itself, not its first field, which
 * would select the text there and raise the keyboard on phones.
 */
export function focusDialog(event: Event) {
  event.preventDefault();
  (event.currentTarget as HTMLElement).focus();
}

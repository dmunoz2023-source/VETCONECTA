/**
 * Applies a format to an input while the user types and keeps the cursor next to the
 * same digit, so correcting the middle of a value does not jump to the end.
 */
export function applyMask(field: HTMLInputElement, format: (value: string) => string): void {
  const raw = field.value;
  const formatted = format(raw);
  if (formatted === raw) return;
  const cursor = field.selectionStart ?? raw.length;
  const atEnd = cursor >= raw.length;
  let pending = raw.slice(0, cursor).replace(/[^0-9kK]/g, "").length;
  field.value = formatted;
  if (atEnd) return;
  let position = 0;
  while (position < formatted.length && pending > 0) {
    if (/[0-9K]/i.test(formatted[position])) pending -= 1;
    position += 1;
  }
  field.setSelectionRange(position, position);
}

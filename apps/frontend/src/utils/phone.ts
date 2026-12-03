/**
 * Chilean phone numbers: 9 digits starting with 2 to 9 (mobile 9, Santiago 2, other areas),
 * with or without +56. The API applies the same rule (PHONE_REGEX in clients-pets-service).
 */
const VALID_PHONE = /^[2-9]\d{8}$/;

/** The 9 national digits (or fewer while typing), without the country code. */
function nationalDigits(value: string): string {
  const digits = value.replace(/\D/g, "");
  const hasCountryCode = digits.startsWith("56") && (value.trim().startsWith("+") || digits.length > 9);
  return hasCountryCode ? digits.slice(2) : digits;
}

export function isValidPhone(value: string): boolean {
  return /^[\d\s+]*$/.test(value) && VALID_PHONE.test(nationalDigits(value));
}

/** Shows the number as +56 9 8765 4321 (or +56 45 212 3456) while it is typed. */
export function formatPhone(value: string): string {
  const digits = value.replace(/\D/g, "");
  // Still typing or deleting the "+56" prefix.
  if (value.trim().startsWith("+") && "56".startsWith(digits)) return `+${digits}`;
  const local = nationalDigits(value).slice(0, 9);
  if (!local) return "";
  const cuts = /^[29]/.test(local) ? [1, 5] : [2, 5];
  const groups = [local.slice(0, cuts[0]), local.slice(cuts[0], cuts[1]), local.slice(cuts[1])];
  return ["+56", ...groups.filter(Boolean)].join(" ");
}

/** Value sent to the API: +56987654321. */
export function toPhoneValue(value: string): string {
  return isValidPhone(value) ? `+56${nationalDigits(value)}` : value.trim();
}

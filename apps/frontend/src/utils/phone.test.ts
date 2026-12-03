import { describe, expect, it } from "vitest";
import { formatPhone, isValidPhone, toPhoneValue } from "./phone";

describe("teléfono chileno", () => {
  it.each(["+56 9 8765 4321", "987654321", "56987654321", "+56 45 212 3456", "223456789"])("acepta %s", (value) => {
    expect(isValidPhone(value)).toBe(true);
  });

  it.each(["12783y12783y278191783", "(((((((((", "--------", "999999999999999", "12345678", "+56 1 2345 6789", ""])(
    "rechaza %s",
    (value) => {
      expect(isValidPhone(value)).toBe(false);
    },
  );

  it("formatea mientras se escribe y descarta letras", () => {
    expect(formatPhone("9")).toBe("+56 9");
    expect(formatPhone("+56 9 8765")).toBe("+56 9 8765");
    expect(formatPhone("98a765b4321999")).toBe("+56 9 8765 4321");
    expect(formatPhone("452123456")).toBe("+56 45 212 3456");
    expect(formatPhone("abc")).toBe("");
  });

  it("permite borrar el prefijo", () => {
    expect(formatPhone("+56")).toBe("+56");
    expect(formatPhone("+5")).toBe("+5");
  });

  it("envía el número sin espacios", () => {
    expect(toPhoneValue("+56 9 8765 4321")).toBe("+56987654321");
    expect(toPhoneValue("")).toBe("");
  });
});

import { describe, expect, it } from "vitest";
import { isValidRut } from "./rut";

describe("isValidRut", () => {
  it.each(["12.345.678-5", "12345678-5", "17.456.321-7", "16.789.012-1", "6.024.859-1"])(
    "accepts a RUT with a correct check digit: %s",
    (rut) => {
      expect(isValidRut(rut)).toBe(true);
    },
  );

  it("accepts the same RUT with and without dots", () => {
    expect(isValidRut("17.456.321-7")).toBe(true);
    expect(isValidRut("17456321-7")).toBe(true);
  });

  it("accepts the check digit K in upper and lower case", () => {
    expect(isValidRut("10.000.013-K")).toBe(true);
    expect(isValidRut("10000013-k")).toBe(true);
  });

  it("accepts a check digit 0 when the module 11 remainder is 11", () => {
    expect(isValidRut("10.000.004-0")).toBe(true);
  });

  it("rejects a wrong check digit", () => {
    expect(isValidRut("12.345.678-9")).toBe(false);
    expect(isValidRut("17.456.321-1")).toBe(false);
  });

  it("ignores spaces around the value", () => {
    expect(isValidRut("  12.345.678-5  ")).toBe(true);
  });

  it.each(["", "abc", "12345678", "12.345.678", "1234-5", "12.34.5678-5", "12345678-55", "12.345.678-X"])(
    "rejects a value with the wrong format: %j",
    (value) => {
      expect(isValidRut(value)).toBe(false);
    },
  );
});

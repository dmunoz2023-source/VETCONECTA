import { describe, expect, it } from "vitest";
import { formatRut } from "./rut";

describe("formato de RUT", () => {
  it("pone puntos y guion al escribir solo números", () => {
    expect(formatRut("1")).toBe("1");
    expect(formatRut("123456785")).toBe("12.345.678-5");
    expect(formatRut("98765433")).toBe("9.876.543-3");
  });

  it("admite K solo como dígito verificador y descarta otros caracteres", () => {
    expect(formatRut("11111112k")).toBe("11.111.112-K");
    expect(formatRut("12k3a45.678-5999")).toBe("12.345.678-5");
    expect(formatRut("abc")).toBe("");
  });
});

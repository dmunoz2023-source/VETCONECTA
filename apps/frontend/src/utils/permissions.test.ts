import { describe, expect, it } from "vitest";
import { can, rolesFor } from "./permissions";

describe("clinical permissions", () => {
  it("only the veterinarian registers clinical events (BR-6)", () => {
    expect(can("vet", "registerClinicalEvent")).toBe(true);
    expect(can("reception", "registerClinicalEvent")).toBe(false);
    expect(can("admin", "registerClinicalEvent")).toBe(false);
  });

  it("veterinarian, reception and admin see the clinical record", () => {
    expect(can("vet", "viewClinicalHistory")).toBe(true);
    expect(can("reception", "viewClinicalHistory")).toBe(true);
    expect(can("admin", "viewClinicalHistory")).toBe(true);
  });

  it("nobody has a permission without a session", () => {
    expect(can(undefined, "registerClinicalEvent")).toBe(false);
    expect(can(undefined, "viewClinicalHistory")).toBe(false);
  });

  it("rolesFor gives the roles that protect the routes", () => {
    expect(rolesFor("registerClinicalEvent")).toEqual(["vet"]);
    expect(rolesFor("viewClinicalHistory")).toEqual(["vet", "reception", "admin"]);
  });
});

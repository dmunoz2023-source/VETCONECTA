import { describe, expect, it } from "vitest";
import type { PetFormValues } from "../types/pet.types";
import { PET_FORM_STEPS, validatePetForm } from "./petValidators";

const TODAY = new Date(2026, 11, 2);

const VALID: PetFormValues = {
  clientId: "22222222-2222-2222-2222-222222222222",
  name: "Luna",
  species: "dog",
  otherSpecies: "",
  breed: "Poodle",
  sex: "female",
  birthDate: "2021-08-20",
  color: "",
  microchip: "",
};

const validate = (changes: Partial<PetFormValues>) => validatePetForm({ ...VALID, ...changes }, TODAY);

describe("validatePetForm (same rules as the backend DTO)", () => {
  it("accepts a complete pet", () => {
    expect(validate({})).toEqual({});
  });

  it("does not require the breed, the color or the microchip", () => {
    expect(validate({ breed: "", color: "", microchip: "" })).toEqual({});
    expect(validate({ breed: "   " })).toEqual({});
  });

  it("requires the owner", () => {
    expect(validate({ clientId: "" }).clientId).toBeDefined();
  });

  it("requires the name, ignoring spaces", () => {
    expect(validate({ name: "" }).name).toBeDefined();
    expect(validate({ name: "   " }).name).toBeDefined();
  });

  it("requires the species", () => {
    expect(validate({ species: "" }).species).toBeDefined();
  });

  it("asks for the written species when the pet is of another species", () => {
    expect(validate({ species: "other", otherSpecies: "" }).otherSpecies).toBeDefined();
    expect(validate({ species: "other", otherSpecies: "Hurón" })).toEqual({});
  });

  it("limits the written species to 50 characters", () => {
    expect(validate({ species: "other", otherSpecies: "a".repeat(51) }).otherSpecies).toBeDefined();
    expect(validate({ species: "other", otherSpecies: "a".repeat(50) })).toEqual({});
  });

  it("requires the sex", () => {
    expect(validate({ sex: "" }).sex).toBeDefined();
  });

  it("requires the birth date", () => {
    expect(validate({ birthDate: "" }).birthDate).toBeDefined();
  });

  it("rejects an invalid birth date", () => {
    expect(validate({ birthDate: "2021-13-45" }).birthDate).toBeDefined();
  });

  it("rejects a birth date in the future and accepts today", () => {
    expect(validate({ birthDate: "2026-12-03" }).birthDate).toBeDefined();
    expect(validate({ birthDate: "2026-12-02" }).birthDate).toBeUndefined();
  });

  it("reports every missing required field at once", () => {
    const errors = validatePetForm({ ...VALID, clientId: "", name: "", species: "", sex: "", birthDate: "" }, TODAY);
    expect(Object.keys(errors).sort()).toEqual(["birthDate", "clientId", "name", "sex", "species"]);
  });
});

describe("PET_FORM_STEPS", () => {
  it("covers the owner first, then the patient data, then the optional details", () => {
    expect(PET_FORM_STEPS).toHaveLength(3);
    expect(PET_FORM_STEPS[0]).toEqual(["clientId"]);
    expect(PET_FORM_STEPS[2]).toEqual([]);
  });

  it("checks only the required fields in the steps", () => {
    const checked = PET_FORM_STEPS.flat();
    expect(checked).not.toContain("breed");
    expect(checked).toEqual(expect.arrayContaining(["clientId", "name", "species", "sex", "birthDate"]));
  });
});

import { AxiosError } from "axios";
import type { AxiosResponse } from "axios";
import { describe, expect, it } from "vitest";
import { getErrorMessage } from "./errors";

const FALLBACK = "No se pudo completar la acción.";

/** An error like the ones the API answers with: `{ message, details? }` in the body. */
function apiError(data: unknown, status = 403): AxiosError {
  const response = { data, status, statusText: "", headers: {}, config: {} } as AxiosResponse;
  return new AxiosError("Request failed", "ERR_BAD_REQUEST", undefined, undefined, response);
}

describe("getErrorMessage hides the business rule code", () => {
  it("removes the (BR-N) the backend adds at the end of the message", () => {
    expect(getErrorMessage(apiError({ message: "Tu rol no tiene permiso para esta accion (BR-14)." }), FALLBACK)).toBe(
      "Tu rol no tiene permiso para esta accion.",
    );
  });

  it("removes codes of one and several digits", () => {
    expect(getErrorMessage(apiError({ message: "No permitido (BR-8)." }), FALLBACK)).toBe("No permitido.");
    expect(getErrorMessage(apiError({ message: "No permitido (BR-115)." }), FALLBACK)).toBe("No permitido.");
  });

  it("removes the code from a message sent as a list", () => {
    expect(getErrorMessage(apiError({ message: ["Falta el nombre (BR-1)", "Falta la especie"] }, 400), FALLBACK)).toBe(
      "Falta el nombre Falta la especie",
    );
  });

  it("removes the code when the failed fields are added to the message", () => {
    const error = apiError({ message: "Los datos enviados no son válidos (BR-2).", details: ["La fecha no puede ser futura"] }, 400);
    expect(getErrorMessage(error, FALLBACK)).toBe("Los datos enviados no son válidos. La fecha no puede ser futura");
  });

  it("leaves a message without a code as it is", () => {
    expect(getErrorMessage(apiError({ message: "La mascota no existe." }, 404), FALLBACK)).toBe("La mascota no existe.");
  });

  it("does not touch text in parentheses that is not a rule code", () => {
    expect(getErrorMessage(apiError({ message: "Fecha inválida (formato AAAA-MM-DD)." }, 400), FALLBACK)).toBe(
      "Fecha inválida (formato AAAA-MM-DD).",
    );
  });

  it("uses the fallback when there is no message", () => {
    expect(getErrorMessage(apiError({}, 500), FALLBACK)).toBe(FALLBACK);
  });
});

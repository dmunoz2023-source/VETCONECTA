/** Promedio con dos decimales y coma, p. ej. "4,33". */
export const formatAverage = (average: number): string =>
  average.toLocaleString("es-CL", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

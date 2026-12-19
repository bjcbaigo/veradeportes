// Búsqueda local del Product Studio: no vuelve a consultar la planilla.
export function normalizeStudioSearch(value: unknown): string {
  return String(value ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

/** Todas las palabras deben aparecer, aunque estén en campos distintos. */
export function matchesStudioSearch(query: string, fields: readonly unknown[]): boolean {
  const tokens = normalizeStudioSearch(query).split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return true;
  const haystack = normalizeStudioSearch(fields.map((field) => String(field ?? "")).join(" "));
  return tokens.every((token) => haystack.includes(token));
}

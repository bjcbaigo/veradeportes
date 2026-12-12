// Único intérprete de precios para panel, tienda, carrito y pedido de WhatsApp.
// Formato argentino: el punto agrupa miles ("$89.000" = 89000) y la coma es decimal.

/** Convierte "89000", "$89.000", "89.000,50" o 89000 en número. 0 si no hay monto. */
export function parseMoney(raw: unknown): number {
  if (typeof raw === "number") return Number.isFinite(raw) && raw > 0 ? raw : 0;
  const s = String(raw ?? "").replace(/[^\d.,]/g, "");
  if (!/\d/.test(s)) return 0;
  const lastDot = s.lastIndexOf(".");
  const lastComma = s.lastIndexOf(",");
  let decimalAt = -1;
  if (lastDot >= 0 && lastComma >= 0) {
    // Con ambos signos, el último es el decimal.
    decimalAt = Math.max(lastDot, lastComma);
  } else {
    const at = Math.max(lastDot, lastComma);
    if (at >= 0) {
      const sep = s.charAt(at);
      const repeated = s.indexOf(sep) !== at;
      const digitsAfter = s.length - at - 1;
      // Un solo signo seguido de exactamente 3 cifras agrupa miles; si no, es decimal.
      if (!repeated && digitsAfter !== 3) decimalAt = at;
    }
  }
  const intPart = (decimalAt >= 0 ? s.slice(0, decimalAt) : s).replace(/[.,]/g, "");
  const decPart = decimalAt >= 0 ? s.slice(decimalAt + 1).replace(/[.,]/g, "") : "";
  const n = Number(decPart ? `${intPart || "0"}.${decPart}` : intPart);
  return Number.isFinite(n) ? n : 0;
}

/** 89000 → "$89.000" */
export function formatMoney(value: number): string {
  return "$" + value.toLocaleString("es-AR", { maximumFractionDigits: 0 });
}

/** Muestra un precio guardado con el formato de la tienda; sin monto devuelve el texto tal cual. */
export function displayPrice(raw: unknown): string {
  const n = parseMoney(raw);
  return n > 0 ? formatMoney(n) : String(raw ?? "");
}

/** Porcentaje de rebaja entero; 0 cuando no hay rebaja real. */
export function discountPercent(price: unknown, priceOld: unknown): number {
  const now = parseMoney(price);
  const before = parseMoney(priceOld);
  if (!now || !before || before <= now) return 0;
  return Math.round((1 - now / before) * 100);
}

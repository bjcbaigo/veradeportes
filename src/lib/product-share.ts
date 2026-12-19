import { displayPrice } from "@/lib/money";

export type ProductShareMessageInput = {
  brand: string;
  model: string;
  savedText?: string;
  description?: string;
  price?: string;
  sizes?: string;
  url: string;
};

function listText(value: string | undefined): string {
  return (value ?? "").split("|").map((item) => item.trim()).filter(Boolean).join(", ");
}

/** Texto editable para compartir una ficha; nunca envía ni guarda datos. */
export function buildWhatsAppProductMessage(input: ProductShareMessageInput): string {
  const name = `${input.brand} ${input.model}`.trim() || "este producto";
  const savedText = input.savedText?.trim() ?? "";
  const description = input.description?.trim() ?? "";
  const intro = savedText || [`¡Te compartimos ${name} de Vera Deportes!`, description].filter(Boolean).join("\n");
  const parts = [intro];
  const price = input.price?.trim() ?? "";
  const sizes = listText(input.sizes);
  if (price) parts.push(`Precio: ${displayPrice(price)}`);
  if (sizes) parts.push(`Talles disponibles: ${sizes}`);
  parts.push(`Ver producto: ${input.url}`);
  return parts.join("\n\n");
}

/** Sin número destinatario: la persona elige el contacto y confirma el envío. */
export function whatsAppShareUrl(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message.trim())}`;
}

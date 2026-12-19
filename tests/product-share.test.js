import { expect, test } from "bun:test";
import { buildWhatsAppProductMessage, whatsAppShareUrl } from "../src/lib/product-share.ts";

test("el mensaje conserva el texto guardado y agrega precio, talles y enlace", () => {
  const message = buildWhatsAppProductMessage({
    brand: "Adidas",
    model: "Questar 4",
    savedText: "Nueva Adidas Questar 4 en Vera Deportes",
    price: "$89.000",
    sizes: "41.5|43.5",
    url: "https://veradeportes.com/producto/adidas-questar-4--P-1",
  });
  expect(message).toContain("Nueva Adidas Questar 4");
  expect(message).toContain("Precio: $89.000");
  expect(message).toContain("Talles disponibles: 41.5, 43.5");
  expect(message).toContain("https://veradeportes.com/producto/adidas-questar-4--P-1");
});

test("WhatsApp recibe el mensaje preparado sin un destinatario fijo", () => {
  const href = whatsAppShareUrl("Adidas Questar 4\n$89.000");
  expect(href.startsWith("https://wa.me/?text=")).toBe(true);
  expect(decodeURIComponent(href)).toContain("Adidas Questar 4\n$89.000");
});

import { createFileRoute } from "@tanstack/react-router";
import { StorefrontPage } from "@/components/landing/StorefrontPage";

export const Route = createFileRoute("/tienda")({
  head: () => ({
    meta: [
      { title: "Vera Deportes - Tienda deportiva" },
      {
        name: "description",
        content:
          "Zapatillas, indumentaria, accesorios y ofertas deportivas en Vera, Santa Fe. Compra y consulta por WhatsApp.",
      },
      { property: "og:title", content: "Vera Deportes - Tienda deportiva" },
      {
        property: "og:description",
        content:
          "Promociones, categorias y productos deportivos desde una experiencia mobile-first.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://veradeportes.com/" }],
  }),
  component: StorefrontPage,
});

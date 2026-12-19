# Roadmap

## Búsqueda y compartir en Product Studio
- [x] Buscador de fichas y cargas pendientes, incluidas las archivadas; verificado con Adidas Questar 4 en escritorio y móvil.
- [x] Mensaje editable para WhatsApp con precio publicado, talles y enlace estable; copiado y apertura preparada verificados sin envío automático.

## Decoración temporal de portada
- [x] Gorro y regalos reemplazados por imágenes fotográficas con alfa transparente real, sin dorados; verificados a 320/1280px, sin bloquear controles, compilación OK y sin publicar.
- [x] Árbol fotográfico con alfa transparente junto a ubicación y al pie de portada; dibujos de esquinas desactivados, gorro intacto. Verificado a 393/1280px y compilación OK; sin publicar.
- [x] Mantener el gorro existente; añadir rama con bayas, dos regalos y copos discretos mediante capas sin interacción.
- [x] Un único interruptor interno para desactivar los nuevos adornos, sin cambios de datos ni panel.
- [x] Verificar 320/390/768/1440px: gorro único, fotos y medidas intactas, sin solapamientos nuevos; indicador, Ofertas y ficha real funcionan; 8 pruebas y compilación OK; no publicado.
- [ ] Corregir desbordamientos previos del sitio a 320/768px: fuera de este pedido limitado a decoración, pendiente autorización.

## Completado
- [x] URL individual por producto: `/producto/<marca-modelo>--<id-estable>` (`src/lib/product-url.ts`, `src/routes/producto.$slug.tsx`).
- [x] Ficha pública completa: galería, precio/oferta, talles, sellos, WhatsApp, compartir/copiar, metas OG + canonical, 404 amigable.
- [x] Integración catálogo: "Ver ficha completa" + "Copiar enlace" en ProductDetailDialog; sitemap dinámico con fichas.
- [x] Product Studio: sección "Enlace del producto" (copiar/abrir) en ficha admin.
- [x] Instagram: botón "Copiar enlace del producto" en módulo de publicación (captions orgánicos no clickeables).
- [x] Typecheck OK; smoke /, /tienda, /ofertas, /cargar, /admin-cargas, /sitemap.xml OK; deep link + refresh + móvil verificados.

## Abierto
- [ ] Publicar (Publish del editor) para que producción reciba esta feature + el diagnóstico Instagram [IG-DIAG-v2] (commit b59ecf2). Producción hoy sirve build viejo (coming soon).
- [ ] Tras publicar: reintentar publicación Instagram y leer el error detallado por etapa.

## Separación de ofertas
- [x] Mostrar ofertas reales en fila independiente y quitar vencimiento ficticio.
- [x] Separar Destacados/Nuevos y corregir su enlace.
- [x] Verificar móvil y escritorio: sección y enlace correctos; catálogo disponible sin ofertas, pendiente comprobar Adidas real con datos visibles.

## Tarjetas promocionales
- [x] Agregar borde a Nuevos ingresos y agrandar su foto.
- [x] Quitar fondo gris de la tarjeta Oferta.
- [x] Verificar ambas tarjetas con Adidas reales en escritorio y móvil.

## Fondos del panel
- [x] Unificar cajas y miniaturas en blanco y limpiar fondos claros uniformes en copias de presentación.
- [x] Panel autenticado y 8 pruebas verificadas; se generaron copias blancas para fotos compatibles.
- [ ] Completar verificación de todas las fotos antiguas: algunas descargas de Google fallan o no permiten leer sus píxeles.

## Vínculo, limpieza y precios
- [x] Vincular ficha del panel con su publicación (columna Ficha_ID); 30 fichas vinculadas; enlaces del panel y enlaces viejos verificados.
- [x] Limpiar con vista previa y regla de ofertas compartida con la tienda; verificado en el panel sin borrar.
- [x] Un solo intérprete de precios; carrito y WhatsApp verificados con $89.000.
- [ ] Ficha «FILA Progress Lite» figura publicada pero no tiene producto en la tienda; la publicación oculta duplicada «ADIDAS Park St 2.0» quedó sin ficha. Espera decisión del dueño.

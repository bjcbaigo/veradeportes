# Control de stock R1 — Vera Deportes (candidato, no desplegado)
## Objetivo
Una nueva publicación o reactivación exige precio positivo y, para calzado, talles con cantidades enteras reales. Total mínimo 1. Se aplica dentro del panel y a la ruta MCP. El catálogo previo no se interpreta como stock cero: sus fichas muestran «Stock pendiente de relevamiento» y conservan la visibilidad hasta cargar cantidades. Al registrar una venta, el talle se retira si llega a 0; si el total llega a 0, la ficha se pausa. Reponer no reactiva automáticamente; la reactivación exige stock positivo y acción expresa.

## Administración
1. En /admin-cargas, aprobar la carga como hasta ahora. Abrir «Publicar en landing».
2. Elegir talles y completar cada cantidad, incluso 0. Ingresar precio válido. El botón Publicar se habilita con al menos una unidad.
3. En Landing, abrir «Stock» para registrar venta confirmada o reposición y consultar el historial; nunca descontar por consulta, carrito o mensaje. Para una ficha histórica, relevar primero las cantidades reales. Nunca asignar cantidades supuestas.
4. Si la ficha está agotada, reponer y seleccionar Reactivar. Los enlaces, imágenes, identificadores y metadatos existentes se conservan. El stock queda separado de la edición de precio.

## Datos y protección
La hoja Productos mantiene A:R sin cambios; S (Control_Stock=R1) identifica control activo. PostgreSQL/Supabase almacena cantidad por talle y estado de pausa por ID de publicación y un historial separado. El comando SQL ejecuta el movimiento y el evento en la misma transacción, con bloqueo por producto e identificador de movimiento idempotente. No permite stock negativo ni descontar más del existente. Los accesos de navegador anon y authenticated a tablas/RPC se revocan; el servidor valida rol administrador antes de usar service_role. No se muestran cantidades exactas al visitante. No se cambia Supabase Auth ni se exponen credenciales. El catálogo consulta disponibilidad y el pedido por WhatsApp/carrito vuelve a verificar antes de abrirlo. Una consulta no constituye reserva: ventas externas deben registrarse al confirmarse.

## Despliegue controlado (pendiente)
- Respaldo de la hoja, configuración y código. Registrar SHA vigente.
- Crear un entorno de prueba con copia de hoja y datos ficticios, y aplicar allí migración aditiva incluida. Verificar API/RLS y rol admin real, editor, rutas públicas, ventas, reposiciones y registros previos.
- Solo con aprobación expresa: aplicar migración aditiva en el Supabase de Vera Deportes, sincronizar rama y publicar código. Comprobar el dominio en sesión pública y el panel administrador. No borrar, alterar ni inventar stock histórico. La columna S se añade al primer movimiento/publicación.
- Reversión: volver a la versión anterior de la app tras suspender nuevas publicaciones y movimientos, conservando tablas y eventos. La versión antigua no comprende las pausas R1; antes de revertir, identificar y ocultar las fichas agotadas desde el catálogo (con autorización). No eliminar la migración ni historial.
- Limitación: Google Sheets y PostgreSQL son servicios distintos; no existe una transacción única entre ambos. La escritura de inventario precede a publicación, por lo que un error en Sheets no publica sin stock. Revisar estado y reintentar la misma ficha, nunca volver a descontar. No se sincronizan ventas físicas automáticamente. La actualización del catálogo abierto se consulta cada 30 segundos; los botones de compra revalidan en servidor.
- No se invirtieron créditos Lovable, no se modificaron la hoja o base productivas ni el dominio.

## Pruebas
`bun test` y `bun run build`; `tsc --noEmit`. Prueba SQL en PostgreSQL embebido: `PGLITE_MODULE=/ruta/a/pglite/dist/index.js node tests/stock-r1-db.mjs` (solo en memoria, tablas ficticias). Antes de activar en producción, repetir con la integración real en un entorno separado.

Validación previa: el diálogo real de publicación fue abierto en navegador local de 390 px con ficha ficticia y envío interceptado (ninguna escritura): sin precio o stock, bloqueado; ambos talles a cero, bloqueado; talle 41 con 2 pares, habilitado y payload de cantidades verificado. La prueba SQL verifica 21 escenarios, incluida idempotencia y permisos anon/authenticated denegados. No equivale a una prueba contra Supabase o Google Sheets productivos.

### Prueba integrada local (26/12/2026)
Se ejecutó el flujo completo de handlers de publicación, edición, inventario, consulta pública y MCP con el cliente Supabase JS, un PostgreSQL embebido real (migración R1 aplicada) y una réplica ficticia de la API Values de Google Sheets (esquema A:R, columna S añadida en prueba). El transporte TanStack y la identidad de usuario fueron simulados; la validación, autorización por rol, SQL, llamadas del cliente, movimientos y mapeo de catálogo fueron los del candidato. La prueba rechaza toda llamada de red fuera de los dos servicios ficticios. No se utilizaron credenciales ni datos productivos.

Resultado: 76 verificaciones aprobadas, 0 fallos; 16 escrituras exclusivamente en la planilla ficticia, 0 solicitudes productivas. Publicación de ejemplo: talle 40=2 y 41=1; primera venta del 40 agota solo ese talle; venta del 41 pausa todo; reposición de 2 unidades conserva la pausa; reactivación vuelve a mostrar solo 40. Se confirmó que no se duplica la venta con el mismo identificador, dos ventas competidoras de la última unidad solo admiten una, la republicación no reinicia stock, el fallo de escritura en planilla permite reintentar la misma ficha y los artículos históricos no se modifican involuntariamente. Ante un error de inventario, la ficha R1 queda oculta y las históricas conservan visibilidad. Incluso la publicación y activación por MCP se bloquean si no poseen stock válido.

Reproducción: `PGLITE_MODULE=/ruta/a/pglite/dist/index.js bun test tests/stock-r1-integration.test.ts`. Se mantiene como prueba separada; sin variable se omite explícitamente.

Pendiente para puesta en servicio: ensayo con autenticación y conexión reales en ambiente separado (o validación controlada de configuración al desplegar con autorización), respaldo, revisión de los permisos y aprobación de publicación. No se probó OAuth ni el gateway remoto reales.

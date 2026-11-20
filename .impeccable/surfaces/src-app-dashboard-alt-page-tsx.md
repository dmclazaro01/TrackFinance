---
version: 1
slug: "src-app-dashboard-alt-page-tsx"
primary_target: "src/app/dashboard/alt/page.tsx"
related_targets: []
---

# Surface brief · Panel alternativo (/dashboard/alt)

## Scope and visitor mode

Operate. Alternativa de rediseño del panel principal de TrackFinance, en la ruta `/dashboard/alt`, que convive con el panel actual (`/dashboard`) sobre los mismos datos reales para poder compararlos. Conserva todas las secciones y acciones del panel actual (única restricción vinculante según PRODUCT.md); el aspecto parte de cero.

## Audience, job, task, content, constraints

Una persona que gestiona su patrimonio y quiere poder enseñarlo: la pantalla se entiende sola. Tareas por frecuencia: ver el patrimonio neto, apuntar movimientos del mes, seguir inversiones y DCA. Contenido real del usuario autenticado (nunca datos copiados al código). Estados que deben verse: precios sin cotización diaria, estimaciones (tasación, aportaciones DCA derivadas, saldos proyectados), DCA en pausa, carga, error y vacío. Restricción técnica: la base admite pocas conexiones, así que la página carga los datos una vez.

## Chosen direction and memorable moment

Serie Europa (billetes del euro, impresión de seguridad). Momento memorable: la marca de autenticidad que acompaña a cada cifra clave y su leyenda.

## Unresolved decisions

Si la alternativa sustituirá al panel actual o solo se usará para comparar. Nombre público de marca.

## Direction contract

THESIS: Cada cifra lleva su prueba de autenticidad: una marca de hilo que dice si el número es dato verificado, estimación o valor desfasado. Rechaza el panel oscuro de fintech con cifra enorme, tarjetas de indicadores y donut, que trata todas las cifras como igual de ciertas.

OWN-WORLD: Papel de seguridad verde grisáceo, tinta verde oscura para el carril y los filetes, y denominaciones por color para las categorías (violeta vivienda, azul inversiones, naranja efectivo, gris tinta pasivos). Una sola familia (Hanken Grotesk) con cifras tabulares, filetes finos, marca de hilo en tres estados (macizo, discontinuo, hueco). En oscuro, papel verde casi negro con los mismos tonos aclarados.

STORY: Quien lo mira entiende en segundos cuánto hay, de qué está hecho y cuánto de eso es seguro; apunta el mes y sigue sus inversiones sin salir de la página.

FIRST VIEWPORT: Carril verde de 232 px (marca, seis secciones, lectura de frescura de precios). Cabecera «Resumen · mes» con Vender y Añadir movimiento. Fila superior: patrimonio neto con su marca, variación frente al mes anterior, gráfica de evolución y leyenda de marcas, junto al balance con cuatro barras por denominación y la línea de neto. Debajo, posiciones ordenadas por valor con barra de peso, línea descriptiva y estado del DCA.

FORM: billetes del euro, serie Europa; posición 5 de 7 en mi lista ordenada por resonancia; seed:72ca1f27b8720d0f.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

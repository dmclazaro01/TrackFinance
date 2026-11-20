---
name: TrackFinance · Serie Europa
description: Panel de patrimonio sobre papel de seguridad gris-verdoso, tinta verde oscura y color de denominación por categoría; la trama (macizo, rayado, hueco) dice si una cifra es dato, estimación o valor desfasado.
colors:
  security-paper: "#eef2ee"
  paper-raised: "#f9fbf8"
  paper-sunk: "#e6ece7"
  paper-rule: "#cfd9d2"
  ink: "#14261f"
  ink-muted: "#56665e"
  rail-green: "#17332b"
  rail-active: "#24493f"
  vivienda-violet: "#7a56a8"
  inversiones-blue: "#3f7fc9"
  efectivo-orange: "#e0731f"
  pasivo-grey: "#55645d"
  positive: "#1b7a4b"
  negative: "#b3382c"
  night-paper: "#0e1915"
  night-raised: "#14231e"
  night-ink: "#e7f0ea"
  night-rail: "#16382e"
typography:
  display:
    fontFamily: "Hanken Grotesk, ui-sans-serif, system-ui, sans-serif"
    fontSize: "4rem"
    fontWeight: 700
    lineHeight: "4rem"
    letterSpacing: "-0.03em"
    fontFeature: "tnum"
  headline:
    fontFamily: "Hanken Grotesk, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.75rem"
    fontWeight: 700
    lineHeight: "2.25rem"
    letterSpacing: "-0.01em"
  title:
    fontFamily: "Hanken Grotesk, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.375rem"
    fontWeight: 700
    lineHeight: "1.75rem"
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Hanken Grotesk, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: "1.25rem"
  label:
    fontFamily: "Hanken Grotesk, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: "1rem"
rounded:
  thread: "2px"
  panel: "2px"
  control: "4px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper-raised}"
    rounded: "{rounded.control}"
    height: "36px"
    padding: "0 16px"
  button-ghost:
    backgroundColor: "{colors.paper-raised}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    height: "36px"
    padding: "0 16px"
  input:
    backgroundColor: "{colors.paper-sunk}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    height: "36px"
  panel:
    backgroundColor: "{colors.paper-raised}"
    textColor: "{colors.ink}"
    rounded: "{rounded.panel}"
    padding: "24px"
  rail:
    backgroundColor: "{colors.rail-green}"
    textColor: "{colors.paper-rule}"
---

# Design System: TrackFinance · Serie Europa

> Inferido del build (`src/components/alt/alt.css`), no de una sesión de lenguaje cualitativo con el usuario. Los nombres y las reglas describen lo que el código hace hoy; conviene refinarlos si el rumbo cambia.

## Overview

**Creative North Star: "La serie Europa"**

Un billete europeo tiene dos capas de verdad: el papel que se lee a simple vista y los elementos de seguridad que dicen si es auténtico. Este panel copia esa jerarquía. El papel gris-verdoso es el suelo; la tinta verde oscura lleva el texto y el carril de navegación; cada categoría del patrimonio (vivienda, inversiones, efectivo, pasivo) se identifica con un color de denominación y un filete en ese color.

La procedencia de una cifra es la firma visual del sistema. Un hilo vertical segmentado por categoría acompaña la cifra de patrimonio neto, y su trama dice qué es cada parte: macizo, dato verificado o en vivo; rayado diagonal, estimación calculada; hueco, valor desfasado. La forma sustituye al color, de modo que se lee igual en escala de grises. Todo lo demás se mantiene quieto: una sola familia tipográfica, esquinas casi rectas, sin sombras de reposo.

**Key Characteristics:**
- Papel de seguridad gris-verdoso (claro u oscuro según el tema de la app) y carril de tinta verde.
- Color de categoría = denominación; verde y rojo reservados al estado (positivo/negativo).
- Procedencia expresada por trama: macizo, rayado, hueco.
- Una familia (Hanken Grotesk) con numerales tabulares en todas las cifras.
- Esquinas de 2 a 4 px, secciones planas separadas por un filete de 2 px del color de su categoría.

## Colors

Paleta de papel y tinta con cuatro colores de categoría; el color nunca es la única señal.

### Primary
- **Tinta verde** (#14261f): texto, botón primario, cifras. En oscuro pasa a #e7f0ea.
- **Carril verde** (#17332b, oscuro #16382e): barra de navegación lateral y barra inferior móvil; activo #24493f.

### Secondary (denominaciones)
- **Violeta vivienda** (#7a56a8): inmuebles.
- **Azul inversiones** (#3f7fc9): cartera; también foco y selección.
- **Naranja efectivo** (#e0731f): cuentas y aviso de cotización.
- **Gris pasivo** (#55645d): hipotecas y deudas.

### Neutral
- **Papel de seguridad** (#eef2ee) y **papel elevado** (#f9fbf8): suelo y paneles.
- **Papel hundido** (#e6ece7): campos y barras de peso.
- **Filete** (#cfd9d2): bordes y rejilla de gráficas.
- **Tinta atenuada** (#56665e): texto secundario.
- **Positivo** (#1b7a4b) y **negativo** (#b3382c): solo variaciones y saldos.
- Oscuro: papel #0e1915, elevado #14231e, tinta #e7f0ea.

### Named Rules
**The Denomination Rule.** Verde y rojo significan estado; las categorías usan violeta, azul, naranja y gris. Nunca se intercambian.
**The Shape-Before-Color Rule.** Toda distinción de procedencia lleva trama (macizo, rayado, hueco) además de color.

## Typography

**Display, Body y Label:** Hanken Grotesk (con ui-sans-serif, system-ui como respaldo), una sola familia.

**Character:** neutra y firme; el peso y el tamaño hacen la jerarquía, no el cambio de familia. Numerales tabulares siempre (`font-variant-numeric: tabular-nums`).

### Hierarchy
- **Display** (700, 44 px móvil / 56 px desde 640 / 64 px desde 900, line-height 48/60/64, -0.03em): la cifra de patrimonio neto, única.
- **Headline** (700, 28 px, 36 px): título de página.
- **Title** (700, 22 px, 28 px): encabezados de sección.
- **Body** (400–500, 14 px, 20 px): contenido; descripciones con máximo 64 ch.
- **Label** (500, 12–13 px, 16 px): notas, cabeceras de columna, leyenda.

### Named Rules
**The One Figure Rule.** Solo una cifra de la pantalla usa el tamaño display.

## Layout

Carril lateral fijo de tinta verde desde 1024 px; por debajo, barra superior de marca y barra inferior de cuatro pestañas (Resumen, Inversiones, Movimientos, Cuentas) más un menú "Más". Contenido en columna única que pasa a dos columnas desde 900 px (cifra y desglose) y desde 1100 px en las secciones en pareja. Ritmo de 4 px: 8, 16, 24, 32. Las filas de posiciones se reorganizan en rejilla por áreas en móvil y en columnas con cabecera desde 900 px. Sin desbordamiento horizontal verificado a 390 y 1440 px.

## Elevation & Depth

Plano. La profundidad es tonal (papel, papel elevado, papel hundido) más filetes de 1 px; las secciones se separan con un filete de 2 px en el color de su categoría. La única sombra es la del menú "Más" flotante (`0 8px 24px rgba(0,0,0,0.28)`) y el anillo de foco de los campos.

### Named Rules
**The Flat-By-Default Rule.** Ninguna superficie lleva sombra en reposo; la sombra es solo para lo que flota sobre el contenido.

## Shapes

Casi rectos: 2 px para el hilo, las marcas, los paneles y las tablas; 4 px para botones, campos y elementos táctiles. Sin píldoras ni círculos decorativos. Las marcas de procedencia son rectángulos de 8 px de ancho (hilo continuo de 12 px en la columna de patrimonio).

## Components

### Buttons
- **Shape:** 4 px, 36 px de alto, 16 px de relleno lateral.
- **Primary:** tinta sobre papel; hover hacia el contraste máximo.
- **Ghost:** papel elevado con hover en papel hover; se usa para acciones secundarias.

### Inputs / Fields
- **Style:** fondo papel hundido, 4 px de radio. **Focus:** borde azul y anillo de 3 px al 24 %; el foco por teclado dibuja contorno de 2 px azul.

### Navigation
- Carril verde con enlaces de 36 px, activo con fondo #24493f. En móvil, barra inferior fija con iconos y etiquetas de 12 px, 52 px de alto mínimo.

### Hilo de procedencia (componente firma)
- Columna de 12 px dividida en segmentos por categoría. Macizo = dato; rayado diagonal a 135° = estimación; hueco con borde interior de 2 px = desfasado. Se repite como muestra en la leyenda y como marca de 8 px junto a cada cifra derivada.

### Filas de posiciones
- Ordenables por columna; barra de peso de 8 px; fila en pausa con número atenuado y etiqueta, sin opacidad.

## Do's and Don'ts

### Do:
- **Do** indicar la procedencia de cada cifra derivada con la trama (macizo, rayado, hueco) y escribir el motivo en texto.
- **Do** mantener los numerales tabulares y los separadores de miles (`7.681 €`, `+1.658,00 €`).
- **Do** usar el color de denominación para categoría y un filete de 2 px de ese color para abrir sección.
- **Do** respetar `prefers-reduced-motion` en gráficas y transiciones.

### Don't:
- **Don't** usar verde o rojo como color de categoría.
- **Don't** añadir una segunda familia tipográfica ni pesos por encima de 700.
- **Don't** apilar tarjetas dentro de tarjetas ni usar sombras de reposo.
- **Don't** atenuar con opacidad un dato que sigue siendo legible; usa tinta atenuada.
- **Don't** añadir guilloché u ornamento sin función: la textura de este sistema es la trama de procedencia.

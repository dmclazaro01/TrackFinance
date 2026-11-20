# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Una persona que gestiona su propio patrimonio en España (hoy, el propietario del proyecto) y que quiere poder enseñar o abrir la herramienta a más gente: la interfaz debe entenderse sola, sin conocer sus datos ni su forma de usarla. Entra a diario, en móvil y en escritorio, a hacer tres cosas por orden de frecuencia: ver el patrimonio neto de un vistazo, apuntar los gastos e ingresos del mes, y seguir las inversiones y los planes de aportación periódica (DCA). Vigilar el piso y la hipoteca es menos frecuente. *(Confirmado en la entrevista; la preferencia móvil/escritorio no se ha concretado.)*

## Product Purpose

Reunir en un solo sitio y en tiempo real todo lo que una persona tiene y debe: vivienda con hipoteca, fondos y acciones con cotización en vivo, cuentas de efectivo, deudas y seguros, junto con el flujo mensual de nómina, gastos e inversión. Éxito: que el patrimonio neto sea una cifra en la que se pueda confiar y cuyo origen se pueda comprobar, y que mantenerla al día cueste segundos.

## Positioning

Hecho para la realidad financiera de una persona en España, algo que una herramienta genérica no copiaría con verdad: tasa la vivienda con la superficie del Catastro y el valor tasado medio del Ministerio de Vivienda por municipio y antigüedad, que se combina con las valoraciones de referencia que aporta el usuario (tasación, valor de referencia del Catastro, Notariado, valoradores online); modela el DCA mensual con pausas; y reparte la nómina entre cuentas.

## Operating Context

- Datos propios que el usuario mantiene a mano (saldos, movimientos, referencias de valoración) mezclados con datos que llegan solos (cotizaciones, tipos de cambio, tasación, nómina del día 1, aportaciones DCA).
- Algunos fondos no tienen cotización diaria en la fuente de precios: se valoran a su último precio y la interfaz tiene que decirlo.
- Inicio de sesión con Google; cada usuario ve solo sus datos.
- Idioma de la interfaz: español. Moneda base configurable (hoy, euro) con conversión de divisas.

## Capabilities and Constraints

- Patrimonio neto = vivienda + inversiones + efectivo − hipoteca − deudas. El DCA acumulado se descuenta del efectivo para no contarlo dos veces.
- Secciones y acciones existentes que deben conservarse todas: panel de patrimonio y balance, gráfica de rendimiento y de historial real, inversiones (alta, edición, venta, traspaso, pausa de DCA), inmuebles (tasación, referencias de valoración, hipoteca), efectivo y cuentas, deudas, seguros, movimientos del mes y vista mensual, importación y exportación a Excel, perfil y nómina.
- Valores estimados que no son hechos: la tasación del inmueble, las aportaciones DCA derivadas y las referencias indexadas con la tendencia del mercado. Deben presentarse como estimaciones con su origen.
- Vocabulario del producto: patrimonio neto, activos, pasivos, DCA, tasación, referencia, hipoteca, nómina, traspaso, venta, efectivo.
- Límite técnico: la base de datos admite pocas conexiones simultáneas, por lo que las pantallas deben pedir los datos una vez y no en ráfagas.
- Sin decidir: si la herramienta se abrirá a otros usuarios y con qué nombre o marca pública.

## Brand Commitments

El nombre es TrackFinance. No hay compromiso de color, tipografía ni modo claro u oscuro: el propietario autorizó que la alternativa parta de cero visualmente. La única restricción vinculante es conservar todas las secciones y acciones.

## Evidence on Hand

Datos financieros reales del propietario en la base de datos (privados, no deben copiarse al código ni a ejemplos). No existen testimonios, clientes, métricas de uso ni logotipo propio verificados: no inventarlos. Cualquier dato de ejemplo en maquetas o vistas previas debe etiquetarse como ejemplo.

## Product Principles

1. Toda cifra debe poder explicarse: su origen está a un toque (desglose de la tasación, aportaciones del DCA, qué entra en el neto del mes).
2. Lo estimado se muestra como estimado, con su fuente y su fecha, nunca con la misma autoridad que un saldo.
3. Un dato que falta o está desfasado se dice, no se oculta ni se rellena en silencio.
4. Apuntar un movimiento o una aportación tiene que costar segundos.
5. Es una herramienta que se mira a menudo: tranquila, legible y sin dramatismo con el dinero.

# [N4] Checklist de UI del panel web

Revisión general de la UI pedida en N4 (punto 2): estados de carga, vacío y error (Panel web §5), adaptación a laptop y tablet, y consistencia visual.

Revisado sobre `develop` (ec8f2f09) en tres tamaños: **1366×768** (laptop), **1024×768** (laptop chica / tablet horizontal) y **768×1024** (tablet vertical).

Leyenda: ✅ cumple · 🔧 corregido en N4 · ⚠️ pendiente (se indica a quién le toca)

## 1. Consistencia visual

| Punto | Estado | Detalle |
|---|---|---|
| Variables de color `--vc-*` | 🔧 | 53 usos de `--vc-text-muted`, `--vc-primary`, `--vc-border`, etc. no estaban definidos desde el cambio de tema (5df66dfc). Ahora son alias de la paleta actual en `index.css`. Efecto visible: el día de hoy del minicalendario era invisible (texto blanco sin fondo), la página activa de la paginación no se marcaba y los bordes de tablas y tarjetas no aparecían. |
| Mensajes de error | ⚠️ I1 (#80) | `DataTable` muestra el error en gris, igual que "sin resultados", y sin `role="alert"`. En la agenda y la ficha el error se ve en rojo (`vc-modal-error`). No se tocó porque #80 reescribe `DataTable`. |
| Minicalendario vs. agenda | ⚠️ inicio | El minicalendario empieza la semana el domingo; la agenda, el lunes. |

## 2. Laptop y tablet

| Punto | Estado | Detalle |
|---|---|---|
| Menú lateral | 🔧 | Hasta 1024 px parte colapsado (solo íconos) y deja el espacio al contenido. El botón sigue funcionando; al cruzar el corte se vuelve al valor por defecto. |
| Menú colapsado: accesibilidad | 🔧 | Los íconos tienen `title`/`aria-label` con su nombre; el botón dice "Expandir/Colapsar menú" y expone `aria-expanded`. |
| Encabezado de página | 🔧 | Las acciones (buscador, botones) bajan debajo del título en vez de apretarlo hasta una palabra por línea. |
| Inicio | 🔧 | Bajo 1100 px el calendario baja debajo de la tabla de citas (antes la tabla quedaba cortada a ~150 px). Las tarjetas de métricas se reacomodan solas. |
| Agenda: filtros | 🔧 | A 768 px el buscador se encogía hasta desaparecer; ahora va en su propia fila y los selectores se reparten el ancho. |
| Agenda: cabecera del calendario | 🔧 | Los controles pasan a la línea siguiente si no caben. |
| Clientes y mascotas | ✅ | Con el menú colapsado, la tabla se ve completa a 768 px. |
| Login | ✅ | Se ve bien en los tres tamaños. |
| Paginación | ⚠️ I1 (#80) | Dibuja un botón por página; con muchas páginas se desborda en tablet. |

## 3. Estados de carga, vacío y error (Panel web §5)

| Pantalla | Carga | Vacío | Error | Comentario |
|---|---|---|---|---|
| Inicio – métricas | ✅ | ✅ | ✅ | Datos de prueba (`mocks/`), sin endpoint real. |
| Inicio – citas del día | ✅ | ✅ | ✅ | Datos de prueba (`mocks/`). |
| Clientes | ✅ | ✅ | ⚠️ | Error en gris (ver §1). |
| Mascotas | ✅ | ✅ | ⚠️ | Error en gris (ver §1). |
| Ficha de mascota | ✅ | — | ✅ | |
| Agenda | ✅ | ✅ | ✅ | |
| Reportes, Historial, Configuración | — | — | — | Siguen como `PlaceholderPage` (L2, L3). |

## 4. Elementos que no hacen nada (avisar a cada responsable)

- **Inicio:** los botones "Exportar Reporte" y "+ Nuevo Registro" y los íconos de filtro/menú de "Citas del Día" no tienen acción.
- **Header:** el buscador global y la campana no hacen nada.
- **Agenda:** los filtros de veterinario y especialidad tienen opciones fijas (`v1`, `v2`, `esp1`…) que no salen de la API. Se pueden cargar con `GET /v1/catalog/vets` y `/v1/catalog/specialties` (G1, #57).

## 5. Pruebas de componentes (punto 1 de N4)

| Vista | Estado | Detalle |
|---|---|---|
| Reportes (L2) | ✅ L2 | `src/pages/reports/ReportsPage.test.tsx` (de L2, PR #103) ya cubre lo pedido: estados de vacío, error con reintento y éxito, filtros de fecha y veterinario, agrupación y acceso solo para admin. No se duplicó. |
| Historial clínico | ✅ FIX-N4 | `src/pages/clinical/ClinicalHistoryPage.test.tsx`: carga, línea de tiempo, filtro por tipo (con su vacío), carnet vacío con y sin permiso de registrar (BR-6) y error con reintento. La vista no tiene filtro por fecha, así que no se prueba. |
| Agenda | ✅ FIX-N4 | `AgendPage.test.tsx`: filtros y reserva telefónica con las opciones del catálogo. |

## 6. Bugs de QA de M1 (punto 3 de N4)

Detalle en `infra/docs/qa/defectos-m1.md`.

| Defecto | Estado |
|---|---|
| DEF-M1-007 (título oculto en citas de 30 min) | ✅ N4 |
| DEF-M1-002 punto 3 (estados es ↔ en) | ✅ N4 |
| DEF-M1-002 punto 1 (`GET /v1/scheduling/appointments`) | ✅ FIX-M1 (#141) |
| DEF-M1-002 punto 2 (IDs fijos en filtros y reserva) | ✅ FIX-N4 |
| DEF-M1-002 punto 2 (cuerpo de la reserva telefónica según `CreateCitaDto`) | ⚠️ Pendiente: requiere rediseñar el formulario (elegir mascota y bloque libre) |

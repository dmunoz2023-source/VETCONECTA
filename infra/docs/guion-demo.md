# Guion de la demo del panel web

Demo de unos **15 minutos** que recorre el flujo completo de la clínica, coordinada con la demo de la app móvil (Mobile K3).
La idea central es mostrar que **lo que se hace en el panel aparece en la app, y al revés**: los dos clientes comparten el mismo API.

**Estado de este guion:** cada paso se probó contra `develop` del 2 de diciembre de 2026 (con M1, M3, M5 y K3 integrados) levantando el sistema con el
[README](../../README.md). Los pasos que hoy **no funcionan** están marcados con **⚠ Requiere …** y traen una alternativa para
no quedarse sin demo. Los marcados con *(Requiere K1/K2/…)* dependen de una tarea que todavía no está integrada. Antes de la
demo, repasa [la lista de limitaciones conocidas](trazabilidad.md#1-matriz-fr--servicio--endpoint--pantalla) y quita las marcas de lo que ya esté resuelto.

## Antes de empezar (10 minutos antes)

1. Servicios, gateway y panel levantados **en ese orden** (ver el [README](../../README.md#instalación)) o apuntando al ambiente
   desplegado (M5, cuando exista).
2. Base de datos con el seed normal. Para repetir la demo desde cero: eliminar las seis bases y volver a ejecutar
   `node scripts/bootstrap-db.js` (no ejecutar los `00-tables.sql` a mano: ver el README). **Las horas libres del seed son
   «mañana» y «en dos días» respecto al día en que se cargó**; si la base es de otro día, recréala justo antes de la demo.
3. Dos ventanas del navegador: una con el panel como **recepción** y otra de incógnito para **veterinario**. La app móvil con
   el dueño `dueno1@vetconecta.cl`, en el emulador o en el teléfono.
4. Probar el login de las tres cuentas **antes** de la demo (con el correo o el RUT). Contraseña de todas: `Vetconecta2026!`. El login admite
   **5 intentos por minuto por IP**: no repitas sesiones en cadena durante la demo.
5. Tener abierto `http://localhost:3000/docs` (Swagger) con el token de cada rol en **Authorize**: varias escenas usan Swagger
   como alternativa.

| Persona | Cuenta | Dónde |
| --- | --- | --- |
| Recepción | `recepcion@vetconecta.cl` | Panel |
| Veterinario | `veterinario@vetconecta.cl` | Panel |
| Administrador | `admin@vetconecta.cl` | Panel |
| Dueño | `dueno1@vetconecta.cl` (mascotas Polo y Luna) | App móvil |

## Escenas

### 1. Ingreso y roles (2 min)

| Paso | Qué se hace | Qué se debe ver |
| --- | --- | --- |
| 1 | Entrar al panel como **recepción** | Menú lateral con los 7 ítems: Inicio, Clientes, Mascotas, Agenda, Reportes, Historial Clínico y Configuración (el menú es el mismo para todos los roles; Reportes, Historial y Configuración son pantallas provisionales) |
| 2 | Cerrar sesión y entrar como **veterinario** | Mismo menú; en Mascotas y en Clientes ya no aparece el botón para agregar una mascota |
| 3 | Como veterinario, abrir `/pets/nueva` | Redirección: las pantallas restringidas por rol son **crear mascota, editar mascota y registrar atención** (BR-14) |

**Mensaje:** el mismo login sirve para dueños y personal; lo que cambia es el rol dentro del token. La API además responde 403
si se salta la interfaz.

### 2. Alta de cliente y mascota (3 min) — recepción

| Paso | Qué se hace | Qué se debe ver |
| --- | --- | --- |
| 1 | Clientes → **Nuevo cliente** con un RUT nuevo | **⚠ Hoy responde 500**: `POST /v1/clients` falla porque la columna `user_id` es obligatoria y el panel no la envía. Alternativa: usar un cliente del seed (p. ej. el dueño de Polo y Luna) |
| 2 | Volver a crear un cliente con **un RUT que ya existe** (p. ej. `12.345.678-9`) | Error claro: el RUT ya está registrado (409). Sí funciona |
| 3 | En un cliente del seed, crear una mascota con fecha de nacimiento | La ficha muestra la **edad calculada**, no guardada (BR-2) |
| 4 | Buscar al cliente por RUT, nombre y teléfono | La búsqueda responde al instante |

**Cruce con la app:** la mascota creada en el paso 3 aparece en *Mis mascotas* del dueño al que se la asignó.

### 3. Agenda y reserva (3 min) — panel y Swagger

| Paso | Qué se hace | Qué se debe ver |
| --- | --- | --- |
| 1 | En la app, como `dueno1`, reservar una hora para Polo (o en Swagger: `GET /v1/scheduling/availability` y luego `POST /v1/scheduling/appointments` con una de esas horas) | La cita queda reservada. Sí funciona: el token del dueño ya trae `clientId` y la reserva acepta las horas que entrega la disponibilidad |
| 2 | **⚠ Requiere `GET /v1/scheduling/appointments`.** En el panel → **Agenda** | Hoy la agenda del panel responde 404 y queda vacía. **Alternativa:** en la app o en Swagger, `GET /v1/scheduling/appointments/me` con el token de `dueno1` muestra la cita recién reservada |
| 3 | En Swagger, repetir la reserva **de la misma hora** | La segunda reserva es rechazada con 409 y «Horario ya reservado»: una hora ocupada nunca se reserva dos veces (BR-5). Sí funciona |
| 4 | *(Requiere L1)* En **Configuración de agenda**, crear un bloqueo del veterinario para un día | El panel advierte de las citas afectadas. Alternativa: `POST /v1/scheduling/vets/{vetId}/blocks` en Swagger: responde el bloqueo y `affectedAppointments` |

### 4. Atención clínica (3 min) — veterinario

| Paso | Qué se hace | Qué se debe ver |
| --- | --- | --- |
| 1 | Como **veterinario**, abrir la ficha de una mascota → **Registrar evento** (el botón no aparece para recepción ni admin) | Formulario por pasos: tipo (consulta, vacuna o control), fecha de hoy por defecto, peso, observaciones y próximo control o vacuna. Los errores 400 y 403 de la API se muestran en pantalla (I2) |
| 2 | Registrar una consulta con peso, diagnóstico, próximo control y observaciones | El evento queda guardado con el veterinario del token (BR-3). **Usa una mascota creada desde la API o el panel**: el `petId` debe ser un UUID v4 y las del seed (Polo, Luna) no lo son, así que responden 400 |
| 3 | *(Requiere K1)* Agregar en *Tratamiento* un medicamento con dosis y frecuencia | La pauta queda asociada al evento; solo el veterinario puede definirla (BR-10) |
| 4 | Abrir el **historial** de la mascota | Carnet en línea de tiempo con filtro por tipo y el evento recién creado (I2); el gráfico de peso queda para L3. En Swagger: `GET /v1/clinical/pets/{petId}/history` y `.../carnet` (el carnet acepta `?page=&limit=`) |
| 5 | En la app, abrir el carnet de la mascota | **El evento aparece**, de solo lectura para el dueño (BR-6); la pauta genera los recordatorios en el teléfono *(K1)* |

### 5. Cierre de la cita y calificación (2 min)

| Paso | Qué se hace | Qué se debe ver |
| --- | --- | --- |
| 1 | **⚠ El panel envía un estado que la API rechaza.** El veterinario marca la cita como realizada | El panel envía `realizada` y la API solo acepta `completed` o `no_show`: responde 400. **Alternativa:** en Swagger, `PATCH /v1/scheduling/appointments/{id}/status` con `{ "status": "completed" }` |
| 2 | *(Requiere K2)* En la app, el dueño **califica** la atención (1 a 5 estrellas) | La calificación se guarda; calificar otra vez la misma cita es rechazado |
| 3 | *(Requiere L2)* Como **admin** → Reportes | El promedio y la distribución reflejan la calificación recién enviada |

### 6. Seguridad y contrato (2 min)

| Paso | Qué se hace | Qué se debe ver |
| --- | --- | --- |
| 1 | En Swagger, con el token de `dueno1`, probar `GET /v1/pets/33333333-3333-3333-3333-333333333334` (Misu, de `dueno2`) | 403: un dueño no puede ver lo de otro cambiando el id (BR-8). Sí funciona |
| 2 | Mostrar el contrato en `/docs` | Todos los endpoints públicos, cada uno con sus roles, un ejemplo de respuesta y sus códigos de error |
| 3 | *(Requiere K4)* Como admin, abrir la auditoría | Cada acción crítica deja usuario, fecha y hora (BR-9) |

## Si algo falla durante la demo

* **Un servicio no responde:** mostrar que los demás siguen funcionando (un fallo aislado no tumba el sistema, NFR-2) y reiniciarlo.
* **`/docs` aparece vacío:** el gateway se levantó antes que los servicios; reiniciarlo.
* **Una pantalla todavía no está integrada:** pasar a la escena siguiente y mostrar el endpoint equivalente en Swagger.
* **El login responde 429 «Too Many Requests»:** pasaron 5 intentos en un minuto desde la misma IP; esperar un minuto.
* **La reserva responde 404 «no tiene un bloque disponible»:** la hora no es una de las que entrega `GET /v1/scheduling/availability`;
  pedir la disponibilidad de nuevo y usar una de esas horas.
* **La reserva falla por «hora ya pasó»:** elegir un bloque futuro.
* Tener a mano la grabación de la demo anterior como respaldo.

## Checklist de la tarea

- [ ] Las tres cuentas del panel y la del dueño inician sesión.
- [ ] Datos en estado inicial (bases recreadas con `scripts/bootstrap-db.js`).
- [ ] Escenas 3 a 5 ensayadas **junto con el equipo Mobile** (la reserva y la calificación cruzan ambas aplicaciones).
- [ ] Cada paso con **⚠** o *(Requiere …)* se ensaya con su alternativa, o sin ella si esa tarea ya está integrada.

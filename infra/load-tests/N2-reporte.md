# N2 — Pruebas de carga básicas (NFR-1)

Herramienta: k6 v2.4.0 · Script: `infra/load-tests/n2-carga.js`
Ambiente: desplegado (`https://api-vetconecta.inf.uct.cl`) · Fecha: 2026-12-02
Carga: 50 VUs durante 2 minutos por escenario.
Evidencia cruda: `resultados-n2-lecturas.json` (segunda corrida de lecturas).

## Resultados

| Escenario | Peticiones | p95 | Promedio | Máx | Error | Umbral (p95 < 2 s, error < 1 %) |
|---|---|---|---|---|---|---|
| GET carnet | 5 762 | 53,8 ms | 44,4 ms | 10,26 s | 0,01 % (1 falla) | Cumple |
| GET disponibilidad | 5 689 | 85,6 ms | 58,3 ms | 1,15 s | 0,00 % | Cumple |
| POST login | 3 441 | 817 ms | 756 ms | 4,76 s | 0,00 % | Cumple |
| POST /appointments concurrente (5 bloques × 50 VUs) | 250 | n/a | n/a | n/a | 250 × 404 | **No verificado** |

Checks de las lecturas: 99,99 % (14 891 de 14 892).
Primera corrida (no guardada): 100 % de checks y 0 errores; p95 carnet 52,4 ms,
disponibilidad 89,8 ms, login 828 ms. Las métricas son consistentes entre corridas.

## Doble reserva (BR-5): no verificada bajo carga

Las 250 peticiones concurrentes (5 bloques × 50 VUs) respondieron
404 "El veterinario no tiene un bloque disponible a esa hora".
Un sondeo con una sola reserva dio el mismo 404 con ambos formatos de hora
(`-03:00` y UTC), aunque `GET /availability` listaba 76 bloques libres.
Hubo 0 reservas creadas y 0 dobles reservas, pero la protección de concurrencia
no llegó a ejercitarse. Causa: DEF-M1-005 (`POST /appointments` no ve los
bloques que lista `GET /availability`).
Ejemplo de requestId para los logs: `2fb500ed9848025f4d9103f65d5273ab`.

**Pendiente:** al corregir DEF-M1-005, repetir:
1. `k6 run -e TEST_PASSWORD=... -e SETUP_ONLY=1 -e PROBE=1 infra/load-tests/n2-carga.js` (esperado: 201)
2. `k6 run -e TEST_PASSWORD=... -e ONLY=race infra/load-tests/n2-carga.js`
   (esperado por bloque: 1 × 201 y 49 × 409; `booking_unexpected` = 0)

## Cuellos de botella y hallazgos

- Login es el endpoint más lento (p95 ~820 ms, ~15× carnet), coherente con el costo de bcrypt. Máximo observado: 4,76–5,27 s (cola larga puntual).
- En la segunda corrida una petición de carnet tardó 10,26 s y falló el check (1 de 5 762; 0,01 %). No afecta el p95 ni el umbral de error, pero indica una cola larga esporádica que conviene investigar.
- Disponibilidad tuvo picos aislados (~1,2 s) que no afectan el p95.
- `GET /health` responde 401 (exige JWT), lo que dificulta el monitoreo.
- DEF-M1-005 impide validar BR-5 en carga: es el principal riesgo abierto.

## Limitaciones

- El login se ejercitó con solo 5 usuarios, menos realista que una carga distribuida.
- Los escenarios corrieron desde un solo equipo cliente.

# Evidencias de Ejecución QA — M1

Este directorio contiene las evidencias reales capturadas durante la ejecución end-to-end contra el ambiente desplegado en **Kubero UCT** (`https://vetconecta.inf.uct.cl` y `https://api-vetconecta.inf.uct.cl`).

## Archivos de Evidencia

| Archivo | Descripción |
|---|---|
| [`resultados-despliegue.json`](resultados-despliegue.json) | Reporte estructurado de la corrida E2E (`executedAt`, Swagger desplegado, resumen y estado/latencia por UC-01..UC-14). |
| [`evidencia-01-login-panel.png`](evidencia-01-login-panel.png) | Panel de Control tras validar rechazo a rol `owner` (`BR-14`) e iniciar sesión real como `recepcion@vetconecta.cl`. |
| [`evidencia-02-clientes-panel.png`](evidencia-02-clientes-panel.png) | Directorio de Clientes en Kubero listando los clientes seed (`Owner One`..`Owner Five`). |
| [`evidencia-03-crear-mascota-ficha.png`](evidencia-03-crear-mascota-ficha.png) | Ficha de paciente temporal `QA-M1-Firulais-4235` recién creada en el Panel Web (con edad calculada `BR-2`) y verificada en `GET /v1/clients/me/pets` (luego dada de baja por `admin`). |
| [`evidencia-04-agenda-panel.png`](evidencia-04-agenda-panel.png) | Pantalla `/agend` en Kubero evidenciando el `404` de `GET /v1/scheduling/appointments` (`DEF-M1-002`). |

## Cómo Reproducir las Pruebas

### 1. Flujos críticos locales del panel web (Playwright + API mock stateful)
```bash
npm run test:e2e --workspace=frontend
```

### 2. Pruebas unitarias e integración Vitest + MSW
```bash
npm run test --workspace=frontend
```

### 3. Suite End-to-End contra el ambiente desplegado en Kubero
```powershell
# PowerShell
$env:E2E_PASSWORD='<SEED_PASSWORD>'
npm run test:e2e:deployed --workspace=frontend
```

### 4. Smoke test del ambiente desplegado
```powershell
$env:SMOKE_PASSWORD='<SEED_PASSWORD>'
node scripts/smoke-test.js https://api-vetconecta.inf.uct.cl https://vetconecta.inf.uct.cl
```

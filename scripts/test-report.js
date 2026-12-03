#!/usr/bin/env node
/**
 * [N1] Genera el reporte final de pruebas (HTML) a partir de la cobertura y los resultados que dejan
 * los `test:cov` de cada servicio.
 *
 *   npm run test:cov --workspaces --if-present     # genera coverage/ en cada servicio y en el panel
 *   node scripts/test-report.js                    # escribe infra/docs/qa/reporte-final-tests.html
 *
 * El HTML no usa recursos externos y se puede imprimir a PDF desde el navegador (Ctrl+P).
 */
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'infra', 'docs', 'qa', 'reporte-final-tests.html');
const TARGET = 70;

const BACKEND = [
  ['api-gateway', 'API Gateway'],
  ['auth-service', 'Auth'],
  ['clients-pets-service', 'Clientes y mascotas'],
  ['clinical-records-service', 'Registros clínicos'],
  ['scheduling-service', 'Agenda y citas'],
  ['notifications-service', 'Notificaciones'],
  ['clinic-catalog-service', 'Catálogo de la clínica'],
];

/**
 * Módulos del Sprint 3 (K1 a K4). `files` elige el código donde vive cada módulo (la cobertura es por archivo, no
 * por método); `cases` elige los casos de prueba por ruta del spec o por el nombre del caso.
 */
const SPRINT3 = [
  {
    id: 'K1',
    name: 'Pauta de tratamiento',
    files: /clinical-event\.(service|repository)\.ts$|treatment/i,
    cases: /treatment|tratamiento|pauta|clinical-event/i,
  },
  { id: 'K2', name: 'Calificaciones', files: /rating|calific/i, cases: /rating|calific/i },
  {
    id: 'K3',
    name: 'Perfil del dueño',
    files: /clients\.(service|controller)\.ts$|update-client-profile/i,
    cases: /profile|perfil|BR-15|clients\.service/i,
  },
  {
    id: 'K4',
    name: 'Auditoría',
    files: /audit-log\.repository|clinical-event\.repository\.ts$/i,
    cases: /audit|auditor|clinical-event\.repository/i,
  },
];

const readJson = (file) => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null);
const norm = (p) => p.replace(/\\/g, '/');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const pct = (n) => (Number.isFinite(n) ? n : 0);
const fmt = (n) => `${pct(n).toFixed(1)} %`;

/** Nombre del módulo según la ruta relativa al servicio: src/modules/<m>/..., src/<carpeta>/..., test/... */
function moduleOf(relPath) {
  const p = norm(relPath);
  let m = /src\/modules\/([^/]+)\//.exec(p);
  if (m) return m[1];
  m = /src\/([^/]+)\//.exec(p);
  if (m) return m[1];
  if (/^test\//.test(p)) return 'pruebas de integración / e2e';
  return 'raíz';
}

function loadService(dir, label, kind) {
  const base = path.join(ROOT, 'apps', kind === 'backend' ? 'backend' : '', dir);
  const cov = readJson(path.join(base, 'coverage', 'coverage-summary.json'));
  const res = readJson(path.join(base, 'coverage', 'test-results.json'));
  if (!cov || !res) return { dir, label, missing: true };

  // --- cobertura por archivo y por módulo
  const files = [];
  const modules = {};
  for (const [file, v] of Object.entries(cov)) {
    if (file === 'total') continue;
    const rel = norm(path.relative(base, file));
    const entry = { rel, lines: v.lines, statements: v.statements, branches: v.branches, functions: v.functions };
    files.push(entry);
    const m = (modules[moduleOf(rel)] ??= { name: moduleOf(rel), lines: { total: 0, covered: 0 }, files: 0, tests: [] });
    m.lines.total += v.lines.total;
    m.lines.covered += v.lines.covered;
    m.files += 1;
  }

  // --- casos ejecutados (jest: testResults[].assertionResults; vitest: igual)
  const cases = [];
  for (const suite of res.testResults ?? []) {
    const rel = norm(path.relative(base, suite.name ?? suite.testFilePath ?? ''));
    for (const a of suite.assertionResults ?? suite.tests ?? []) {
      cases.push({
        file: rel,
        title: a.fullName ?? [...(a.ancestorTitles ?? []), a.title].join(' '),
        status: a.status,
      });
    }
  }
  for (const c of cases) {
    // el módulo de un caso: por la ruta del spec, o por el archivo de código que prueba (mismo nombre sin .spec)
    const guess = moduleOf(c.file);
    const m = (modules[guess] ??= { name: guess, lines: { total: 0, covered: 0 }, files: 0, tests: [] });
    m.tests.push(c);
  }

  const count = (status) => cases.filter((c) => c.status === status).length;
  return {
    dir,
    label,
    total: cov.total,
    files,
    modules: Object.values(modules).sort((a, b) => a.name.localeCompare(b.name)),
    cases,
    passed: count('passed'),
    failed: count('failed'),
    skipped: count('pending') + count('skipped') + count('todo'),
    suites: res.numTotalTestSuites ?? new Set(cases.map((c) => c.file)).size,
  };
}

const services = BACKEND.map(([dir, label]) => loadService(dir, label, 'backend'));
const frontend = loadService('frontend', 'Panel web (React + Vite)', 'frontend');

function sprint3Rows() {
  return SPRINT3.map((area) => {
    let covered = 0;
    let total = 0;
    const files = [];
    let tests = 0;
    let failed = 0;
    for (const s of services.filter((x) => !x.missing)) {
      for (const f of s.files) {
        if (area.files.test(f.rel)) {
          covered += f.lines.covered;
          total += f.lines.total;
          files.push(`${s.dir}/${f.rel.replace(/^src\//, '')}`);
        }
      }
      for (const c of s.cases) {
        if (area.cases.test(c.file) || area.cases.test(c.title)) {
          tests += 1;
          if (c.status === 'failed') failed += 1;
        }
      }
    }
    return { ...area, covered, total, files, tests, failed, pct: total ? (covered / total) * 100 : null };
  });
}

function commitInfo() {
  try {
    const sha = execSync('git rev-parse --short HEAD', { cwd: ROOT }).toString().trim();
    const branch = execSync('git rev-parse --abbrev-ref HEAD', { cwd: ROOT }).toString().trim();
    return `${branch} @ ${sha}`;
  } catch {
    return 'sin información de git';
  }
}

const badge = (value, target = TARGET) =>
  `<span class="badge ${value >= target ? 'ok' : 'bad'}">${value >= target ? 'cumple' : 'bajo la meta'}</span>`;

function serviceSection(s) {
  if (s.missing) return `<section><h3>${esc(s.label)}</h3><p class="warn">Sin datos: falta <code>coverage/</code>. Ejecute <code>npm run test:cov</code>.</p></section>`;
  const mods = s.modules
    .map((m) => {
      const lp = m.lines.total ? (m.lines.covered / m.lines.total) * 100 : null;
      const failed = m.tests.filter((t) => t.status === 'failed').length;
      return `<tr><td>${esc(m.name)}</td><td class="n">${m.files}</td><td class="n">${m.tests.length}</td><td class="n">${failed}</td><td class="n">${lp === null ? '—' : fmt(lp)}</td></tr>`;
    })
    .join('');
  const detail = s.modules
    .filter((m) => m.tests.length)
    .map(
      (m) =>
        `<details><summary>${esc(m.name)} — ${m.tests.length} casos</summary><ul>${m.tests
          .map((t) => `<li class="${t.status}"><span class="st">${t.status === 'passed' ? '✓' : t.status === 'failed' ? '✗' : '○'}</span> ${esc(t.title)} <small>${esc(t.file)}</small></li>`)
          .join('')}</ul></details>`,
    )
    .join('');
  const t = s.total;
  return `<section>
  <h3>${esc(s.label)} <small><code>${esc(s.dir)}</code></small> ${badge(t.lines.pct)}</h3>
  <p class="kpis"><b>${s.passed + s.failed + s.skipped}</b> casos en <b>${s.suites}</b> archivos · <span class="ok-t">${s.passed} pasan</span> · <span class="${s.failed ? 'bad-t' : ''}">${s.failed} fallan</span> · ${s.skipped} omitidos
  · líneas <b>${fmt(t.lines.pct)}</b> · sentencias ${fmt(t.statements.pct)} · ramas ${fmt(t.branches.pct)} · funciones ${fmt(t.functions.pct)}</p>
  <table><thead><tr><th>Módulo</th><th>Archivos medidos</th><th>Casos</th><th>Fallan</th><th>Cobertura de líneas</th></tr></thead><tbody>${mods}</tbody></table>
  ${detail}
</section>`;
}

const ok = services.filter((s) => !s.missing);
const sum = (f) => ok.reduce((a, s) => a + f(s), 0);
const backendLines = ok.length
  ? (sum((s) => s.total.lines.covered) / sum((s) => s.total.lines.total)) * 100
  : 0;
const s3 = sprint3Rows();
const date = new Date().toLocaleString('es-CL', { dateStyle: 'long', timeStyle: 'short' });

const summaryRows = services
  .map((s) =>
    s.missing
      ? `<tr><td>${esc(s.label)}</td><td colspan="7" class="warn">sin datos</td></tr>`
      : `<tr><td>${esc(s.label)}</td><td class="n">${s.passed + s.failed + s.skipped}</td><td class="n">${s.passed}</td><td class="n">${s.failed}</td><td class="n">${fmt(s.total.lines.pct)}</td><td class="n">${fmt(s.total.statements.pct)}</td><td class="n">${fmt(s.total.branches.pct)}</td><td>${badge(s.total.lines.pct)}</td></tr>`,
  )
  .join('');

const s3Rows = s3
  .map(
    (a) =>
      `<tr><td><b>${a.id}</b></td><td>${esc(a.name)}</td><td class="n">${a.files.length}</td><td class="n">${a.tests}</td><td class="n">${a.failed}</td><td class="n">${a.pct === null ? '—' : fmt(a.pct)}</td><td>${a.pct === null ? '<span class="badge bad">sin código ubicado</span>' : badge(a.pct)}</td></tr>`,
  )
  .join('');

const html = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Reporte final de pruebas — VetConecta</title>
<style>
  :root { --bg:#fff; --fg:#1b1b24; --muted:#5d5d6e; --line:#dcdce6; --card:#f6f6fa; --ok:#12805c; --bad:#b3261e; --accent:#6a1b9a; }
  @media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { --bg:#16161d; --fg:#ececf3; --muted:#a0a0b4; --line:#34344a; --card:#1f1f2b; --ok:#4ccf9f; --bad:#ff8a80; --accent:#c792ea; } }
  body { margin:0; background:var(--bg); color:var(--fg); font:15px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; }
  main { max-width: 1040px; margin: 0 auto; padding: 24px 16px 64px; }
  h1 { font-size: 26px; margin: 0 0 4px; } h2 { margin-top: 36px; border-bottom: 2px solid var(--accent); padding-bottom: 4px; } h3 { margin: 28px 0 6px; }
  p.meta, small { color: var(--muted); }
  table { border-collapse: collapse; width: 100%; margin: 10px 0; font-size: 14px; display: block; overflow-x: auto; }
  th, td { border: 1px solid var(--line); padding: 6px 10px; text-align: left; } th { background: var(--card); } td.n { text-align: right; font-variant-numeric: tabular-nums; }
  .badge { font-size: 12px; padding: 2px 8px; border-radius: 99px; color: #fff; white-space: nowrap; } .badge.ok { background: var(--ok); } .badge.bad { background: var(--bad); }
  .ok-t { color: var(--ok); } .bad-t { color: var(--bad); font-weight: 700; } .warn { color: var(--bad); }
  .cards { display:grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 12px; margin: 16px 0; }
  .card { background: var(--card); border: 1px solid var(--line); border-radius: 10px; padding: 12px 14px; } .card b { display:block; font-size: 24px; }
  details { margin: 4px 0; } summary { cursor: pointer; } ul { list-style: none; padding-left: 8px; margin: 4px 0; } li { padding: 1px 0; font-size: 13px; }
  li .st { display:inline-block; width: 1.2em; } li.passed .st { color: var(--ok); } li.failed .st { color: var(--bad); } li small { margin-left: 6px; }
  code { background: var(--card); padding: 1px 5px; border-radius: 4px; font-size: 13px; }
  @media print { details { display: block; } details > summary { font-weight: 600; } details ul { display: block; } main { max-width: none; } }
</style></head>
<body><main>
<h1>Reporte final de pruebas — VetConecta</h1>
<p class="meta">Tarea N1 · generado el ${esc(date)} · rama <code>${esc(commitInfo())}</code> · meta de cobertura: <b>${TARGET} %</b> de líneas en cada servicio del backend</p>

<div class="cards">
  <div class="card">Casos del backend<b>${sum((s) => s.passed + s.failed + s.skipped)}</b>${sum((s) => s.failed)} fallan</div>
  <div class="card">Cobertura de líneas del backend<b>${fmt(backendLines)}</b>${badge(backendLines)}</div>
  <div class="card">Servicios que cumplen la meta<b>${ok.filter((s) => s.total.lines.pct >= TARGET).length} de ${services.length}</b></div>
  <div class="card">Casos del panel web<b>${frontend.missing ? '—' : frontend.passed + frontend.failed + frontend.skipped}</b>${frontend.missing ? '' : fmt(frontend.total.lines.pct) + ' de líneas'}</div>
</div>

<h2>1. Resumen por servicio</h2>
<table><thead><tr><th>Servicio</th><th>Casos</th><th>Pasan</th><th>Fallan</th><th>Líneas</th><th>Sentencias</th><th>Ramas</th><th>Meta ${TARGET} %</th></tr></thead><tbody>${summaryRows}</tbody></table>
<p><small>Se miden todos los <code>.ts</code> de <code>src</code> salvo pruebas, <code>main.ts</code>, módulos de Nest, entidades, DTO y ejemplos de Swagger (código declarativo, sin lógica). La meta se evalúa sobre líneas y sentencias, con umbral global en cada <code>jest</code>: si baja del ${TARGET} %, <code>npm run test:cov</code> falla.</small></p>

<h2>2. Módulos del Sprint 3</h2>
<table><thead><tr><th>Tarea</th><th>Módulo</th><th>Archivos</th><th>Casos</th><th>Fallan</th><th>Cobertura de líneas</th><th>Meta ${TARGET} %</th></tr></thead><tbody>${s3Rows}</tbody></table>
<p><small>Un archivo o caso se asigna al módulo si su ruta o el nombre del caso coincide con el criterio de la tarea (tratamiento, calificación, perfil, auditoría). La cobertura es la de los archivos que coinciden por ruta; las pruebas de integración (<code>test/*.e2e-spec.ts</code>) requieren PostgreSQL y no entran en esta medición.</small></p>

<h2>3. Detalle por servicio y módulo</h2>
${services.map(serviceSection).join('\n')}

<h2>4. Panel web</h2>
${
  frontend.missing
    ? '<p class="warn">Sin datos: ejecute <code>npm run test:cov -w apps/frontend</code>.</p>'
    : `<p class="kpis"><b>${frontend.passed + frontend.failed}</b> casos · ${frontend.passed} pasan · ${frontend.failed} fallan · líneas <b>${fmt(frontend.total.lines.pct)}</b> · sentencias ${fmt(frontend.total.statements.pct)} · ramas ${fmt(frontend.total.branches.pct)} · funciones ${fmt(frontend.total.functions.pct)}</p>
<p><small>N1 pide configurar el reporte de cobertura del panel; la meta del ${TARGET} % es para los servicios del backend, así que aquí se informa el valor sin umbral.</small></p>
${frontend.modules.length ? `<table><thead><tr><th>Carpeta</th><th>Archivos medidos</th><th>Casos</th><th>Cobertura de líneas</th></tr></thead><tbody>${frontend.modules.map((m) => `<tr><td>${esc(m.name)}</td><td class="n">${m.files}</td><td class="n">${m.tests.length}</td><td class="n">${m.lines.total ? fmt((m.lines.covered / m.lines.total) * 100) : '—'}</td></tr>`).join('')}</tbody></table>` : ''}`
}

<h2>5. Cómo reproducir</h2>
<pre><code>npm ci
npm run test:cov --workspaces --if-present   # cobertura y resultados de cada servicio y del panel
npm run test:report                           # regenera este archivo</code></pre>
</main></body></html>
`;

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, html);
console.log(`Reporte escrito en ${norm(path.relative(ROOT, OUT))}`);
console.log(`Backend: ${fmt(backendLines)} de líneas | servicios sobre ${TARGET} %: ${ok.filter((s) => s.total.lines.pct >= TARGET).length}/${services.length}`);
for (const a of s3) console.log(`  ${a.id} ${a.name}: ${a.pct === null ? 'sin código ubicado' : fmt(a.pct)} (${a.files.length} archivos, ${a.tests} casos)`);

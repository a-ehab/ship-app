// Copies one run's Playwright HTML report (with every test's video) into a
// checkout of the public reports site, and rebuilds that folder's index page.
//
// Usage: node scripts/publish-report.mjs <site-root> <run-id>
// Env:   EVENT PR_NUMBER PR_TITLE PR_URL HEAD_REF SHA RUN_URL
// Writes <site-root>/ship-app-e2e/runs/<run-id>/ (the HTML report + meta.json)
// and <site-root>/ship-app-e2e/index.html. Keeps the newest KEEP runs.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { readResults, verdict, secs } from './results.mjs';

const [siteRoot = 'site', runId = 'local'] = process.argv.slice(2);
const KEEP = 30;
const env = process.env;
const root = path.join(siteRoot, 'ship-app-e2e');
const runsRoot = path.join(root, 'runs');
const runDir = path.join(runsRoot, runId);

if (!existsSync('playwright-report/index.html')) {
  console.error('::error::playwright-report/index.html not found, nothing to publish.');
  process.exit(1);
}
rmSync(runDir, { recursive: true, force: true });
mkdirSync(runDir, { recursive: true });
cpSync('playwright-report', runDir, { recursive: true });

const summary = readResults('reports/results.json');
writeFileSync(
  path.join(runDir, 'meta.json'),
  JSON.stringify(
    {
      runId,
      startedAt: summary?.startedAt ?? new Date().toISOString(),
      verdict: verdict(summary),
      total: summary?.total ?? 0,
      passed: (summary?.passed ?? 0) + (summary?.flaky ?? 0),
      durationMs: summary?.durationMs ?? 0,
      event: env.EVENT ?? 'manual',
      pr: env.PR_NUMBER ? { number: env.PR_NUMBER, title: env.PR_TITLE, url: env.PR_URL } : null,
      ref: env.HEAD_REF ?? '',
      sha: env.SHA ?? '',
      runUrl: env.RUN_URL ?? '',
    },
    null,
    2,
  ),
);

// Keep only the newest runs.
const metas = readdirSync(runsRoot)
  .filter((d) => existsSync(path.join(runsRoot, d, 'meta.json')))
  .map((d) => JSON.parse(readFileSync(path.join(runsRoot, d, 'meta.json'), 'utf8')))
  .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
for (const old of metas.slice(KEEP)) rmSync(path.join(runsRoot, old.runId), { recursive: true, force: true });

const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const cairo = (d) => new Date(d).toLocaleString('en-GB', { timeZone: 'Africa/Cairo', dateStyle: 'medium', timeStyle: 'short' });
const rows = metas
  .slice(0, KEEP)
  .map((m) => {
    const what = m.pr ? `<a href="${esc(m.pr.url)}">PR #${esc(m.pr.number)}</a> ${esc(m.pr.title)}` : `${esc(m.event)} · ${esc(m.ref)}`;
    return `<tr><td><a href="runs/${esc(m.runId)}/">${esc(cairo(m.startedAt))}</a></td><td><span class="badge ${esc(m.verdict)}">${m.passed}/${m.total} passed</span></td><td>${what}</td><td>${esc(secs(m.durationMs))}</td><td><a href="${esc(m.runUrl)}">run</a></td></tr>`;
  })
  .join('\n');

writeFileSync(
  path.join(root, 'index.html'),
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>ShipTest E2E runs (ship-app)</title>
<style>body{font:15px system-ui,sans-serif;max-width:1000px;margin:2rem auto;padding:0 1rem;color:#1f2328}
table{border-collapse:collapse;width:100%}td,th{padding:.5rem;border-bottom:1px solid #d0d7de;text-align:left}
.badge{padding:.15rem .5rem;border-radius:1rem;font-weight:600}.passed{background:#dafbe1;color:#116329}
.failed{background:#ffebe9;color:#a40e26}.broken{background:#fff8c5;color:#7d4e00}.muted{color:#656d76}</style></head><body>
<h1>ShipTest E2E runs</h1>
<p class="muted">Playwright happy-path suite of <a href="https://github.com/a-ehab/ship-app">a-ehab/ship-app</a>, run on every pull request and push to main.
Newest first, latest ${KEEP} runs, Cairo time. Click a date to open the full report with a video of every test.</p>
<table><thead><tr><th>When</th><th>Result</th><th>What</th><th>Duration</th><th>CI</th></tr></thead><tbody>
${rows}
</tbody></table></body></html>
`,
);
console.log(`Published ${runDir} (${metas.length} runs listed).`);

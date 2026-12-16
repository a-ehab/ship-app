// Reads Playwright's JSON report and turns it into a simple summary that the
// Slack message and the published report index both use.
// Plain Node (no packages), so it works even if `npm ci` failed.
import { readFileSync } from 'node:fs';

const stripColors = (s = '') => s.replace(/\u001b\[[0-9;]*m/g, '');

const areaOf = (file = '') => {
  const parts = file.split(/[\\/]/);
  const dir = parts.length > 1 ? parts[0] : '';
  return dir ? dir[0].toUpperCase() + dir.slice(1) : 'Other';
};

/** Returns null when the file is missing (the run broke before Playwright finished). */
export function readResults(file) {
  let report;
  try {
    report = JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }

  const tests = [];
  const walk = (suite, parents = []) => {
    for (const spec of suite.specs ?? []) {
      for (const t of spec.tests ?? []) {
        const last = t.results?.at(-1) ?? {};
        const status = t.status === 'flaky' ? 'flaky' : t.status === 'skipped' ? 'skipped' : last.status ?? 'skipped';
        const [id, ...rest] = spec.title.split(' ');
        const err = stripColors(last.error?.message ?? '')
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean);
        tests.push({
          id,
          title: rest.join(' '),
          // Area = the test's folder under tests/ (auth, shipments), e.g. "Auth".
          area: areaOf(spec.file),
          feature: parents[0] ?? '',
          file: spec.file,
          line: spec.line,
          tags: spec.tags ?? [],
          status: status === 'timedOut' || status === 'interrupted' ? 'failed' : status,
          retries: Math.max(0, (t.results?.length ?? 1) - 1),
          duration: (t.results ?? []).reduce((a, r) => a + (r.duration ?? 0), 0),
          error: err.slice(0, 3).join(' '),
        });
      }
    }
    for (const child of suite.suites ?? []) walk(child, child.title && !child.title.endsWith('.ts') ? [...parents, child.title] : parents);
  };
  for (const s of report.suites ?? []) walk(s);

  const count = (st) => tests.filter((t) => t.status === st).length;
  return {
    tests,
    total: tests.length,
    passed: count('passed'),
    failed: count('failed'),
    flaky: count('flaky'),
    skipped: count('skipped'),
    durationMs: report.stats?.duration ?? 0,
    startedAt: report.stats?.startTime ?? new Date().toISOString(),
  };
}

/** Overall verdict: 'passed' | 'failed' | 'broken' (no results). */
export function verdict(summary) {
  if (!summary || summary.total === 0) return 'broken';
  return summary.failed > 0 ? 'failed' : 'passed';
}

const secs = (ms) => (ms >= 60_000 ? `${Math.floor(ms / 60_000)}m ${Math.round((ms % 60_000) / 1000)}s` : `${Math.round(ms / 1000)}s`);
export { secs };

/**
 * The couple of plain-English lines that explain the run to a human:
 * what happened, what it means for the PR, and what to do next.
 */
export function explain(summary, { failedStep } = {}) {
  const v = verdict(summary);
  if (v === 'broken') {
    return (
      `:warning: *The tests did not run.* The job stopped${failedStep ? ` at "${failedStep}"` : ''} before Playwright could report results, ` +
      `so this change is *not verified*.\nOpen the GitHub run log to see the setup error, fix it and push again.`
    );
  }
  const { total, passed, failed, flaky, skipped, durationMs, tests } = summary;
  if (v === 'passed') {
    const flakyNote = flaky
      ? ` ${flaky} test${flaky > 1 ? 's' : ''} only passed on a retry (flaky: ${tests.filter((t) => t.status === 'flaky').map((t) => t.id).join(', ')}), worth a look.`
      : '';
    return (
      `:large_green_circle: *All ${passed + flaky} of ${total} happy-path journeys passed* in ${secs(durationMs)}` +
      `${skipped ? ` (${skipped} skipped)` : ''}. Register, log in/out and the shipment flows still work with this change.${flakyNote}\n` +
      `Safe to review and merge from a test point of view.`
    );
  }
  const failing = tests.filter((t) => t.status === 'failed');
  const areas = [...new Set(failing.map((t) => t.feature || t.area).filter(Boolean))];
  const first = failing[0];
  return (
    `:red_circle: *${failed} of ${total} journeys failed* (${failing.map((t) => t.id).join(', ')})` +
    `${areas.length ? ` in ${areas.join(' and ')}` : ''}; ${passed + flaky} passed.\n` +
    `First failure, ${first.id}: \`${first.error.slice(0, 180) || 'see report'}\`. ` +
    `Watch its video in the report, then fix the app or the test *before merging*.`
  );
}

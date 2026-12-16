// Posts the E2E run to Slack: a short status explanation, the numbers,
// a record of every test, and links to the full report, the PR and the run.
//
// Usage: node scripts/slack-report.mjs <results.json>
// Env:   SLACK_WEBHOOK_URL (required)   REPORT_URL  RUN_URL
//        EVENT (pull_request | push | workflow_dispatch)  PR_NUMBER PR_TITLE PR_URL PR_AUTHOR
//        HEAD_REF BASE_REF  SHA  COMMIT_URL  FAILED_STEP
//        DRY_RUN=1 prints the message instead of sending it.
import { readResults, verdict, explain, secs } from './results.mjs';

const env = process.env;
const summary = readResults(process.argv[2] ?? 'reports/results.json');
const v = verdict(summary);

const ICON = { passed: ':white_check_mark:', failed: ':x:', flaky: ':large_yellow_circle:', skipped: ':fast_forward:' };
const link = (url, text) => (url ? `<${url}|${text}>` : text);
const cairo = new Date().toLocaleString('en-GB', { timeZone: 'Africa/Cairo', dateStyle: 'medium', timeStyle: 'short' });

const isPr = env.EVENT === 'pull_request';
const what = isPr
  ? `PR #${env.PR_NUMBER}: ${env.PR_TITLE ?? ''}`
  : env.EVENT === 'push'
    ? `push to ${env.HEAD_REF ?? 'main'}`
    : 'manual run';
const headline = { passed: 'PASSED', failed: 'FAILED', broken: 'DID NOT RUN' }[v];
const emoji = { passed: '✅', failed: '❌', broken: '⚠️' }[v];

const blocks = [
  { type: 'header', text: { type: 'plain_text', text: `${emoji} ShipTest E2E ${headline} – ${what}`.slice(0, 150) } },
  {
    type: 'context',
    elements: [
      {
        type: 'mrkdwn',
        text: [
          isPr ? link(env.PR_URL, `PR #${env.PR_NUMBER}`) : null,
          env.PR_AUTHOR ? `by *${env.PR_AUTHOR}*` : null,
          env.HEAD_REF ? `\`${env.HEAD_REF}\`${env.BASE_REF ? ` → \`${env.BASE_REF}\`` : ''}` : null,
          env.SHA ? link(env.COMMIT_URL, `commit ${env.SHA.slice(0, 7)}`) : null,
          `${cairo} (Cairo)`,
        ]
          .filter(Boolean)
          .join('  •  '),
      },
    ],
  },
  // The "status in a couple of lines" section.
  { type: 'section', text: { type: 'mrkdwn', text: `*Status*\n${explain(summary, { failedStep: env.FAILED_STEP })}` } },
];

if (summary) {
  blocks.push({
    type: 'section',
    fields: [
      { type: 'mrkdwn', text: `*Total*\n${summary.total}` },
      { type: 'mrkdwn', text: `*Passed*\n${summary.passed}` },
      { type: 'mrkdwn', text: `*Failed*\n${summary.failed}` },
      { type: 'mrkdwn', text: `*Flaky*\n${summary.flaky}` },
      { type: 'mrkdwn', text: `*Skipped*\n${summary.skipped}` },
      { type: 'mrkdwn', text: `*Duration*\n${secs(summary.durationMs)} · Chromium` },
    ],
  });

  // Test records: every test, grouped by area, failures first within a group.
  blocks.push({ type: 'divider' }, { type: 'section', text: { type: 'mrkdwn', text: '*Test records*' } });
  const order = { failed: 0, flaky: 1, passed: 2, skipped: 3 };
  const areas = [...new Set(summary.tests.map((t) => t.area || 'Other'))];
  for (const area of areas) {
    const rows = summary.tests
      .filter((t) => (t.area || 'Other') === area)
      .sort((a, b) => order[a.status] - order[b.status] || a.id.localeCompare(b.id));
    const lines = rows.map((t) => {
      let line = `${ICON[t.status] ?? ':grey_question:'} *${t.id}* ${t.title}  ·  ${(t.duration / 1000).toFixed(1)}s`;
      if (t.retries) line += `  ·  ${t.retries} retr${t.retries > 1 ? 'ies' : 'y'}`;
      if (t.status === 'failed' && t.error) line += `\n      :speech_balloon: \`${t.error.slice(0, 220)}\``;
      return line;
    });
    // A section's text is limited to 3000 characters.
    blocks.push({ type: 'section', text: { type: 'mrkdwn', text: `*${area}*\n${lines.join('\n')}`.slice(0, 2900) } });
  }
}

const buttons = [
  env.REPORT_URL && { text: '📊 Full report + videos', url: env.REPORT_URL, style: v === 'passed' ? 'primary' : 'danger' },
  isPr && env.PR_URL && { text: '🔀 Pull request', url: env.PR_URL },
  env.RUN_URL && { text: '⚙️ GitHub run', url: env.RUN_URL },
].filter(Boolean);
if (buttons.length) {
  blocks.push({ type: 'divider' });
  blocks.push({
    type: 'actions',
    elements: buttons.map((b) => ({ type: 'button', text: { type: 'plain_text', text: b.text }, url: b.url, ...(b.style ? { style: b.style } : {}) })),
  });
}
if (!env.REPORT_URL) {
  blocks.push({ type: 'context', elements: [{ type: 'mrkdwn', text: ':information_source: The public report could not be published for this run; the report is attached to the GitHub run instead.' }] });
}

const text = summary
  ? `ShipTest E2E ${headline} – ${what}: ${summary.passed + summary.flaky}/${summary.total} passed`
  : `ShipTest E2E ${headline} – ${what}`;
const payload = { text, blocks };

if (env.DRY_RUN) {
  console.log(JSON.stringify(payload, null, 2));
  process.exit(0);
}
if (!env.SLACK_WEBHOOK_URL) {
  // Fail loudly: a silent skip would leave a run with no Slack message.
  console.error('::error::SLACK_WEBHOOK_URL secret is missing or empty; no Slack report was sent.');
  process.exit(1);
}
const res = await fetch(env.SLACK_WEBHOOK_URL, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(payload),
});
console.log(`Slack responded ${res.status}: ${await res.text()}`);
if (!res.ok) process.exit(1);

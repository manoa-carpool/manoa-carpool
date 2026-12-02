import { execFileSync } from 'node:child_process';
import { isMissingValue, parseEffortBody } from './lib/effort-parse.mjs';

const ORG = 'manoa-carpool';
const APP_REPO = 'manoa-carpool/manoa-carpool';
const TRACKER_TITLE = 'Effort tracker';
const SKIP_TITLES = new Set(['Contribution tracker', 'Effort tracker']);
const TEAM = [
  { login: 'A-Mundanilkunathil', name: 'Aaron' },
  { login: 'CMDAwesome', name: 'Robert' },
  { login: 'donaldsanchez11', name: 'Donald' },
  { login: 'smattis96734', name: 'Samuel' },
];

const HOUR_FIELDS = [
  ['estimatedMinutes', 'estimatedHours', 'Estimated Effort'],
  ['codingMinutes', 'codingHours', 'Coding Effort'],
  ['nonCodingMinutes', 'nonCodingHours', 'Non-Coding Effort'],
];
const ACTUAL_FIELDS = [
  ['actualMinutes', 'Actual time to complete'],
  ['codingMinutes', 'Coding effort'],
  ['nonCodingMinutes', 'Non-coding effort'],
  ['aiCodingMinutes', 'AI-assisted coding'],
  ['aiNonCodingMinutes', 'AI-assisted non-coding'],
];
const gh = (args, options = {}) => JSON.parse(execFileSync('gh', args, {
  encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...options,
}));
const normalize = (value) => value.trim().toLowerCase();
const minutes = (value) => String(Number(value.toFixed(1)));

const BOARD_QUERY = `query($org: String!, $number: Int!, $endCursor: String) {
  organization(login: $org) {
    projectV2(number: $number) {
      items(first: 100, after: $endCursor) {
        pageInfo { hasNextPage endCursor }
        nodes {
          content {
            ... on Issue {
              number
              repository { nameWithOwner }
            }
          }
          fieldValues(first: 20) {
            nodes {
              ... on ProjectV2ItemFieldSingleSelectValue { name field { ... on ProjectV2SingleSelectField { name } } }
              ... on ProjectV2ItemFieldNumberValue { number field { ... on ProjectV2Field { name } } }
              ... on ProjectV2ItemFieldTextValue { text field { ... on ProjectV2Field { name } } }
            }
          }
        }
      }
    }
  }
}`;

function readBoard() {
  const token = process.env.PROJECTS_TOKEN;
  if (process.argv.includes('--no-board')) {
    return { skipped: '`--no-board` was supplied.' };
  }
  if (process.env.GITHUB_ACTIONS === 'true' && !token) {
    return { skipped: '`PROJECTS_TOKEN` is missing in GitHub Actions.' };
  }

  const env = token ? { ...process.env, GH_TOKEN: token } : process.env;
  const byIssue = new Map();
  for (const project of [1, 2, 3]) {
    let pages;
    try {
      pages = gh(['api', 'graphql', '--paginate', '--slurp',
        '-f', `org=${ORG}`, '-F', `number=${project}`, '-f', `query=${BOARD_QUERY}`],
      { env, stdio: ['ignore', 'pipe', 'pipe'] });
      if (!Array.isArray(pages) || !pages[0]?.data?.organization?.projectV2) {
        throw new Error('Expected a project item list');
      }
    } catch {
      return { skipped: `Could not read M${project}. Check that \`PROJECTS_TOKEN\` or the active gh credentials have \`read:project\` access.` };
    }

    const items = pages.flatMap((page) => page?.data?.organization?.projectV2?.items?.nodes ?? []);
    for (const item of items) {
      const content = item.content;
      if (!content?.number || normalize(content.repository?.nameWithOwner ?? '') !== APP_REPO) continue;
      const fields = new Map();
      for (const node of item.fieldValues?.nodes ?? []) {
        const name = node?.field?.name;
        if (!name) continue;
        const value = node.number ?? node.text ?? node.name;
        if (value !== undefined) fields.set(normalize(name), value);
      }
      const board = {
        status: fields.get('status'),
        estimator: fields.get('estimator'),
      };
      for (const [, key, label] of HOUR_FIELDS) {
        const value = fields.get(`${normalize(label)} (hours)`);
        const hours = typeof value === 'number' || typeof value === 'string' ? Number(value) : NaN;
        board[key] = !isMissingValue(value) && Number.isFinite(hours) ? hours : null;
      }
      byIssue.set(content.number, board);
    }
  }
  return { byIssue };
}

function personRow(person, issues) {
  const assigned = issues.filter(({ assignees }) =>
    assignees.some(({ login }) => normalize(login) === normalize(person.login)));
  const totals = ['estimatedMinutes', ...ACTUAL_FIELDS.map(([key]) => key)].map((key) => {
    const recorded = assigned.map(({ effort }) => effort[key]).filter((value) => value !== null);
    return recorded.length ? minutes(recorded.reduce((total, value) => total + value, 0)) : '—';
  });
  const paired = assigned.map(({ effort }) => effort)
    .filter(({ estimatedMinutes, actualMinutes }) => estimatedMinutes > 0 && actualMinutes !== null);
  const estimated = paired.reduce((total, effort) => total + effort.estimatedMinutes, 0);
  const actual = paired.reduce((total, effort) => total + effort.actualMinutes, 0);
  const accuracy = paired.length ? `${(actual / estimated).toFixed(2)}x (${paired.length} issues)` : '—';
  return `| ${person.name} (@${person.login}) | ${assigned.length} | ${totals.join(' | ')} | ${accuracy} |`;
}

function issueLine(issue, details) {
  const assignees = issue.assignees.map(({ login }) => `@${login}`).join(', ') || 'Unassigned';
  return `- [#${issue.number}](${issue.url}) (${assignees}) — ${details.join(', ')}`;
}

function buildReport(issues, boardData) {
  const inProgress = [];
  const closed = [];
  const mismatches = [];
  for (const issue of issues) {
    const { effort, state } = issue;
    const board = boardData.byIssue?.get(issue.number);
    if (board?.status === 'In Progress') {
      const missing = [];
      if (effort.estimatedMinutes === null) missing.push('body Estimated time to complete');
      if (effort.estimator === null) missing.push('body Estimator');
      if (board.estimatedHours === null) missing.push('board Estimated Effort (hours)');
      if (isMissingValue(board.estimator)) missing.push('board Estimator');
      if (missing.length) inProgress.push(issueLine(issue, missing));
    }
    if (state === 'CLOSED' || board?.status === 'Done') {
      const missing = ACTUAL_FIELDS.filter(([key]) => effort[key] === null)
        .map(([, label]) => `body ${label}`);
      if (boardData.byIssue) {
        for (const [, key, label] of HOUR_FIELDS) {
          if (board?.[key] == null) missing.push(`board ${label} (hours)`);
        }
        if (isMissingValue(board?.estimator)) missing.push('board Estimator');
      }
      if (missing.length) closed.push(issueLine(issue, missing));
    }
    if (!board) continue;

    const differences = [];
    for (const [bodyKey, boardKey, label] of HOUR_FIELDS) {
      const bodyMinutes = effort[bodyKey];
      const boardHours = board[boardKey];
      if (bodyMinutes !== null && boardHours !== null && Math.abs(bodyMinutes - boardHours * 60) > 1) {
        differences.push(`${label} (body ${minutes(bodyMinutes)} min, board ${minutes(boardHours * 60)} min)`);
      }
    }
    if (effort.estimator !== null && !isMissingValue(board.estimator)
      && normalize(effort.estimator) !== normalize(board.estimator)) {
      differences.push(`Estimator (body ${effort.estimator}, board ${board.estimator})`);
    }
    if (differences.length) mismatches.push(issueLine(issue, differences));
  }

  const stamp = new Date().toISOString().replace('T', ' ').slice(0, 16);
  return [
    `Updated ${stamp} UTC`,
    ...(boardData.skipped ? ['', `**Board data was skipped.** ${boardData.skipped} Only issue-body data is shown.`] : []),
    '',
    '## Per-person effort summary',
    '',
    '| Person | Issues | Estimated (min) | Actual (min) | Coding (min) | Non-coding (min) | AI coding (min) | AI non-coding (min) | Accuracy (actual / est) |',
    '|---|---:|---:|---:|---:|---:|---:|---:|---|',
    ...TEAM.map((person) => personRow(person, issues)),
    '',
    '## In Progress without estimate or estimator',
    '',
    ...(boardData.skipped ? ['In Progress status requires board data.'] : inProgress.length ? inProgress : ['None.']),
    '',
    '## Closed or Done without actuals or board fields',
    '',
    ...(closed.length ? closed : ['None.']),
    '',
    ...(boardData.byIssue ? ['## Body vs. board mismatches', '',
      ...(mismatches.length ? mismatches : ['None.']), ''] : []),
    'This report reads recorded effort. It never fills in missing entries, rounds time up for credit, or guesses anyone’s time.',
  ].join('\n');
}

const issues = gh(['issue', 'list', '-R', APP_REPO, '--state', 'all', '--limit', '500',
  '--json', 'number,title,state,stateReason,assignees,labels,body,url']);
const reportIssues = issues.filter(({ title, stateReason, labels }) =>
  !SKIP_TITLES.has(title)
  && stateReason !== 'NOT_PLANNED'
  && !labels.some(({ name }) => normalize(name) === 'individual'))
  .map((issue) => ({ ...issue, effort: parseEffortBody(issue.body) }));
const report = buildReport(reportIssues, readBoard());
console.log(report);

if (process.argv.includes('--update-issue')) {
  const tracker = issues.find(({ title, state }) => title === TRACKER_TITLE && state === 'OPEN');
  const action = tracker ? ['edit', String(tracker.number)] : ['create', '--title', TRACKER_TITLE];
  const body = `${report}\n\n_This issue is rewritten automatically by \`.github/workflows/effort-tracker.yml\`. Don't edit it by hand._`;
  execFileSync('gh', ['issue', ...action, '-R', APP_REPO, '--body-file', '-'], { input: Buffer.from(body) });
}

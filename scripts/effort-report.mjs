// E57B effort report generator: writes docs/effort/effort-report.xlsx plus CSV copies
// from GitHub issue bodies, M1-M3 project board fields, git branch authors, and docs/effort/team.json.
// Run locally: node scripts/effort-report.mjs
// Optional:    node scripts/effort-report.mjs --no-board
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import ExcelJS from 'exceljs';
import { isMissingValue, parseEffortBody } from './lib/effort-parse.mjs';

const ORG = 'manoa-carpool';
const REPO = 'manoa-carpool';
const APP_REPO = `${ORG}/${REPO}`;
const SKIP_TITLES = new Set(['Contribution tracker', 'Effort tracker']);
const MISSING = 'Not yet recorded';
const OUTPUT_DIR = path.resolve('docs/effort');
const TEAM_JSON_PATH = path.join(OUTPUT_DIR, 'team.json');
const XLSX_PATH = path.join(OUTPUT_DIR, 'effort-report.xlsx');
const ISSUES_CSV_PATH = path.join(OUTPUT_DIR, 'issues.csv');
const TEAM_CSV_PATH = path.join(OUTPUT_DIR, 'team.csv');

const TEAM = [
  { login: 'A-Mundanilkunathil', name: 'Aaron' },
  { login: 'CMDAwesome', name: 'Robert' },
  { login: 'donaldsanchez11', name: 'Donald' },
  { login: 'smattis96734', name: 'Samuel' },
];

const ISSUE_HEADERS = [
  'Issue #',
  'Summary of tasks',
  'Estimate (mins)',
  'Coding Effort (mins)',
  'Non-Coding Effort (mins)',
  'Estimator',
  'Implementors',
];

const TEAM_HEADERS = [
  'Team Member',
  'Software Development Experience (months)',
  'How was coding effort tracked',
  'How was non-coding effort tracked?',
];

const AI_PERSON_HEADERS = [
  'Team Member',
  'Issues',
  'Coding Effort (mins)',
  'AI-Assisted Coding (mins)',
  'Non-Coding Effort (mins)',
  'AI-Assisted Non-Coding (mins)',
];

const AI_ISSUE_HEADERS = [
  'Issue #',
  'Summary of tasks',
  'Implementors',
  'Coding Effort (mins)',
  'AI-Assisted Coding (mins)',
  'Non-Coding Effort (mins)',
  'AI-Assisted Non-Coding (mins)',
];

const HOUR_FIELDS = [
  ['estimatedMinutes', 'estimatedHours', 'Estimated Effort'],
  ['codingMinutes', 'codingHours', 'Coding Effort'],
  ['nonCodingMinutes', 'nonCodingHours', 'Non-Coding Effort'],
];

const normalize = (value) => String(value ?? '').trim().toLowerCase();
const roundMinutes = (value) => Math.round(value * 100) / 100;

const ghJson = (args, options = {}) => JSON.parse(execFileSync('gh', args, {
  encoding: 'utf8',
  maxBuffer: 64 * 1024 * 1024,
  ...options,
}));

function gitText(args) {
  try {
    return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return '';
  }
}

function fetchAllIssues() {
  const query = `
    query($owner: String!, $repo: String!, $cursor: String) {
      repository(owner: $owner, name: $repo) {
        issues(first: 100, after: $cursor, orderBy: { field: CREATED_AT, direction: ASC }) {
          pageInfo { hasNextPage endCursor }
          nodes {
            number
            title
            state
            url
            body
            assignees(first: 10) { nodes { login } }
            labels(first: 20) { nodes { name } }
            subIssuesSummary { total }
          }
        }
      }
    }
  `;

  const issues = [];
  let cursor = null;
  while (true) {
    const args = ['api', 'graphql', '-f', `query=${query}`, '-f', `owner=${ORG}`, '-f', `repo=${REPO}`];
    if (cursor) args.push('-f', `cursor=${cursor}`);
    const data = ghJson(args);
    const connection = data.data.repository.issues;
    for (const node of connection.nodes) {
      issues.push({
        number: node.number,
        title: node.title,
        state: node.state,
        url: node.url,
        body: node.body ?? '',
        assignees: (node.assignees?.nodes ?? []).map((a) => a.login),
        labels: (node.labels?.nodes ?? []).map((l) => l.name),
        subIssuesTotal: node.subIssuesSummary?.total ?? 0,
      });
    }
    if (!connection.pageInfo.hasNextPage) break;
    cursor = connection.pageInfo.endCursor;
  }
  return issues;
}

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
    let items;
    try {
      ({ items } = ghJson(['project', 'item-list', String(project), '--owner', ORG,
        '--limit', '200', '--format', 'json'], { env, stdio: ['ignore', 'pipe', 'pipe'] }));
      if (!Array.isArray(items)) throw new Error('Expected a project item list');
    } catch {
      return { skipped: `Could not read M${project}. Check that PROJECTS_TOKEN or gh credentials have read:project access.` };
    }

    for (const item of items) {
      const content = item.content;
      if (content?.type !== 'Issue' || normalize(content.repository ?? '') !== APP_REPO) continue;
      const fields = new Map(Object.entries(item).map(([key, value]) => [normalize(key), value]));
      const board = {
        status: fields.get('status') ?? null,
        estimator: fields.get('estimator') ?? null,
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

function buildAuthorLoginMap() {
  const byEmailOrName = new Map();
  for (const member of TEAM) {
    byEmailOrName.set(normalize(member.login), member.login);
    byEmailOrName.set(normalize(member.name), member.login);
  }
  try {
    const commits = ghJson(['api', `repos/${APP_REPO}/commits?per_page=100`]);
    for (const c of commits) {
      const login = c.author?.login;
      if (!login) continue;
      const email = c.commit?.author?.email;
      const name = c.commit?.author?.name;
      if (email) byEmailOrName.set(normalize(email), login);
      if (name) byEmailOrName.set(normalize(name), login);
    }
  } catch {
    // Fall back to git author names if the commits API call fails.
  }
  return byEmailOrName;
}

function resolveAuthor(name, email, authorMap) {
  const fromEmail = authorMap.get(normalize(email));
  if (fromEmail) return fromEmail;
  const noreplyMatch = String(email ?? '').match(/^(?:\d+\+)?([^@]+)@users\.noreply\.github\.com$/i);
  if (noreplyMatch) return noreplyMatch[1];
  const fromName = authorMap.get(normalize(name));
  if (fromName) return fromName;
  return name.trim();
}

function collectBranchAuthors(authorMap) {
  const byIssue = new Map();
  const addAuthors = (issueNum, range) => {
    const out = gitText(['log', '--no-merges', '--format=%an%x09%ae', range]);
    if (!out.trim()) return;
    if (!byIssue.has(issueNum)) byIssue.set(issueNum, new Set());
    const set = byIssue.get(issueNum);
    for (const line of out.split(/\r?\n/)) {
      if (!line.trim()) continue;
      const [name = '', email = ''] = line.split('\t');
      const resolved = resolveAuthor(name, email, authorMap);
      if (resolved) set.add(resolved);
    }
  };

  // Merged issue-NN branches recorded in merge commits on main / HEAD.
  const merges = gitText(['log', '--merges', '--all', '--format=%H%x09%s']);
  for (const line of merges.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const [sha, subject = ''] = line.split('\t');
    const match = subject.match(/Merge (?:remote-tracking )?branch '(?:origin\/)?issue-(\d+)'/i);
    if (!match) continue;
    addAuthors(Number(match[1]), `${sha}^1..${sha}^2`);
  }

  // Unmerged remote or local issue-NN branches.
  const refs = gitText(['for-each-ref', '--format=%(refname:short)', 'refs/remotes/origin/issue-*', 'refs/heads/issue-*']);
  for (const ref of refs.split(/\r?\n/)) {
    const trimmed = ref.trim();
    const match = trimmed.match(/^(?:origin\/)?issue-(\d+)$/i);
    if (!match) continue;
    addAuthors(Number(match[1]), `origin/main..${trimmed}`);
  }

  return byIssue;
}

function formatImplementors(assignees, branchAuthors) {
  const seen = new Set();
  const list = [];
  for (const entry of [...assignees, ...(branchAuthors ?? [])]) {
    const key = normalize(entry);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    list.push(entry);
  }
  return list;
}

function readTeamJson() {
  if (!fs.existsSync(TEAM_JSON_PATH)) {
    throw new Error(`Missing ${TEAM_JSON_PATH}. Create it with empty fields for each team member.`);
  }
  const parsed = JSON.parse(fs.readFileSync(TEAM_JSON_PATH, 'utf8'));
  if (!Array.isArray(parsed)) {
    throw new Error(`Expected an array in ${TEAM_JSON_PATH}`);
  }
  return parsed;
}

function csvEscape(value) {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function writeCsv(filePath, headers, rows) {
  const lines = [
    headers.map(csvEscape).join(','),
    ...rows.map((row) => row.map(csvEscape).join(',')),
  ];
  fs.writeFileSync(filePath, `${lines.join('\n')}\n`, 'utf8');
}

function styleHeaderRow(sheet) {
  const header = sheet.getRow(1);
  header.font = { bold: true };
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
}

function autoFitColumns(sheet, minWidth = 12, maxWidth = 60) {
  sheet.columns.forEach((column) => {
    let maxLen = minWidth;
    column.eachCell({ includeEmpty: true }, (cell) => {
      const len = String(cell.value ?? '').length + 2;
      if (len > maxLen) maxLen = len;
    });
    column.width = Math.min(maxLen, maxWidth);
  });
}

async function main() {
  const allIssues = fetchAllIssues();
  const boardData = readBoard();
  const authorMap = buildAuthorLoginMap();
  const branchAuthorsByIssue = collectBranchAuthors(authorMap);
  const teamMembers = readTeamJson();

  const excluded = { individual: [], trackers: [], parentTrackers: [] };
  const included = [];

  for (const issue of allIssues) {
    if (SKIP_TITLES.has(issue.title)) {
      excluded.trackers.push(issue.number);
      continue;
    }
    if (issue.labels.some((label) => normalize(label) === 'individual')) {
      excluded.individual.push(issue.number);
      continue;
    }

    const effort = parseEffortBody(issue.body);
    const board = boardData.byIssue?.get(issue.number) ?? null;

    const estimateMins = effort.estimatedMinutes
      ?? (board?.estimatedHours != null ? roundMinutes(board.estimatedHours * 60) : null);
    const codingMins = effort.codingMinutes
      ?? (board?.codingHours != null ? roundMinutes(board.codingHours * 60) : null);
    const nonCodingMins = effort.nonCodingMinutes
      ?? (board?.nonCodingHours != null ? roundMinutes(board.nonCodingHours * 60) : null);
    const estimator = effort.estimator
      ?? (!isMissingValue(board?.estimator) ? String(board.estimator).trim() : null);

    const hasDistinctEffort = estimateMins !== null
      || codingMins !== null
      || nonCodingMins !== null
      || effort.actualMinutes !== null;

    // Exclude parent tracker issues whose effort is counted on their child issues (AGENTS.md).
    if (issue.subIssuesTotal > 0 && !hasDistinctEffort) {
      excluded.parentTrackers.push(issue.number);
      continue;
    }

    const implementorsList = formatImplementors(issue.assignees, branchAuthorsByIssue.get(issue.number));
    const implementors = implementorsList.length ? implementorsList.join(', ') : null;

    included.push({
      number: issue.number,
      title: issue.title,
      state: issue.state,
      estimateMins,
      codingMins,
      nonCodingMins,
      estimator,
      implementors,
      implementorsList,
      aiCodingMins: effort.aiCodingMinutes,
      aiNonCodingMins: effort.aiNonCodingMinutes,
    });
  }

  included.sort((a, b) => a.number - b.number);

  const issueRows = included.map((item) => [
    item.number,
    item.title,
    item.estimateMins ?? MISSING,
    item.codingMins ?? MISSING,
    item.nonCodingMins ?? MISSING,
    item.estimator ?? MISSING,
    item.implementors ?? MISSING,
  ]);

  const teamRows = teamMembers.map((member) => [
    member.teamMember ?? '',
    member.softwareDevelopmentExperienceMonths ?? '',
    member.howCodingEffortTracked ?? '',
    member.howNonCodingEffortTracked ?? '',
  ]);

  const aiPersonRows = TEAM.map((person) => {
    const mine = included.filter((item) =>
      item.implementorsList.some((imp) => normalize(imp) === normalize(person.login)));
    const sumOrMissing = (selector) => {
      const vals = mine.map(selector).filter((v) => v !== null);
      return vals.length ? roundMinutes(vals.reduce((a, b) => a + b, 0)) : MISSING;
    };
    return [
      `${person.name} (@${person.login})`,
      mine.length,
      sumOrMissing((i) => i.codingMins),
      sumOrMissing((i) => i.aiCodingMins),
      sumOrMissing((i) => i.nonCodingMins),
      sumOrMissing((i) => i.aiNonCodingMins),
    ];
  });

  const aiIssueRows = included.map((item) => [
    item.number,
    item.title,
    item.implementors ?? MISSING,
    item.codingMins ?? MISSING,
    item.aiCodingMins ?? MISSING,
    item.nonCodingMins ?? MISSING,
    item.aiNonCodingMins ?? MISSING,
  ]);

  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  writeCsv(ISSUES_CSV_PATH, ISSUE_HEADERS, issueRows);
  writeCsv(TEAM_CSV_PATH, TEAM_HEADERS, teamRows);

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Manoa Carpool E57B Effort Report Generator';
  workbook.created = new Date();

  const issuesSheet = workbook.addWorksheet('Issues');
  issuesSheet.addRow(ISSUE_HEADERS);
  for (const row of issueRows) issuesSheet.addRow(row);
  styleHeaderRow(issuesSheet);
  autoFitColumns(issuesSheet);

  const teamSheet = workbook.addWorksheet('Team');
  teamSheet.addRow(TEAM_HEADERS);
  for (const row of teamRows) teamSheet.addRow(row);
  styleHeaderRow(teamSheet);
  autoFitColumns(teamSheet);

  const aiSheet = workbook.addWorksheet('AI assistance');
  aiSheet.addRow(AI_PERSON_HEADERS);
  for (const row of aiPersonRows) aiSheet.addRow(row);
  aiSheet.addRow([]);
  const issueHeaderRow = aiSheet.addRow(AI_ISSUE_HEADERS);
  issueHeaderRow.font = { bold: true };
  for (const row of aiIssueRows) aiSheet.addRow(row);
  styleHeaderRow(aiSheet);
  autoFitColumns(aiSheet);

  await workbook.xlsx.writeFile(XLSX_PATH);

  const missingSummary = [];
  for (const item of included) {
    const missingFields = [];
    if (item.estimateMins === null) missingFields.push('Estimate (mins)');
    if (item.codingMins === null) missingFields.push('Coding Effort (mins)');
    if (item.nonCodingMins === null) missingFields.push('Non-Coding Effort (mins)');
    if (item.estimator === null) missingFields.push('Estimator');
    if (item.implementors === null) missingFields.push('Implementors');
    if (missingFields.length) {
      missingSummary.push(`- #${item.number} (${item.state}): ${missingFields.join(', ')}`);
    }
  }

  console.log(`Wrote ${path.relative(process.cwd(), XLSX_PATH)}`);
  console.log(`Wrote ${path.relative(process.cwd(), ISSUES_CSV_PATH)}`);
  console.log(`Wrote ${path.relative(process.cwd(), TEAM_CSV_PATH)}`);
  if (boardData.skipped) {
    console.log(`Board data skipped: ${boardData.skipped}`);
  }
  console.log(
    `Included ${included.length} issues `
    + `(excluded ${excluded.individual.length} individual, `
    + `${excluded.parentTrackers.length} parent trackers, `
    + `${excluded.trackers.length} automated trackers).`,
  );
  if (excluded.parentTrackers.length) {
    console.log(`Excluded parent trackers: ${excluded.parentTrackers.map((n) => `#${n}`).join(', ')}`);
  }
  console.log(`\nIssues with missing effort fields (${missingSummary.length}):`);
  if (missingSummary.length) {
    console.log(missingSummary.join('\n'));
  } else {
    console.log('None.');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

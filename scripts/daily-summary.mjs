// Posts a daily activity and effort summary for the repo to a Discord channel.
// Env: GITHUB_TOKEN, GITHUB_REPOSITORY, DISCORD_BOT_TOKEN, DISCORD_SUMMARY_CHANNEL_ID,
// optional SUMMARY_HOURS (default 24) and DRY_RUN=1 (print instead of posting).

const HOURS = Number(process.env.SUMMARY_HOURS || 24);
const DRY_RUN = process.env.DRY_RUN === '1';
const MAX_DESC = 4000;

// GitHub login (lowercase) -> first name, same people as the issue sync tags.
const PEOPLE = {
  donaldsanchez11: 'Donald',
  'a-mundanilkunathil': 'Aaron',
  smattis96734: 'Sam',
  cmdawesome: 'Robert',
};
const shortTitle = (t) => (t.length > 45 ? `${t.slice(0, 44)}…` : t);
const nameOf = (login) => (login ? PEOPLE[login.toLowerCase()] || login : 'unknown');

async function github(path, token) {
  const res = await fetch(`https://api.github.com${path}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    },
  });
  if (!res.ok) throw new Error(`GitHub API GET ${path} failed (${res.status}): ${await res.text()}`);
  return res.json();
}

async function githubPages(path, token, pick = (j) => j, maxPages = 5) {
  const all = [];
  for (let page = 1; page <= maxPages; page += 1) {
    const sep = path.includes('?') ? '&' : '?';
    const items = pick(await github(`${path}${sep}per_page=100&page=${page}`, token));
    all.push(...items);
    if (items.length < 100) break;
  }
  return all;
}

/**
 * "1 hour 15 minutes", "45 min", "0.5 hours", "1h15", "30" -> minutes; null if missing or REQUIRED.
 * Bare numbers are minutes, or hours when the line's label says "(hours".
 */
export function parseMinutes(text, bareIsHours = false) {
  if (!text || /required|not yet/i.test(text)) return null;
  const hm = text.match(/(\d+)\s*h\s*(\d+)\s*(?:m|min)?\b/i);
  if (hm) return Number(hm[1]) * 60 + Number(hm[2]);
  let total = 0;
  let found = false;
  for (const m of text.matchAll(/(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?|m)\b/gi)) {
    found = true;
    total += m[2].toLowerCase().startsWith('h') ? Number(m[1]) * 60 : Number(m[1]);
  }
  if (!found) {
    const bare = text.match(/^\s*(\d+(?:\.\d+)?)\b/);
    if (bare) return Math.round(Number(bare[1]) * (bareIsHours ? 60 : 1));
  }
  return found ? Math.round(total) : null;
}

export function readEffort(body) {
  // Older issues label these lines "(hours)" or "(hours; coding + non-coding)".
  const read = (label) => {
    const m = (body || '').match(new RegExp(`^- ${label}([^:\\n]*):\\s*(.+)$`, 'mi'));
    return m ? parseMinutes(m[2].trim(), /hours/i.test(m[1])) : null;
  };
  return { estimated: read('Estimated time to complete'), actual: read('Actual time to complete') };
}

const fmtMin = (m) => {
  if (m === null || m === undefined) return '?';
  const h = Math.floor(m / 60);
  const r = m % 60;
  return h ? `${h}h${r ? ` ${r}m` : ''}` : `${r}m`;
};

async function main() {
  const { GITHUB_TOKEN: ghToken, GITHUB_REPOSITORY: repo } = process.env;
  const botToken = process.env.DISCORD_BOT_TOKEN?.trim();
  const channelId = process.env.DISCORD_SUMMARY_CHANNEL_ID?.trim();
  if (!ghToken || !repo) throw new Error('GITHUB_TOKEN and GITHUB_REPOSITORY are required.');
  if (!DRY_RUN && (!botToken || !channelId)) {
    console.log('DISCORD_BOT_TOKEN or DISCORD_SUMMARY_CHANNEL_ID is not set; skipping daily summary.');
    return;
  }

  // Markdown link to an issue; Discord renders these in embeds.
  const link = (n, text = `#${n}`) => `[${text}](https://github.com/${repo}/issues/${n})`;
  const since = new Date(Date.now() - HOURS * 3600 * 1000);
  const sinceIso = since.toISOString();
  const inWindow = (iso) => iso && new Date(iso) >= since;

  // Commits that reached main in the window, with line counts for non-merge commits.
  const commits = await githubPages(`/repos/${repo}/commits?sha=main&since=${sinceIso}`, ghToken);
  const byAuthor = new Map();
  const touchedIssues = new Set();
  for (const c of commits) {
    for (const m of c.commit.message.matchAll(/(?:#|issue-)(\d+)/g)) touchedIssues.add(Number(m[1]));
    if (c.parents.length > 1) continue;
    const who = nameOf(c.author?.login || c.commit.author?.name);
    const detail = await github(`/repos/${repo}/commits/${c.sha}`, ghToken);
    const row = byAuthor.get(who) || { commits: 0, add: 0, del: 0 };
    row.commits += 1;
    row.add += detail.stats?.additions || 0;
    row.del += detail.stats?.deletions || 0;
    byAuthor.set(who, row);
  }

  // Each push runs ci-manoa-carpool once, so its push runs count pushes and CI results.
  const runs = await githubPages(
    `/repos/${repo}/actions/workflows/ci.yml/runs?event=push&created=>=${sinceIso}`,
    ghToken,
    (j) => j.workflow_runs,
  );
  const pushesByBranch = new Map();
  let passed = 0;
  let failed = 0;
  for (const r of runs) {
    pushesByBranch.set(r.head_branch, (pushesByBranch.get(r.head_branch) || 0) + 1);
    if (r.conclusion === 'success') passed += 1;
    else if (r.conclusion === 'failure' || r.conclusion === 'timed_out') failed += 1;
  }

  // Issues opened or closed in the window (the list endpoint also returns PRs; skip them).
  const issues = (await githubPages(`/repos/${repo}/issues?state=all&since=${sinceIso}`, ghToken)).filter(
    (i) => !i.pull_request && i.title !== 'Contribution tracker',
  );
  const opened = issues.filter((i) => inWindow(i.created_at));
  const closed = issues.filter((i) => i.state === 'closed' && inWindow(i.closed_at));

  if (commits.length + runs.length + opened.length + closed.length === 0) {
    console.log(`No activity in the last ${HOURS} hours; nothing to post.`);
    return;
  }

  // Most important first, so a long day only cuts the tail (the opened list).
  const lines = [];
  const mainPushes = pushesByBranch.get('main') || 0;
  const merges = commits.filter((c) => c.parents.length > 1).length;
  lines.push(
    `**Commits to main:** ${commits.length}${merges ? ` (${merges} merge commits)` : ''}${mainPushes ? ` in ${mainPushes} push${mainPushes > 1 ? 'es' : ''}` : ''}`,
  );
  for (const [who, r] of [...byAuthor].sort((a, b) => b[1].commits - a[1].commits)) {
    lines.push(`• ${who}: ${r.commits} commit${r.commits > 1 ? 's' : ''} (+${r.add} / −${r.del})`);
  }
  if (touchedIssues.size) {
    lines.push(`**Issues landed on main:** ${[...touchedIssues].sort((a, b) => a - b).map((n) => link(n)).join(', ')}`);
  }

  const branchPushes = [...pushesByBranch].filter(([b]) => b !== 'main').sort((a, b) => b[1] - a[1]);
  if (branchPushes.length) {
    const shown = branchPushes.slice(0, 8).map(([b, n]) => `${b} ×${n}`);
    const more = branchPushes.length > 8 ? ` +${branchPushes.length - 8} more` : '';
    lines.push(`**Branch pushes (${branchPushes.length} branches):** ${shown.join(', ')}${more}`);
  }
  if (runs.length) lines.push(`**CI:** ${passed} passed ✅, ${failed} failed ❌`);

  if (closed.length) {
    lines.push(`**Closed (${closed.length}) — estimated → actual:**`);
    const totals = new Map();
    const missing = [];
    for (const i of closed) {
      const { estimated, actual } = readEffort(i.body);
      const who = (i.assignees || []).map((a) => nameOf(a.login)).join(', ') || 'unassigned';
      lines.push(`• ${link(i.number, `#${i.number} ${shortTitle(i.title)}`)} (${who}): ${fmtMin(estimated)} → ${fmtMin(actual)}`);
      if (actual === null) {
        missing.push(link(i.number));
        continue;
      }
      // Credit the issue's effort to its first assignee so team totals aren't double counted.
      const owner = i.assignees?.length ? nameOf(i.assignees[0].login) : 'unassigned';
      const t = totals.get(owner) || { est: 0, act: 0 };
      t.est += estimated || 0;
      t.act += actual;
      totals.set(owner, t);
    }
    if (totals.size) {
      lines.push(
        `**Effort by person:** ${[...totals].map(([who, t]) => `${who} ${fmtMin(t.act)} actual / ${fmtMin(t.est)} est`).join(' · ')}`,
      );
    }
    if (missing.length) lines.push(`⚠️ **Closed without actual effort:** ${missing.join(', ')}`);
  }

  if (opened.length) lines.push(`**Opened (${opened.length}):** ${opened.map((i) => link(i.number)).join(', ')}`);

  // Split into Discord-sized chunks at line breaks (or at ", " inside a very long line),
  // so links are never cut in half and nothing is dropped on busy days.
  const chunks = [''];
  const pieces = lines.flatMap((line) => {
    if (line.length <= MAX_DESC) return [line];
    const parts = [''];
    for (const part of line.split(', ')) {
      const cur = parts[parts.length - 1];
      if (cur && cur.length + part.length + 2 > MAX_DESC) parts.push(part);
      else parts[parts.length - 1] = cur ? `${cur}, ${part}` : part;
    }
    return parts;
  });
  for (const piece of pieces) {
    const cur = chunks[chunks.length - 1];
    if (cur && cur.length + piece.length + 1 > MAX_DESC) chunks.push(piece);
    else chunks[chunks.length - 1] = cur ? `${cur}\n${piece}` : piece;
  }

  const footer = `${repo} · since ${since.toLocaleString('en-US', { timeZone: 'Pacific/Honolulu' })} HST`;
  const embeds = chunks.map((description, idx) => ({
    title: `Daily summary · last ${HOURS}h${chunks.length > 1 ? ` (${idx + 1}/${chunks.length})` : ''}`,
    url: `https://github.com/${repo}`,
    description,
    color: 0x0969da,
    ...(idx === chunks.length - 1 ? { footer: { text: footer }, timestamp: new Date().toISOString() } : {}),
  }));

  if (DRY_RUN) {
    for (const e of embeds) console.log(`${e.title} [${e.description.length} chars]\n${e.description}`);
    console.log(`-- ${footer}`);
    return;
  }
  // One embed per message keeps each under Discord's 6000-character message limit.
  for (const embed of embeds) {
    const res = await fetch(`https://discord.com/api/v10/channels/${channelId}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bot ${botToken}`,
        'Content-Type': 'application/json',
        // Discord rejects bot requests without a DiscordBot-style User-Agent (error 40333).
        'User-Agent': `DiscordBot (https://github.com/${repo}, 1.0)`,
      },
      body: JSON.stringify({ embeds: [embed], allowed_mentions: { parse: [] } }),
    });
    if (!res.ok) throw new Error(`Discord POST failed (${res.status}): ${await res.text()}`);
  }
  console.log(`Posted daily summary (${embeds.length} message${embeds.length > 1 ? 's' : ''}) to channel ${channelId}.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

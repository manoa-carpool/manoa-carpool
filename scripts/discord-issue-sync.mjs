import fs from 'node:fs';

const THREAD_MARKER_RE = /<!--\s*discord-thread:(\d+)\s*-->/;
const MAX_THREAD_NAME = 100;
const MAX_EMBED_TITLE = 256;
const MAX_EMBED_DESC = 3500;

const COLORS = {
  opened: 0x2da44e, // GitHub green
  comment: 0x5865f2, // Discord blurple
  closed: 0x8250df, // GitHub purple
  reopened: 0xd29922, // Amber
  assigned: 0x0969da, // GitHub blue
  ciPassed: 0x2da44e, // GitHub green
  ciFailed: 0xcf222e, // GitHub red
  ciOther: 0x6e7781, // Gray
};

const ISSUE_BRANCH_RE = /^issue-(\d+)$/;

function truncate(text, max) {
  if (!text) return '';
  const cleaned = text.trim();
  if (cleaned.length <= max) return cleaned;
  return `${cleaned.slice(0, max - 1)}…`;
}

function stripMarker(body) {
  return (body || '').replace(THREAD_MARKER_RE, '').trim();
}

function extractThreadId(body) {
  const match = (body || '').match(THREAD_MARKER_RE);
  return match ? match[1] : null;
}

function buildWebhookUrl(baseUrl, params) {
  const url = new URL(baseUrl);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  return url.toString();
}

async function githubRequest(path, { method = 'GET', token, body } = {}) {
  const res = await fetch(`https://api.github.com${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`GitHub API ${method} ${path} failed (${res.status}): ${text}`);
  }
  return res.json();
}

async function postToDiscord(webhookUrl, params, payload) {
  const url = buildWebhookUrl(webhookUrl, params);
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      allowed_mentions: { parse: [] },
      ...payload,
    }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Discord webhook POST failed (${res.status}): ${text}`);
  }
  if (res.status === 204) return null;
  return res.json();
}

function buildIssueOpenedEmbed(issue) {
  const labels = (issue.labels || []).map((l) => `\`${l.name}\``).join(' ');
  const assignees = (issue.assignees || []).map((a) => a.login).join(', ');
  const fields = [];
  if (assignees) {
    fields.push({ name: 'Assignee', value: assignees, inline: true });
  }
  if (labels) {
    fields.push({ name: 'Labels', value: labels, inline: true });
  }

  return {
    title: truncate(`#${issue.number}: ${issue.title}`, MAX_EMBED_TITLE),
    url: issue.html_url,
    description: truncate(stripMarker(issue.body), MAX_EMBED_DESC) || '_No description provided._',
    color: COLORS.opened,
    author: {
      name: issue.user.login,
      url: issue.user.html_url,
      icon_url: issue.user.avatar_url,
    },
    ...(fields.length > 0 ? { fields } : {}),
    timestamp: issue.created_at,
  };
}

async function createThreadForIssue({ webhookUrl, repo, token, issue }) {
  const threadName = truncate(`#${issue.number}: ${issue.title}`, MAX_THREAD_NAME);
  const response = await postToDiscord(
    webhookUrl,
    { wait: 'true' },
    {
      thread_name: threadName,
      embeds: [buildIssueOpenedEmbed(issue)],
    },
  );

  const threadId = response?.channel_id;
  if (!threadId) {
    throw new Error(
      'Discord did not return a thread channel_id. Make sure DISCORD_FORUM_WEBHOOK_URL belongs to a Forum channel.',
    );
  }

  const currentBody = issue.body || '';
  const marker = `<!-- discord-thread:${threadId} -->`;
  const nextBody = currentBody.trim().length > 0 ? `${currentBody.trimEnd()}\n\n${marker}` : marker;

  await githubRequest(`/repos/${repo}/issues/${issue.number}`, {
    method: 'PATCH',
    token,
    body: { body: nextBody },
  });

  console.log(`Created Discord thread ${threadId} for issue #${issue.number}`);
  return threadId;
}

// Forum tags are matched by name (case, spaces and emoji ignored), so they can be renamed
// in Discord as long as the words stay the same. Tags not listed here are left alone.
const STATUS_TAGS = ['Todo', 'In Progress', 'Done'];
const CI_FAILING_TAG = 'CI failing';
const LABEL_TAGS = {
  'area: frontend': 'Frontend',
  'area: backend': 'Backend',
  'area: testing': 'Tests',
  documentation: 'Docs',
  'milestone: m2': 'M2',
  'milestone: m3': 'M3',
};
// GitHub login (lowercase) -> person tag for the assignee.
const PEOPLE_TAGS = {
  donaldsanchez11: 'Donald',
  'a-mundanilkunathil': 'Aaron',
  smattis96734: 'Sam',
  cmdawesome: 'Robert',
};
const MAX_APPLIED_TAGS = 5; // Discord's limit per forum post

function normalizeTagName(name) {
  return (name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

async function discordBotRequest(botToken, path, { method = 'GET', body } = {}) {
  const res = await fetch(`https://discord.com/api/v10${path}`, {
    method,
    headers: {
      Authorization: `Bot ${botToken}`,
      // Discord rejects bot requests without a DiscordBot-style User-Agent (error 40333).
      'User-Agent': 'DiscordBot (https://github.com/manoa-carpool/manoa-carpool, 1.0)',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Discord API ${method} ${path} failed (${res.status}): ${text}`);
  }
  return res.status === 204 ? null : res.json();
}

/**
 * Set a thread's forum tags from the issue.
 * status: a STATUS_TAGS name, or null to keep the current one (default Todo/Done by issue state).
 * ciFailing: true/false to add/remove the CI failing tag, undefined to keep it as is.
 */
async function syncForumTags({ botToken, threadId, issue, status = null, ciFailing }) {
  const thread = await discordBotRequest(botToken, `/channels/${threadId}`);
  const forum = await discordBotRequest(botToken, `/channels/${thread.parent_id}`);
  const tagIds = new Map((forum.available_tags || []).map((t) => [normalizeTagName(t.name), t.id]));
  const idOf = (name) => tagIds.get(normalizeTagName(name));

  const current = new Set(thread.applied_tags || []);
  const statusIds = STATUS_TAGS.map(idOf).filter(Boolean);
  const ciId = idOf(CI_FAILING_TAG);
  const labelTagIds = Object.values(LABEL_TAGS).map(idOf).filter(Boolean);
  const personTagIds = Object.values(PEOPLE_TAGS).map(idOf).filter(Boolean);
  const managed = new Set([...statusIds, ciId, ...labelTagIds, ...personTagIds].filter(Boolean));

  const currentStatus = statusIds.find((id) => current.has(id));
  const wantedStatus = status
    ? idOf(status)
    : currentStatus || idOf(issue.state === 'closed' ? 'Done' : 'Todo');
  const wantCi = ciFailing === undefined ? Boolean(ciId && current.has(ciId)) : ciFailing;
  const fromLabels = (issue.labels || []).map((l) => idOf(LABEL_TAGS[l.name.toLowerCase()]));
  const fromPeople = (issue.assignees || []).map((a) => idOf(PEOPLE_TAGS[a.login.toLowerCase()]));

  const next = [
    ...new Set(
      // People come before labels so the 5-tag limit drops a label tag first.
      [wantedStatus, wantCi ? ciId : null, ...fromPeople, ...fromLabels,...[...current].filter((id) => !managed.has(id))].filter(
        Boolean,
      ),
    ),
  ].slice(0, MAX_APPLIED_TAGS);

  if (next.length === current.size && next.every((id) => current.has(id))) {
    console.log(`Forum tags for thread ${threadId} already up to date.`);
    return;
  }

  // Archived threads can't be edited, so unarchive, set the tags, and archive again.
  const wasArchived = Boolean(thread.thread_metadata?.archived);
  await discordBotRequest(botToken, `/channels/${threadId}`, {
    method: 'PATCH',
    body: { applied_tags: next, ...(wasArchived ? { archived: false } : {}) },
  });
  if (wasArchived) {
    await discordBotRequest(botToken, `/channels/${threadId}`, { method: 'PATCH', body: { archived: true } });
  }
  const names = new Map((forum.available_tags || []).map((t) => [t.id, t.name]));
  console.log(`Set forum tags for thread ${threadId}: ${next.map((id) => names.get(id)).join(', ') || '(none)'}`);
}

// Tagging is optional and must never fail the sync: skip without a bot token, warn on errors.
async function syncTagsSafely(options) {
  const botToken = process.env.DISCORD_BOT_TOKEN?.trim();
  if (!botToken) {
    console.log('DISCORD_BOT_TOKEN is not set; skipping forum tag sync.');
    return;
  }
  try {
    await syncForumTags({ botToken, ...options });
  } catch (err) {
    console.log(`::warning::Forum tag sync failed: ${err.message}`);
  }
}

function buildCiEmbed(run, issueNumber) {
  const passed = run.conclusion === 'success';
  const failed = run.conclusion === 'failure' || run.conclusion === 'timed_out';
  const verdict = passed ? 'passed ✅' : failed ? 'failed ❌' : `finished: ${run.conclusion}`;
  const sha = (run.head_sha || '').slice(0, 7);
  const commitTitle = (run.head_commit?.message || '').split('\n')[0];
  return {
    title: truncate(`${run.name} ${verdict} on ${run.head_branch}`, MAX_EMBED_TITLE),
    url: run.html_url,
    description: truncate(`\`${sha}\` ${commitTitle}`, MAX_EMBED_DESC),
    color: passed ? COLORS.ciPassed : failed ? COLORS.ciFailed : COLORS.ciOther,
    ...(run.actor
      ? { author: { name: run.actor.login, url: run.actor.html_url, icon_url: run.actor.avatar_url } }
      : {}),
    footer: { text: `Issue #${issueNumber}` },
    timestamp: run.updated_at || new Date().toISOString(),
  };
}

async function syncCiResult({ webhookUrl, repo, token, run }) {
  if (!run) {
    console.log('workflow_run event has no run payload; skipping.');
    return;
  }
  // Only branch pushes: CI on a pull_request for the same branch would post twice.
  if (run.event !== 'push') {
    console.log(`Skipping CI run triggered by ${run.event}.`);
    return;
  }
  const match = (run.head_branch || '').match(ISSUE_BRANCH_RE);
  if (!match) {
    console.log(`Branch ${run.head_branch} is not an issue-NN branch; skipping.`);
    return;
  }
  if (!run.conclusion || run.conclusion === 'skipped') {
    console.log(`CI run conclusion is ${run.conclusion}; skipping.`);
    return;
  }

  const issueNumber = Number(match[1]);
  let issue;
  try {
    issue = await githubRequest(`/repos/${repo}/issues/${issueNumber}`, { token });
  } catch (err) {
    console.log(`Could not load issue #${issueNumber} (${err.message}); skipping.`);
    return;
  }
  if (issue.pull_request || issue.title === 'Contribution tracker') {
    console.log(`#${issueNumber} is not a tracked issue; skipping.`);
    return;
  }

  const threadId =
    extractThreadId(issue.body) || (await createThreadForIssue({ webhookUrl, repo, token, issue }));
  await postToDiscord(webhookUrl, { thread_id: threadId }, { embeds: [buildCiEmbed(run, issueNumber)] });
  console.log(`Posted CI ${run.conclusion} for ${run.head_branch} to thread ${threadId}`);

  const passed = run.conclusion === 'success';
  const failed = run.conclusion === 'failure' || run.conclusion === 'timed_out';
  await syncTagsSafely({
    threadId,
    issue,
    // A push to issue-NN means someone is working on it; leave closed issues as Done.
    status: issue.state === 'open' ? 'In Progress' : null,
    ciFailing: passed ? false : failed ? true : undefined,
  });
}

async function main() {
  const webhookUrl = process.env.DISCORD_FORUM_WEBHOOK_URL?.trim();
  if (!webhookUrl) {
    console.log('DISCORD_FORUM_WEBHOOK_URL is not set; skipping Discord sync.');
    return;
  }

  const eventName = process.env.GITHUB_EVENT_NAME;
  const eventPath = process.env.GITHUB_EVENT_PATH;
  const repo = process.env.GITHUB_REPOSITORY;
  const token = process.env.GITHUB_TOKEN;

  if (!eventPath || !repo || !token) {
    throw new Error('Missing required GitHub Actions environment variables.');
  }

  const payload = JSON.parse(fs.readFileSync(eventPath, 'utf8'));

  if (eventName === 'workflow_run') {
    await syncCiResult({ webhookUrl, repo, token, run: payload.workflow_run });
    return;
  }

  const eventIssue = payload.issue;
  if (!eventIssue) {
    console.log('Event has no issue payload; skipping.');
    return;
  }

  if (eventIssue.pull_request) {
    console.log(`Skipping pull request #${eventIssue.number}.`);
    return;
  }

  if (eventIssue.title === 'Contribution tracker') {
    console.log('Skipping automated Contribution tracker issue.');
    return;
  }

  // Fetch the latest issue body so we don't miss a marker written by a recent run.
  const latestIssue = await githubRequest(`/repos/${repo}/issues/${eventIssue.number}`, { token });
  let threadId = extractThreadId(latestIssue.body);

  if (eventName === 'issues' && payload.action === 'opened') {
    if (threadId) {
      console.log(`Issue #${latestIssue.number} already linked to thread ${threadId}; skipping.`);
      return;
    }
    const newThreadId = await createThreadForIssue({ webhookUrl, repo, token, issue: latestIssue });
    await syncTagsSafely({ threadId: newThreadId, issue: latestIssue, status: 'Todo' });
    return;
  }

  // Label changes and unassignments only update tags (no message), and only for issues that already have a thread.
  if (eventName === 'issues' && ['labeled', 'unlabeled', 'unassigned'].includes(payload.action)) {
    if (threadId) {
      await syncTagsSafely({ threadId, issue: latestIssue });
    } else {
      console.log(`Issue #${latestIssue.number} has no Discord thread; skipping label sync.`);
    }
    return;
  }

  // If an older issue didn't have a Discord thread yet, create one before posting the update.
  if (!threadId) {
    threadId = await createThreadForIssue({ webhookUrl, repo, token, issue: latestIssue });
  }

  if (eventName === 'issue_comment' && payload.action === 'created') {
    const { comment } = payload;
    await postToDiscord(
      webhookUrl,
      { thread_id: threadId },
      {
        embeds: [
          {
            description: truncate(comment.body, MAX_EMBED_DESC) || '_Empty comment_',
            url: comment.html_url,
            color: COLORS.comment,
            author: {
              name: `${comment.user.login} commented`,
              url: comment.html_url,
              icon_url: comment.user.avatar_url,
            },
            timestamp: comment.created_at,
          },
        ],
      },
    );
    console.log(`Posted comment on issue #${latestIssue.number} to thread ${threadId}`);
    return;
  }

  if (eventName === 'issues' && payload.action === 'closed') {
    const reason = latestIssue.state_reason === 'not_planned' ? 'as not planned' : 'as completed';
    await postToDiscord(
      webhookUrl,
      { thread_id: threadId },
      {
        embeds: [
          {
            title: `Issue #${latestIssue.number} closed ${reason}`,
            url: latestIssue.html_url,
            color: COLORS.closed,
            author: {
              name: payload.sender.login,
              url: payload.sender.html_url,
              icon_url: payload.sender.avatar_url,
            },
            timestamp: new Date().toISOString(),
          },
        ],
      },
    );
    console.log(`Posted closed status for issue #${latestIssue.number} to thread ${threadId}`);
    await syncTagsSafely({ threadId, issue: latestIssue, status: 'Done', ciFailing: false });
    return;
  }

  if (eventName === 'issues' && payload.action === 'reopened') {
    await postToDiscord(
      webhookUrl,
      { thread_id: threadId },
      {
        embeds: [
          {
            title: `Issue #${latestIssue.number} reopened`,
            url: latestIssue.html_url,
            color: COLORS.reopened,
            author: {
              name: payload.sender.login,
              url: payload.sender.html_url,
              icon_url: payload.sender.avatar_url,
            },
            timestamp: new Date().toISOString(),
          },
        ],
      },
    );
    console.log(`Posted reopened status for issue #${latestIssue.number} to thread ${threadId}`);
    await syncTagsSafely({ threadId, issue: latestIssue, status: 'Todo' });
    return;
  }

  if (eventName === 'issues' && payload.action === 'assigned' && payload.assignee) {
    await postToDiscord(
      webhookUrl,
      { thread_id: threadId },
      {
        embeds: [
          {
            description: `Assigned to **${payload.assignee.login}**`,
            url: latestIssue.html_url,
            color: COLORS.assigned,
            author: {
              name: payload.sender.login,
              url: payload.sender.html_url,
              icon_url: payload.sender.avatar_url,
            },
            timestamp: new Date().toISOString(),
          },
        ],
      },
    );
    console.log(`Posted assignment for issue #${latestIssue.number} to thread ${threadId}`);
    await syncTagsSafely({ threadId, issue: latestIssue });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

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
};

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
    await createThreadForIssue({ webhookUrl, repo, token, issue: latestIssue });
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
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

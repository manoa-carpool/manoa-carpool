const fields = new Map([
  ['estimated time to complete', 'estimatedMinutes'],
  ['estimated effort', 'estimatedMinutes'],
  ['estimator', 'estimator'],
  ['actual time to complete', 'actualMinutes'],
  ['coding effort', 'codingMinutes'],
  ['non-coding effort', 'nonCodingMinutes'],
  ['ai-assisted coding', 'aiCodingMinutes'],
  ['ai-assisted non-coding', 'aiNonCodingMinutes'],
]);

function stripMarkdown(value) {
  return value.replace(/\*\*|`/g, '').trim();
}

export function isMissingValue(raw) {
  const value = stripMarkdown(String(raw ?? ''));
  return /^(?:required before\b.*|not yet recorded|tbd|n\/a|\?|-|—)?$/i.test(value);
}

function roundMinutes(minutes) {
  return Math.round(minutes * 100) / 100;
}

function parseCoreDuration(text) {
  const cleaned = text
    .replace(/^(?:~|about\b|approximately\b|approx\.?)\s*/i, '')
    .replace(/\b(hours?|hrs?|minutes?|mins?|seconds?|secs?)\s+\1\b/gi, '$1')
    .trim();
  if (/^(?:0|none)$/i.test(cleaned)) return 0;

  const clock = cleaned.match(/^(\d+):(\d{2})(?::(\d{2}))?$/);
  if (clock) {
    if (clock[3] !== undefined) {
      return roundMinutes(Number(clock[1]) * 60 + Number(clock[2]) + Number(clock[3]) / 60);
    }
    return roundMinutes(Number(clock[1]) + Number(clock[2]) / 60);
  }

  const unitMatch = cleaned.match(
    /^(?:(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h)(?:\s*(?:and|,)?\s*)?)?(?:(\d+(?:\.\d+)?)\s*(?:minutes?|mins?|m)(?:\s*(?:and|,)?\s*)?)?(?:(\d+(?:\.\d+)?)\s*(?:seconds?|secs?|s))?$/i,
  );
  if (unitMatch && (unitMatch[1] || unitMatch[2] || unitMatch[3])) {
    const minutes = Number(unitMatch[1] ?? 0) * 60 + Number(unitMatch[2] ?? 0) + Number(unitMatch[3] ?? 0) / 60;
    return Number.isFinite(minutes) ? roundMinutes(minutes) : null;
  }

  return null;
}

export function parseDurationMinutes(raw, options = {}) {
  if (isMissingValue(raw)) return null;

  const full = stripMarkdown(String(raw));
  const withoutParens = full.replace(/(?:\s*\([^()]*\))+$/, '').trim();

  const direct = parseCoreDuration(withoutParens);
  if (direct !== null) return direct;

  const parenMatch = full.match(/\(([^()]+)\)/);
  if (parenMatch) {
    const leadingChunk = parenMatch[1].split(/[,;:]/)[0].trim();
    const fromParen = parseCoreDuration(leadingChunk);
    if (fromParen !== null) return fromParen;
  }

  const bareNumber = withoutParens.replace(/^(?:~|about\b|approximately\b|approx\.?)\s*/i, '').trim();
  if (options.defaultUnit === 'hours' && /^\d+(?:\.\d+)?$/.test(bareNumber)) {
    return roundMinutes(Number(bareNumber) * 60);
  }

  return null;
}

export function parseEffortBody(body) {
  const raw = Object.fromEntries(Array.from(fields.values(), (field) => [field, '']));
  const defaultUnits = {};
  const lines = typeof body === 'string' ? body.split(/\r?\n/) : [];
  let hasEffortSection = false;

  for (const line of lines) {
    if (/^\s*#{1,6}\s+effort tracking(?:\s|$)/i.test(stripMarkdown(line))) {
      hasEffortSection = true;
    }

    const match = line.match(/^\s*(?:[-*]\s+)?([^:]+):\s*(.*)$/);
    if (!match) continue;

    const rawLabel = stripMarkdown(match[1]);
    const label = rawLabel.replace(/\s*\([^()]*\)\s*$/, '').toLowerCase();
    const field = fields.get(label);
    if (field) {
      raw[field] = match[2].replace(/^\*\*(?=\s|$)/, '').trim();
      if (/\(\s*(?:hours?|hrs?)\s*\)/i.test(rawLabel)) {
        defaultUnits[field] = 'hours';
      }
    }
  }

  const effort = Object.fromEntries(Object.entries(raw).map(([field, value]) => [
    field,
    field === 'estimator'
      ? (isMissingValue(value) ? null : stripMarkdown(value))
      : parseDurationMinutes(value, { defaultUnit: defaultUnits[field] }),
  ]));
  return { ...effort, raw, hasEffortSection };
}

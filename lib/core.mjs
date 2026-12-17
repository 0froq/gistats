import { dayKey } from "./series.mjs";

const DAY_MS = 86400000;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

function utcMs(day) {
  return Date.parse(`${day}T00:00:00Z`);
}

function dayFromMs(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

function addDay(day, offset) {
  return dayFromMs(utcMs(day) + offset * DAY_MS);
}

function dayDiff(from, to) {
  return Math.round((utcMs(to) - utcMs(from)) / DAY_MS);
}

export function isValidDay(day) {
  if (typeof day !== "string" || !DAY_RE.test(day)) return false;
  const ms = utcMs(day);
  return !Number.isNaN(ms) && dayFromMs(ms) === day;
}

export function validateRangeInput(from, to) {
  if (from != null) {
    if (!isValidDay(from)) throw new RangeError(`Invalid from date: ${from}`);
  }
  if (to != null) {
    if (!isValidDay(to)) throw new RangeError(`Invalid to date: ${to}`);
  }
  if (from != null && to != null && from > to) {
    throw new RangeError("from must be on or before to");
  }
  return { from: from ?? null, to: to ?? null };
}

function emptyFlow(length) {
  return {
    open: new Array(length).fill(0),
    created: new Array(length).fill(0),
    closed: new Array(length).fill(0),
  };
}

function buildFlow(items, startDay, endDay) {
  const length = dayDiff(startDay, endDay) + 1;
  const events = new Map();
  for (const item of items) {
    if (item.c) {
      const d = dayKey(item.c);
      const entry = events.get(d) || { created: 0, closed: 0 };
      entry.created += 1;
      events.set(d, entry);
    }
    if (item.x) {
      const d = dayKey(item.x);
      const entry = events.get(d) || { created: 0, closed: 0 };
      entry.closed += 1;
      events.set(d, entry);
    }
  }
  const flow = emptyFlow(length);
  let open = 0;
  for (let i = 0; i < length; i++) {
    const day = addDay(startDay, i);
    const entry = events.get(day);
    const created = entry ? entry.created : 0;
    const closed = entry ? entry.closed : 0;
    flow.created[i] = created;
    flow.closed[i] = closed;
    open += created - closed;
    if (open < 0) open = 0;
    flow.open[i] = open;
  }
  return flow;
}

export function buildRepoDaily(items, options = {}) {
  const {
    repo = null,
    generatedAt = new Date().toISOString(),
    endDate,
  } = options;
  const list = Array.isArray(items) ? items : [];
  const requestedEnd = endDate ? dayKey(endDate) : dayKey(generatedAt);
  if (!isValidDay(requestedEnd)) {
    throw new RangeError(`Invalid end date: ${requestedEnd}`);
  }

  let startDay = null;
  for (const item of list) {
    for (const value of [item.c, item.x]) {
      if (!value) continue;
      const d = dayKey(value);
      if (!isValidDay(d)) continue;
      if (startDay == null || d < startDay) startDay = d;
    }
  }
  if (startDay == null) startDay = requestedEnd;
  const endDay = startDay > requestedEnd ? startDay : requestedEnd;

  const issueItems = list.filter((item) => !item.p);
  const prItems = list.filter((item) => item.p);

  return {
    repo,
    generatedAt,
    startDay,
    endDay,
    issues: buildFlow(issueItems, startDay, endDay),
    prs: buildFlow(prItems, startDay, endDay),
  };
}

function toPoints(days, values) {
  return days.map((d, i) => ({ d, v: values[i] ?? 0 }));
}

export function sliceTimeline(data, options = {}) {
  const { from, to } = validateRangeInput(options.from, options.to);
  const startDay = data.startDay;
  const endDay = data.endDay;
  const clamp = (day) => (day < startDay ? startDay : day > endDay ? endDay : day);
  const effectiveFrom = clamp(from ?? startDay);
  const effectiveTo = clamp(to ?? endDay);
  const startIndex = dayDiff(startDay, effectiveFrom);
  const endIndex = dayDiff(startDay, effectiveTo);
  const days = [];
  for (let i = startIndex; i <= endIndex; i++) days.push(addDay(startDay, i));

  const packageFlow = (flow) => ({
    open: toPoints(days, flow.open.slice(startIndex, endIndex + 1)),
    created: toPoints(days, flow.created.slice(startIndex, endIndex + 1)),
    closed: toPoints(days, flow.closed.slice(startIndex, endIndex + 1)),
  });

  return {
    repo: data.repo,
    generatedAt: data.generatedAt,
    from: effectiveFrom,
    to: effectiveTo,
    issues: packageFlow(data.issues),
    prs: packageFlow(data.prs),
  };
}

function sum(values) {
  let total = 0;
  for (const value of values) total += value;
  return total;
}

export function repoMetadata(data) {
  return {
    repo: data.repo,
    generatedAt: data.generatedAt,
    firstDay: data.startDay,
    lastDay: data.endDay,
    counts: {
      issues: sum(data.issues.created),
      prs: sum(data.prs.created),
      openIssues: data.issues.open.at(-1) ?? 0,
      openPrs: data.prs.open.at(-1) ?? 0,
    },
  };
}

export function buildIndexEntry(data) {
  const meta = repoMetadata(data);
  return {
    repo: meta.repo,
    generatedAt: meta.generatedAt,
    openIssues: meta.counts.openIssues,
    openPrs: meta.counts.openPrs,
    lastDay: meta.lastDay,
  };
}

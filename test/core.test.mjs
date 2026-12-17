import test from "node:test";
import assert from "node:assert/strict";
import {
  buildSeries,
  buildRepoDaily,
  sliceTimeline,
  repoMetadata,
  buildIndexEntry,
  validateRangeInput,
} from "../index.mjs";

const items = [
  { c: "2026-01-01T10:00:00Z", x: "2026-01-03T05:00:00Z", p: false },
  { c: "2026-01-02T23:59:59Z", x: null, p: false },
  { c: "2026-01-02T01:00:00Z", x: "2026-01-02T02:00:00Z", p: true },
];

const data = buildRepoDaily(items, {
  repo: "acme/app",
  generatedAt: "2026-01-04T00:00:00Z",
  endDate: "2026-01-04",
});

test("buildRepoDaily aggregates UTC daily flow and stock by type", () => {
  assert.equal(data.repo, "acme/app");
  assert.equal(data.startDay, "2026-01-01");
  assert.equal(data.endDay, "2026-01-04");
  assert.deepEqual(data.issues.created, [1, 1, 0, 0]);
  assert.deepEqual(data.issues.closed, [0, 0, 1, 0]);
  assert.deepEqual(data.issues.open, [1, 2, 1, 1]);
  assert.deepEqual(data.prs.created, [0, 1, 0, 0]);
  assert.deepEqual(data.prs.closed, [0, 1, 0, 0]);
  assert.deepEqual(data.prs.open, [0, 0, 0, 0]);
});

test("buildRepoDaily returns one zero day for an empty repo", () => {
  const empty = buildRepoDaily([], {
    repo: "acme/empty",
    generatedAt: "2026-02-03T12:00:00Z",
    endDate: "2026-02-03",
  });
  assert.equal(empty.startDay, "2026-02-03");
  assert.equal(empty.endDay, "2026-02-03");
  assert.deepEqual(empty.issues, { open: [0], created: [0], closed: [0] });
  assert.deepEqual(empty.prs, { open: [0], created: [0], closed: [0] });
});

test("buildSeries keeps the prototype stock curve for an issue list", () => {
  const series = buildSeries(items.filter((x) => !x.p), "2026-01-04");
  assert.deepEqual(series.points, [
    { d: "2026-01-01", v: 1 },
    { d: "2026-01-02", v: 2 },
    { d: "2026-01-03", v: 1 },
    { d: "2026-01-04", v: 1 },
  ]);
  assert.deepEqual(series.peak, { v: 2, d: "2026-01-02" });
  assert.deepEqual(series.end, { v: 1, d: "2026-01-04" });
});

test("sliceTimeline returns the full API response shape by default", () => {
  const out = sliceTimeline(data);
  assert.equal(out.repo, "acme/app");
  assert.equal(out.generatedAt, "2026-01-04T00:00:00Z");
  assert.equal(out.from, "2026-01-01");
  assert.equal(out.to, "2026-01-04");
  assert.deepEqual(out.issues.open, [
    { d: "2026-01-01", v: 1 },
    { d: "2026-01-02", v: 2 },
    { d: "2026-01-03", v: 1 },
    { d: "2026-01-04", v: 1 },
  ]);
  assert.deepEqual(out.issues.created, [
    { d: "2026-01-01", v: 1 },
    { d: "2026-01-02", v: 1 },
    { d: "2026-01-03", v: 0 },
    { d: "2026-01-04", v: 0 },
  ]);
  assert.deepEqual(out.prs.closed, [
    { d: "2026-01-01", v: 0 },
    { d: "2026-01-02", v: 1 },
    { d: "2026-01-03", v: 0 },
    { d: "2026-01-04", v: 0 },
  ]);
});

test("sliceTimeline selects and clamps the requested range", () => {
  const mid = sliceTimeline(data, { from: "2026-01-02", to: "2026-01-03" });
  assert.equal(mid.from, "2026-01-02");
  assert.equal(mid.to, "2026-01-03");
  assert.deepEqual(mid.issues.open, [
    { d: "2026-01-02", v: 2 },
    { d: "2026-01-03", v: 1 },
  ]);
  assert.deepEqual(mid.issues.closed, [
    { d: "2026-01-02", v: 0 },
    { d: "2026-01-03", v: 1 },
  ]);

  const clamped = sliceTimeline(data, { from: "2025-12-01", to: "2026-02-01" });
  assert.equal(clamped.from, "2026-01-01");
  assert.equal(clamped.to, "2026-01-04");
  assert.equal(clamped.issues.open.length, 4);

  const openEnded = sliceTimeline(data, { from: "2026-01-03" });
  assert.equal(openEnded.from, "2026-01-03");
  assert.equal(openEnded.to, "2026-01-04");
  assert.equal(openEnded.issues.open.length, 2);
});

test("sliceTimeline rejects malformed dates and reversed ranges", () => {
  assert.throws(() => sliceTimeline(data, { from: "2026-1-1" }), RangeError);
  assert.throws(() => sliceTimeline(data, { to: "2026-02-30" }), RangeError);
  assert.throws(
    () => sliceTimeline(data, { from: "2026-01-03", to: "2026-01-02" }),
    RangeError,
  );
  assert.deepEqual(validateRangeInput(null, undefined), { from: null, to: null });
});

test("repoMetadata and buildIndexEntry derive counts from daily data", () => {
  assert.deepEqual(repoMetadata(data), {
    repo: "acme/app",
    generatedAt: "2026-01-04T00:00:00Z",
    firstDay: "2026-01-01",
    lastDay: "2026-01-04",
    counts: { issues: 2, prs: 1, openIssues: 1, openPrs: 0 },
  });
  assert.deepEqual(buildIndexEntry(data), {
    repo: "acme/app",
    generatedAt: "2026-01-04T00:00:00Z",
    openIssues: 1,
    openPrs: 0,
    lastDay: "2026-01-04",
  });
});

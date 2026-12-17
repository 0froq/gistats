const state = {
  mode: "issues",
  payload: null,
  repo: "vuejs/language-tools",
  loadSeq: 0,
};

const el = {
  form: document.getElementById("repoForm"),
  input: document.getElementById("repoInput"),
  loadBtn: document.getElementById("loadBtn"),
  pickList: document.getElementById("pickList"),
  repoName: document.getElementById("repoName"),
  repoMeta: document.getElementById("repoMeta"),
  heroNum: document.getElementById("heroNum"),
  heroLabel: document.getElementById("heroLabel"),
  chart: document.getElementById("chart"),
  chartEmpty: document.getElementById("chartEmpty"),
  statPeak: document.getElementById("statPeak"),
  statNow: document.getElementById("statNow"),
  statSource: document.getElementById("statSource"),
  limitNote: document.getElementById("limitNote"),
  toast: document.getElementById("toast"),
};

const LIMITATION_TEXT =
  "Stock is approximated from created_at and closed_at only. Reopen history is not reconstructed.";

function toast(msg) {
  el.toast.hidden = false;
  el.toast.textContent = msg;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { el.toast.hidden = true; }, 4200);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function fmtDate(isoDay) {
  if (!isoDay) return "—";
  const [y, m, d] = isoDay.split("-").map(Number);
  const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  return `${d} ${months[m - 1]} ${y}`;
}

function niceMax(v) {
  if (v <= 0) return 10;
  if (v <= 10) return 10;
  if (v <= 50) return Math.ceil(v / 10) * 10;
  if (v <= 100) return Math.ceil(v / 20) * 20;
  if (v <= 400) return Math.ceil(v / 100) * 100;
  const step = 10 ** Math.floor(Math.log10(v));
  return Math.ceil(v / step) * step;
}

function seriesFromPoints(points) {
  if (!points || !points.length) return { points: [], peak: null, end: null };
  let peak = { v: -1, d: null };
  for (const point of points) {
    if (point.v > peak.v) peak = { v: point.v, d: point.d };
  }
  return { points, peak, end: points.at(-1) };
}

function totalCreated(series) {
  return (series?.created ?? []).reduce((sum, point) => sum + point.v, 0);
}

function seriesForMode() {
  if (!state.payload) return null;
  return state.mode === "prs" ? state.payload.prs : state.payload.issues;
}

function renderChart() {
  const series = seriesForMode();
  const svg = el.chart;
  svg.innerHTML = "";
  if (!series || !series.points?.length) {
    el.chartEmpty.hidden = false;
    return;
  }
  el.chartEmpty.hidden = true;

  const W = 1000, H = 420;
  const pad = { l: 52, r: 24, t: 28, b: 40 };
  const plotW = W - pad.l - pad.r;
  const plotH = H - pad.t - pad.b;
  const pts = series.points;
  const t0 = new Date(pts[0].d + "T00:00:00Z").getTime();
  const t1 = new Date(pts.at(-1).d + "T00:00:00Z").getTime();
  const yMax = niceMax(Math.max(series.peak?.v || 0, 1));
  const accent = state.mode === "prs" ? "#3b82f6" : "#42b883";
  const fill = state.mode === "prs" ? "rgba(59,130,246,0.13)" : "rgba(66,184,131,0.15)";

  const xOf = (d) => pad.l + ((new Date(d + "T00:00:00Z").getTime() - t0) / Math.max(t1 - t0, 1)) * plotW;
  const yOf = (v) => pad.t + plotH - (v / yMax) * plotH;

  const ns = "http://www.w3.org/2000/svg";
  const add = (name, attrs) => {
    const node = document.createElementNS(ns, name);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    svg.appendChild(node);
    return node;
  };

  // grid + y labels
  const steps = yMax <= 50 ? 5 : 4;
  for (let i = 0; i <= steps; i++) {
    const v = Math.round((yMax / steps) * i);
    const y = yOf(v);
    add("line", { x1: pad.l, y1: y, x2: W - pad.r, y2: y, stroke: "#e2e8f0", "stroke-width": "1" });
    add("text", {
      x: pad.l - 10, y: y + 4, "text-anchor": "end", fill: "#94a3b8",
      "font-size": "12", "font-family": "ui-sans-serif, system-ui, sans-serif",
    }).textContent = String(v);
  }

  // years
  const y0 = Number(pts[0].d.slice(0, 4));
  const y1 = Number(pts.at(-1).d.slice(0, 4));
  for (let y = y0; y <= y1; y++) {
    const d = `${y}-01-01`;
    const x = xOf(d < pts[0].d ? pts[0].d : d);
    add("text", {
      x, y: H - 14, "text-anchor": "middle", fill: "#94a3b8",
      "font-size": "12", "font-family": "ui-sans-serif, system-ui, sans-serif",
    }).textContent = String(y);
  }

  const line = pts.map((p, i) => `${i ? "L" : "M"}${xOf(p.d).toFixed(1)},${yOf(p.v).toFixed(1)}`).join(" ");
  const area = `${line} L${xOf(pts.at(-1).d).toFixed(1)},${(pad.t + plotH).toFixed(1)} L${xOf(pts[0].d).toFixed(1)},${(pad.t + plotH).toFixed(1)} Z`;
  add("path", { d: area, fill });
  add("path", { d: line, fill: "none", stroke: accent, "stroke-width": "2.6", "stroke-linejoin": "round", "stroke-linecap": "round" });

  const mark = (p, label, preferLeft) => {
    if (!p) return;
    const x = xOf(p.d), y = yOf(p.v);
    add("circle", { cx: x, cy: y, r: 4.5, fill: "#0f172a" });
    add("circle", { cx: x, cy: y, r: 2.2, fill: "#fff" });
    const tw = Math.max(120, label.length * 7.2);
    let bx = preferLeft ? x - tw - 8 : x - tw / 2;
    let by = y - 36;
    if (bx < pad.l) bx = x + 10;
    if (bx + tw > W - pad.r) bx = W - pad.r - tw;
    if (by < 4) by = y + 12;
    add("rect", { x: bx, y: by, width: tw, height: 24, rx: 7, fill: "#0f172a" });
    add("text", {
      x: bx + tw / 2, y: by + 16, "text-anchor": "middle", fill: "#fff",
      "font-size": "12", "font-weight": "600", "font-family": "ui-sans-serif, system-ui, sans-serif",
    }).textContent = label;
  };

  if (series.peak) mark(series.peak, `${series.peak.v} · ${fmtDate(series.peak.d)}`, false);
  if (series.end) mark(series.end, `${series.end.v} · ${fmtDate(series.end.d)}`, true);
}

function render() {
  const p = state.payload;
  if (!p) return;
  const series = seriesForMode();
  const isPr = state.mode === "prs";
  el.repoName.textContent = p.repo;
  el.repoMeta.textContent = `${p.endDate} · ${p.counts.issues} issues · ${p.counts.prs} PRs`;
  el.heroNum.textContent = String(series?.end?.v ?? "—");
  el.heroNum.classList.toggle("prs", isPr);
  el.heroLabel.textContent = isPr ? "open PRs" : "open issues";
  el.statPeak.textContent = series?.peak ? `${series.peak.v} · ${fmtDate(series.peak.d)}` : "—";
  el.statNow.textContent = series?.end ? `${series.end.v} · ${fmtDate(series.end.d)}` : "—";
  el.statSource.textContent = p.refreshing ? "refreshing" : "api";
  el.limitNote.textContent = p.limitation || LIMITATION_TEXT;
  renderChart();
}

async function fetchTimeline(repo, seq) {
  const [owner, name] = repo.split("/");
  const url = `/v1/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/timeline`;
  for (let attempt = 0; attempt < 30; attempt++) {
    const res = await fetch(url);
    const data = await res.json();
    if (res.status === 202) {
      const seconds = Math.max(1, Number(data.retryAfterSeconds) || 10);
      toast(`${repo} is being fetched, retrying in ${seconds}s`);
      await sleep(seconds * 1000);
      if (seq !== state.loadSeq) return null;
      continue;
    }
    if (!res.ok) {
      throw new Error(data?.error?.message || data?.error?.code || res.statusText);
    }
    return data;
  }
  throw new Error("Still fetching, try again later");
}

async function loadRepo(repo) {
  const id = String(repo || "").trim();
  if (!/^[^/\s]+\/[^/\s]+$/.test(id)) {
    toast("Use owner/repo");
    return;
  }
  state.repo = id;
  el.input.value = id;
  const seq = ++state.loadSeq;
  el.loadBtn.disabled = true;
  el.loadBtn.textContent = "Loading…";
  document.querySelectorAll(".pick").forEach((n) => n.classList.toggle("active", n.dataset.repo === id));
  try {
    const data = await fetchTimeline(id, seq);
    if (!data || seq !== state.loadSeq) return;
    const issues = seriesFromPoints(data.issues?.open);
    const prs = seriesFromPoints(data.prs?.open);
    state.payload = {
      repo: data.repo,
      endDate: data.to,
      generatedAt: data.generatedAt,
      counts: {
        issues: totalCreated(data.issues),
        prs: totalCreated(data.prs),
      },
      issues,
      prs,
      refreshing: !!data.refreshing,
      limitation: LIMITATION_TEXT,
    };
    render();
  } catch (e) {
    if (seq === state.loadSeq) toast(e.message || String(e));
  } finally {
    if (seq === state.loadSeq) {
      el.loadBtn.disabled = false;
      el.loadBtn.textContent = "Load";
    }
  }
}

async function loadPicks() {
  try {
    const res = await fetch("/v1/repos");
    const data = await res.json();
    el.pickList.innerHTML = "";
    for (const r of data.repos || []) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "pick";
      b.dataset.repo = r.repo;
      b.textContent = `${r.repo} · ${r.openIssues} iss / ${r.openPrs} pr`;
      b.addEventListener("click", () => loadRepo(r.repo));
      el.pickList.appendChild(b);
    }
  } catch (error) {
    toast(error.message || String(error));
  }
}

el.form.addEventListener("submit", (e) => {
  e.preventDefault();
  loadRepo(el.input.value);
});

document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((t) => {
      const on = t === tab;
      t.classList.toggle("active", on);
      t.setAttribute("aria-selected", on ? "true" : "false");
    });
    state.mode = tab.dataset.mode;
    render();
  });
});

const boot = new URLSearchParams(location.search);
const bootRepo = boot.get("repo");
const bootMode = boot.get("mode");
if (bootMode === "prs" || bootMode === "issues") {
  state.mode = bootMode;
  document.querySelectorAll(".tab").forEach((t) => {
    const on = t.dataset.mode === state.mode;
    t.classList.toggle("active", on);
    t.setAttribute("aria-selected", on ? "true" : "false");
  });
}
if (bootRepo) state.repo = bootRepo;
el.input.value = state.repo;

await loadPicks();
await loadRepo(state.repo);

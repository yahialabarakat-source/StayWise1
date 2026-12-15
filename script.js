"use strict";
// After you deploy the backend, replace this with your server address,
// for example "https://staywise-api.onrender.com" (no slash at the end).
const API_URL = "https://staywise-api-v2.onrender.com";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = n => Math.round(n).toLocaleString("en-US");
const pct = n => (n * 100).toFixed(1) + "%";
const full = m => { const [y, mo] = m.split("-").map(Number); return new Date(y, mo - 1, 1).toLocaleString("en-US", { month: "long", year: "numeric" }); };
const ml = m => { const [y, mo] = m.split("-").map(Number); return new Date(y, mo - 1, 1).toLocaleString("en-US", { month: "short" }) + " ’" + String(y).slice(2); };
const dim = m => { const [y, mo] = m.split("-").map(Number); return new Date(y, mo, 0).getDate(); };

/* ---------- Navigation ---------- */
const views = $$(".view"), nav = $("#nav"), menuBtn = $("#menuBtn");
function route() {
  const id = location.hash.slice(1), t = views.some(v => v.id === id) ? id : "dashboard";
  views.forEach(v => v.hidden = v.id !== t);
  $$("#nav a").forEach(a => a.classList.toggle("active", a.dataset.view === t));
  nav.classList.remove("open");
  menuBtn.setAttribute("aria-expanded", "false");
  window.scrollTo(0, 0);
}
addEventListener("hashchange", route);
menuBtn.addEventListener("click", () => menuBtn.setAttribute("aria-expanded", String(nav.classList.toggle("open"))));

/* ---------- Events (saved in this browser only) ---------- */
const KEY = "staywise-events";
let events = [];
try { events = JSON.parse(localStorage.getItem(KEY) || "[]"); if (!Array.isArray(events)) events = []; } catch (e) { events = []; }
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(events)); } catch (e) { /* storage unavailable */ } };
const IMPACT = { up2: ["High increase", "up"], up1: ["Moderate increase", "up"], flat: ["Low or neutral", "flat"], down: ["Likely decrease", "down"] };
const AKEY = "staywise-assume", AIDS = { up2: "aUp2", up1: "aUp1", flat: "aFlat", down: "aDown" };
try { const a = JSON.parse(localStorage.getItem(AKEY) || "{}"); Object.entries(AIDS).forEach(([k, id]) => { if (a[k] !== undefined && a[k] !== "" && Number.isFinite(+a[k])) $("#" + id).value = a[k]; }); } catch (e) { /* ignore */ }
const assumed = () => Object.fromEntries(Object.entries(AIDS).map(([k, id]) => [k, Number($("#" + id).value) || 0]));
function markStale() { if (result) { result.stale = true; renderFc(); saveState(); } }
Object.values(AIDS).forEach(id => $("#" + id).addEventListener("input", () => { try { localStorage.setItem(AKEY, JSON.stringify(assumed())); } catch (e) { /* ignore */ } markStale(); }));

function renderEvents() {
  const box = $("#eventList");
  $("#eventCount").textContent = events.length;
  if (!events.length) { box.innerHTML = `<div class="empty">No events yet. Use the form to add a conference, public holiday or local occasion.</div>`; return; }
  let cur = "", h = "";
  [...events].sort((a, b) => a.date.localeCompare(b.date)).forEach(e => {
    const d = new Date(e.date + "T00:00:00"), m = d.toLocaleString("en-US", { month: "long", year: "numeric" }), im = IMPACT[e.impact] || IMPACT.flat;
    if (m !== cur) { cur = m; h += `<h3 class="month">${m}</h3>`; }
    h += `<article class="event"><div class="date"><b>${d.getDate()}</b><span>${d.toLocaleString("en-US", { weekday: "short" })}</span></div>
      <div class="ebody"><h4>${esc(e.name)}</h4><p><span class="tag">${esc(e.type)}</span> <span class="tag ${im[1]}">${im[0]}</span></p>${e.desc ? `<p class="muted">${esc(e.desc)}</p>` : ""}</div>
      <button class="icon" data-del="${e.id}" aria-label="Delete ${esc(e.name)}">&#10005;</button></article>`;
  });
  box.innerHTML = h;
}
$("#eventForm").addEventListener("submit", ev => {
  ev.preventDefault();
  const fd = new FormData(ev.target), name = String(fd.get("name")).trim(), date = String(fd.get("date")), err = $("#eventError");
  if (!name || !/^\d{4}-\d{2}-\d{2}$/.test(date)) { err.textContent = "Enter an event name and a date before adding the event."; err.hidden = false; return; }
  err.hidden = true;
  events.push({ id: Date.now(), name, date, type: fd.get("type"), impact: fd.get("impact"), desc: String(fd.get("desc")).trim() });
  persist(); renderEvents(); markStale(); ev.target.reset();
});
$("#eventList").addEventListener("click", ev => {
  const b = ev.target.closest("[data-del]");
  if (!b) return;
  events = events.filter(e => String(e.id) !== b.dataset.del);
  persist(); renderEvents(); markStale();
});

/* ---------- SVG chart (no libraries) ---------- */
function chart(el, s) {
  const hist = s.history.slice(-36), fc = s.forecast, HN = hist.length, N = HN + fc.length;
  const W = 640, H = 290, L = 62, R = 14, T = 14, B = 34, pw = W - L - R, ph = H - T - B;
  const max = Math.max(...hist.map(p => p[1]), ...fc.map(p => p[3]), 1);
  const mag = 10 ** Math.floor(Math.log10(max)), top = Math.ceil(max / mag * 2) / 2 * mag;
  const x = i => L + i * pw / (N - 1), y = n => T + ph - n / top * ph, last = hist[HN - 1][1];
  let g = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Chart of monthly room-night history followed by the forecast and its likely range">`;
  for (let k = 0; k <= 4; k++) {
    const n = top * k / 4;
    g += `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(n)}" y2="${y(n)}"/><text class="ax" x="${L - 8}" y="${y(n) + 4}" text-anchor="end">${fmt(n)}</text>`;
  }
  const up = [`${x(HN - 1)},${y(last)}`].concat(fc.map((p, j) => `${x(HN + j)},${y(p[3])}`));
  const lo = fc.map((p, j) => `${x(HN + j)},${y(p[2])}`).reverse();
  g += `<polygon class="band" points="${up.concat(lo).join(" ")}"/>`;
  g += `<line class="split" x1="${x(HN - 1)}" x2="${x(HN - 1)}" y1="${T}" y2="${T + ph}"/><text class="ax" x="${x(HN - 1) + 6}" y="${T + 10}">Forecast</text>`;
  g += `<polyline class="hist" points="${hist.map((p, i) => `${x(i)},${y(p[1])}`).join(" ")}"/>`;
  g += `<polyline class="fc" points="${[`${x(HN - 1)},${y(last)}`].concat(fc.map((p, j) => `${x(HN + j)},${y(p[1])}`)).join(" ")}"/>`;
  const names = hist.map(p => p[0]).concat(fc.map(p => p[0])), step = Math.ceil(N / 9);
  names.forEach((m, i) => { if (i % step === 0) g += `<text class="ax" x="${x(i)}" y="${H - 10}" text-anchor="middle">${ml(m)}</text>`; });
  el.innerHTML = g + "</svg>";
}

/* ---------- Showing results ---------- */
let result = null;
const seriesFor = key => !result ? undefined : key === "All" ? result.series.All : key.startsWith("board:") ? (result.boards || {})[key.slice(6)] : key.startsWith("room:") ? result.series[key.slice(5)] : undefined;
const DEFAULTS = { nPeriod: "Appears after you run a forecast", nDemand: "Appears after you run a forecast", nOcc: "Needs total rooms on the Historical Data page", nRev: "Needs a revenue column", kCovNote: `Add a CSV on the <a href="#data">Historical Data</a> page.` };

function render() {
  const has = !!result;
  $("#fcBody").hidden = !has; $("#fcEmpty").hidden = has;
  $("#tbBody").hidden = !has; $("#tbEmpty").hidden = has;
  if (!has) {
    ["kPeriod", "kDemand", "kOcc", "kRev"].forEach(id => { $("#" + id).textContent = "-"; });
    $("#kCov").textContent = "None yet";
    Object.entries(DEFAULTS).forEach(([id, t]) => { $("#" + id).innerHTML = t; });
    $("#chartDash").innerHTML = `<div class="empty">No forecast yet. Add a CSV on the Historical Data page and run a forecast.</div>`;
    return;
  }
  const all = result.series.All, f0 = all.demand.forecast[0], meta = result.meta;
  const months = all.demand.forecast, first = months[0][0], last = months[months.length - 1][0];
  $("#kPeriod").textContent = full(first) + (first === last ? "" : " to " + full(last));
  $("#nPeriod").textContent = `Starts 1 ${full(first)}, ends ${dim(last)} ${full(last)}`;
  $("#kDemand").textContent = fmt(f0[1]);
  $("#nDemand").textContent = "Forecast for " + ml(f0[0]) + (all.demand.effect_pct[0] ? " (includes event effects)" : "");
  $("#kOcc").textContent = result.rooms > 0 ? pct(f0[1] / (result.rooms * dim(f0[0]))) : "n/a";
  $("#nOcc").textContent = result.rooms > 0 ? "Forecast for " + ml(f0[0]) : DEFAULTS.nOcc;
  $("#kRev").textContent = all.revenue ? fmt(all.revenue.forecast[0][1]) : "n/a";
  $("#nRev").textContent = all.revenue ? "Forecast for " + ml(f0[0]) : DEFAULTS.nRev;
  $("#kCov").textContent = ml(meta.start) + " to " + ml(meta.end);
  $("#kCovNote").innerHTML = `${meta.months} months in ${esc(result.file)}` + (meta.dropped_partial_month ? `. ${ml(meta.dropped_partial_month)} was left out because it is incomplete.` : "");
  chart($("#chartDash"), all.demand);
  const sel = $("#roomType"), sel2 = $("#roomType2"), keep = sel.value, rooms = Object.keys(result.series).filter(k => k !== "All"), boards = Object.keys(result.boards || {});
  const group = (label, pre, names) => names.length ? `<optgroup label="${label}">${names.map(k => `<option value="${pre}${esc(k)}">${esc(k)}</option>`).join("")}</optgroup>` : "";
  sel.innerHTML = `<option value="All">All rooms combined</option>` + group("Room types", "room:", rooms) + group("Board types", "board:", boards);
  sel2.innerHTML = sel.innerHTML;
  sel.value = sel2.value = seriesFor(keep) ? keep : "All";
  renderFc();
}

function renderFc() {
  const key = $("#roomType").value, s = seriesFor(key) || result.series.All, rev = s.revenue ? s.revenue.forecast : null;
  chart($("#chartFc"), s.demand);
  $("#monthRows").innerHTML = s.demand.forecast.map((p, j) => {
    const occ = result.rooms > 0 ? pct(p[1] / (result.rooms * dim(p[0]))) : "n/a";
    const ep = s.demand.effect_pct[j];
    return `<tr><td>${full(p[0])}</td><td>${fmt(p[1])}</td><td>${fmt(s.demand.baseline[j])}</td><td>${ep ? (ep > 0 ? "+" : "") + ep + "%" : "none"}</td><td>${fmt(p[2])} to ${fmt(p[3])}</td><td>${occ}</td><td>${rev ? fmt(rev[j][1]) : "n/a"}</td></tr>`;
  }).join("");
  // For one room or board type, the same division gives its share of the whole hotel's capacity.
  $("#occHead").textContent = key === "All" ? "Occupancy" : "Share of hotel capacity";
  const over = result.rooms > 0 && result.series.All.demand.forecast.some(p => p[1] > result.rooms * dim(p[0]));
  $("#occNote").textContent = !(result.rooms > 0) ? "Enter the total rooms above to see occupancy."
    : over ? "Occupancy is above 100% in at least one month, so the total rooms number is probably too low (or the data counts more than the rooms you entered)."
    : key === "All" ? "" : "This is the part of all hotel rooms used by this type. It is not how full this type's own rooms are.";
  const a = s.demand.accuracy;
  $("#acc").innerHTML = a
    ? `<strong>Accuracy test.</strong> The last ${a.months_tested} months were hidden and forecast again, without event adjustments. The model was off by ${a.model_error_pct}% on average. The simple “same month last year” method was off by ${a.baseline_error_pct}%. ${a.model_error_pct < a.baseline_error_pct ? "The model did better on this test." : "The model did not beat the simple method on this test, so treat these forecasts with extra caution."} Past accuracy does not guarantee future accuracy.`
    : `<strong>No accuracy test.</strong> At least 30 months of history are needed to test the model on past months. Treat these forecasts with caution.`;
  const tn = $("#thinNote"); tn.hidden = !s.thin; tn.textContent = s.thin || "";
  const types = Object.keys(result.series).filter(k => k !== "All");
  $("#roomHead").textContent = "Room types for " + full(result.series.All.demand.forecast[0][0]);
  $("#roomRows").innerHTML = types.length ? types.map(k => {
    const t = result.series[k];
    return `<tr><td>${esc(k)}</td><td>${fmt(t.demand.forecast[0][1])}</td><td>${t.revenue ? fmt(t.revenue.forecast[0][1]) : "n/a"}</td><td>${t.demand.accuracy ? t.demand.accuracy.model_error_pct + "%" : "n/a"}</td></tr>`;
  }).join("") : `<tr><td colspan="4">No room type column was chosen.</td></tr>`;
  $("#skipped").textContent = Object.entries(result.skipped).map(([k, v]) => `${k}: ${v}`).join(" ");
  const bk = Object.keys(result.boards || {}), bs = result.skipped_boards || {};
  $("#boardCard").hidden = !bk.length && !Object.keys(bs).length;
  $("#boardHead").textContent = "Board types for " + full(result.series.All.demand.forecast[0][0]);
  $("#boardRows").innerHTML = bk.length ? bk.map(k => {
    const t = result.boards[k];
    return `<tr><td>${esc(k)}</td><td>${fmt(t.demand.forecast[0][1])}</td><td>${t.revenue ? fmt(t.revenue.forecast[0][1]) : "n/a"}</td><td>${t.demand.accuracy ? t.demand.accuracy.model_error_pct + "%" : "n/a"}</td><td>${t.thin ? "Rough: low or uneven volume" : ""}</td></tr>`;
  }).join("") : `<tr><td colspan="5">No board type could be forecast.</td></tr>`;
  $("#boardSkipped").textContent = Object.entries(bs).map(([k, v]) => `${k}: ${v}`).join(" ");
  const lv = { up2: "High increase", up1: "Moderate increase", flat: "Low or neutral", down: "Likely decrease" };
  $("#effects").textContent = (result.stale ? "Your events or assumptions changed after this forecast. Run the forecast again on the Historical Data page to include the changes. " : "")
    + (result.events_applied ? `${result.events_applied} listed event(s) fall in the forecast months. ` : "No listed events fall in the forecast months, so the forecast has no event adjustment. ")
    + "Effect used per event: " + Object.entries(result.effects).map(([k, v]) => `${lv[k]} ${v.pct > 0 ? "+" : ""}${v.pct}% (${v.source})`).join("; ") + ".";
}
// The View menus on the Forecasts and Tables pages always show the same choice.
["#roomType", "#roomType2"].forEach(id => $(id).addEventListener("change", e => { $("#roomType").value = $("#roomType2").value = e.target.value; renderFc(); }));

// Total rooms can be typed on either page. Occupancy updates at once, without running the forecast again.
["#rooms", "#rooms2"].forEach(id => $(id).addEventListener("input", e => {
  $("#rooms").value = $("#rooms2").value = e.target.value;
  if (result) { result.rooms = +e.target.value || 0; render(); }
  saveState();
}));

/* ---------- Keep the file and forecast while this tab is open ----------
   Saved in sessionStorage: it survives opening the User Manual and coming back, or a refresh,
   and is cleared when the tab is closed. Nothing is sent anywhere. */
const SKEY = "staywise-session", SETTINGS = ["cDate", "cValue", "cRev", "cType", "cBoard", "horizon", "rooms"];
let loaded = null; // { name, size, text } of the CSV currently in use
function saveState() {
  const settings = {}; SETTINGS.forEach(id => { settings[id] = $("#" + id).value; });
  const base = { name: loaded && loaded.name, size: loaded && loaded.size, settings, view: $("#roomType").value, result };
  for (const withCsv of [true, false]) {
    try { sessionStorage.setItem(SKEY, JSON.stringify(withCsv && loaded ? { ...base, csv: loaded.text } : base)); return; }
    catch (e) { /* too big for storage: try again without the file text */ }
  }
}
function clearState() { try { sessionStorage.removeItem(SKEY); } catch (e) { /* ignore */ } }
function restoreState() {
  let st = null;
  try { st = JSON.parse(sessionStorage.getItem(SKEY) || "null"); } catch (e) { st = null; }
  if (!st) return;
  try {
    if (st.csv) {
      loaded = { name: st.name, size: st.size, text: st.csv };
      showFile({ name: st.name, size: st.size }, parseCSV(st.csv));
      Object.entries(st.settings || {}).forEach(([id, v]) => { const el = $("#" + id); if (el && [...(el.options || [{ value: v }])].some(o => o.value === v)) el.value = v; });
      status("ok", `Restored ${esc(st.name)} from earlier in this tab. You can run the forecast again without choosing the file again.`);
    } else if (st.name) {
      status("empty", `Showing the last forecast from ${esc(st.name)}. To run a new forecast, choose the file again.`);
    }
    if (st.settings && st.settings.rooms !== undefined) $("#rooms").value = $("#rooms2").value = st.settings.rooms;
    if (st.result && st.result.series) {
      result = st.result; render();
      if (st.view && [...$("#roomType").options].some(o => o.value === st.view)) { $("#roomType").value = $("#roomType2").value = st.view; renderFc(); }
    }
  } catch (e) { console.error(e); result = null; loaded = null; clearState(); render(); }
}
["cDate", "cValue", "cRev", "cType", "cBoard", "horizon"].forEach(id => $("#" + id).addEventListener("change", saveState));
["#roomType", "#roomType2"].forEach(id => $(id).addEventListener("change", saveState));

/* ---------- Historical data: read the CSV header in the browser ---------- */
function parseCSV(text) {
  const rows = []; let row = [], f = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ",") { row.push(f); f = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(f); rows.push(row); row = []; f = ""; }
    else f += c;
  }
  if (f !== "" || row.length) { row.push(f); rows.push(row); }
  return rows.filter(r => r.some(c => c.trim() !== ""));
}
const status = (cls, html) => { const s = $("#fileStatus"); s.className = "status " + cls; s.innerHTML = html; };

function showFile(file, rows) {
  const head = rows[0], data = rows.slice(1);
  $("#fName").textContent = file.name;
  $("#fSize").textContent = (file.size / 1024).toFixed(1) + " KB";
  $("#fRows").textContent = fmt(data.length);
  $("#fCols").textContent = head.length;
  $("#prevHead").innerHTML = "<tr>" + head.map(h => `<th>${esc(h)}</th>`).join("") + "</tr>";
  $("#prevBody").innerHTML = data.slice(0, 5).map(r => "<tr>" + head.map((_, i) => `<td>${esc(r[i] ?? "")}</td>`).join("") + "</tr>").join("");
  const opt = (v, t) => `<option value="${esc(v)}">${esc(t || "(blank)")}</option>`, cols = head.map(h => opt(h, h)).join("");
  const pick = (re, none = "") => head.find(h => re.test(h)) ?? none;
  $("#cDate").innerHTML = cols; $("#cDate").value = pick(/date|day|month/i, head[0]);
  $("#cValue").innerHTML = opt("", "(count each row as one room night)") + cols; $("#cValue").value = pick(/night|sold|occupied|demand|rooms/i);
  $("#cRev").innerHTML = opt("", "(none)") + cols; $("#cRev").value = pick(/revenue|amount|sales/i);
  $("#cType").innerHTML = opt("", "(none)") + cols; $("#cType").value = pick(/room.?type|category/i);
  $("#cBoard").innerHTML = opt("", "(none)") + cols; $("#cBoard").value = pick(/board|stay.?type|meal/i);
  $("#fileInfo").hidden = false;
}

$("#csvFile").addEventListener("change", e => {
  const file = e.target.files[0];
  $("#fileInfo").hidden = true;
  result = null; loaded = null; clearState(); render();
  if (!file) { status("empty", "No file selected yet."); return; }
  if (!/\.csv$/i.test(file.name)) { status("error", "That does not look like a CSV file. Choose a file whose name ends in .csv."); return; }
  if (file.size > 10 * 1024 * 1024) { status("error", "This file is larger than 10 MB. Choose a smaller file, for example monthly or daily totals instead of every booking."); return; }
  status("loading", `<span class="spin"></span>Reading ${esc(file.name)}...`);
  const rd = new FileReader();
  rd.onerror = () => status("error", "Your browser could not read this file. Try again or choose another file.");
  rd.onload = () => {
    try {
      const text = String(rd.result).replace(/^﻿/, ""), rows = parseCSV(text);
      if (rows.length < 2) throw new Error("the file needs a header row and at least one row of data.");
      showFile(file, rows);
      loaded = { name: file.name, size: file.size, text }; saveState();
      status("ok", "File read in your browser. Check the column choices below, then run the forecast.");
    } catch (err) { status("error", "Could not read this CSV: " + esc(err.message)); }
  };
  rd.readAsText(file);
});

/* ---------- Run the forecast on the backend ---------- */
$("#fcForm").addEventListener("submit", async ev => {
  ev.preventDefault();
  const btn = $("#runBtn"), file = $("#csvFile").files[0] || (loaded && new File([loaded.text], loaded.name, { type: "text/csv" }));
  if (!file) { status("error", "Choose a CSV file first."); return; }
  const fd = new FormData();
  fd.append("file", file);
  [["date_col", "cDate"], ["value_col", "cValue"], ["revenue_col", "cRev"], ["type_col", "cType"], ["board_col", "cBoard"], ["horizon", "horizon"]].forEach(([k, id]) => fd.append(k, $("#" + id).value));
  fd.append("events", JSON.stringify(events.map(e => ({ date: e.date, impact: e.impact }))));
  fd.append("assumed", JSON.stringify(assumed()));
  btn.disabled = true;
  status("loading", `<span class="spin"></span>Sending the file to the forecasting server and fitting the model. This can take a few minutes on the free server, especially with room type or board type columns.`);
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 330000);
  try {
    const res = await fetch(API_URL + "/api/forecast", { method: "POST", body: fd, signal: ctl.signal });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `The server answered with an error (${res.status}).`);
    if (!data.series) throw new Error("The server's answer could not be read. Try again.");
    try {
      result = data; result.rooms = +$("#rooms").value || 0; $("#rooms2").value = $("#rooms").value; result.file = file.name;
      render(); saveState();
    } catch (err) {
      console.error(err);
      result = null;
      throw new Error("The forecast arrived, but the page could not display it: " + err.message);
    }
    status("ok", "Forecast ready. It is shown on the Dashboard, Forecasts and Tables pages.");
    location.hash = "#dashboard";
  } catch (err) {
    console.error(err);
    status("error", esc(err.name === "AbortError" ? "The server took too long to answer. Try again in a minute."
      : err.message === "Failed to fetch" || /NetworkError|Load failed/.test(err.message) ? "The connection to the forecasting server failed. The server may be waking up or may have run out of time. Wait a minute and try again."
      : err.message));
  } finally { clearTimeout(timer); btn.disabled = false; }
});

/* ---------- Start ---------- */
route(); render(); renderEvents(); restoreState();
fetch(API_URL + "/").catch(() => { /* wakes the free server early; errors do not matter here */ });

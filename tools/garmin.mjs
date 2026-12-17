// Nightly Garmin sync: sleep + daily health -> data/sleep.json, data/health.json
// Uses Garmin's official Personal API. The key comes from the GARMIN_API_KEY secret and is never printed.
// The repo is public, so logs show only field NAMES and counts, never values.
import fs from "node:fs";

const HOST = "https://personal.connectapi.garmin.com";
const KEY = (process.env.GARMIN_API_KEY || "").trim();
const DAYS = Number(process.env.GARMIN_DAYS || 180);
if (!KEY) { console.log("No GARMIN_API_KEY secret, skipping."); process.exit(0); }

const iso = (d) => d.toISOString().slice(0, 10);
const addDays = (d, n) => new Date(d.getTime() + n * 864e5);

async function token() {
  const r = await fetch(HOST + "/personalapitoken-service/personal-api/personal-api-key/token", { method: "POST", headers: { Authorization: "ApiKey " + KEY, Accept: "application/json, text/plain" } });
  const t = (await r.text()).trim();
  if (!r.ok) throw new Error("Token request failed: HTTP " + r.status);
  try { const j = JSON.parse(t); return j.access_token || j.accessToken || j.token || j.jwt || t; } catch { return t.replace(/^"|"$/g, ""); }
}
let TOKEN;
async function get(path, params = {}) {
  const u = new URL(HOST + path); for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  const r = await fetch(u, { headers: { Authorization: "Bearer " + TOKEN, Accept: "application/json" } });
  if (!r.ok) { console.log(`GET ${path}: HTTP ${r.status}`); return null; }
  const t = await r.text(); if (!t.trim()) return null;
  try { return JSON.parse(t); } catch { console.log(`GET ${path}: not JSON`); return null; }
}
// collect every object in a response that carries a calendar date
function records(x, out = []) {
  if (Array.isArray(x)) x.forEach((y) => records(y, out));
  else if (x && typeof x === "object") {
    const flat = flatten(x);
    if (Object.keys(flat).some((k) => /calendardate$/i.test(k))) out.push(flat);
    else Object.values(x).forEach((y) => records(y, out));
  }
  return out;
}
function flatten(o, p = "", out = {}) {
  for (const [k, v] of Object.entries(o || {})) {
    const key = p ? p + "." + k : k;
    if (v && typeof v === "object" && !Array.isArray(v)) flatten(v, key, out); else out[key] = v;
  }
  return out;
}
const pick = (f, ...res) => { for (const re of res) { const k = Object.keys(f).find((k) => re.test(k) && f[k] != null && f[k] !== ""); if (k) return f[k]; } return null; };
const num = (v) => (v == null || isNaN(Number(v)) ? null : Number(v));
const localIso = (v) => (v == null ? null : new Date(Number(v)).toISOString().slice(0, 19)); // Garmin "Local" epoch ms -> wall-clock time, no zone
const toIso = (v) => { if (v == null) return null; if (typeof v === "number") return new Date(v > 1e12 ? v : v * 1000).toISOString(); const d = new Date(v); return isNaN(d) ? null : d.toISOString(); };
async function range(path, maxDays, mk) {
  const end = new Date(), all = [];
  for (let s = addDays(end, -DAYS); s <= end; s = addDays(s, maxDays)) {
    const e = addDays(s, maxDays - 1) > end ? end : addDays(s, maxDays - 1);
    const j = await get(path(iso(s), iso(e)), mk ? mk(iso(s), iso(e)) : {});
    if (j) all.push(...records(j));
  }
  return all;
}
const keysOf = (rs) => [...new Set(rs.flatMap((r) => Object.keys(r)))].sort();

TOKEN = await token();
console.log("Token OK");

// ---- sleep
const sl = await range(() => "/sleep-service/sleep/dailySleepSummariesByDate", 31, (a, b) => ({ startDate: a, endDate: b }));
console.log(`Sleep records: ${sl.length}. Fields: ${keysOf(sl).join(", ")}`);
const nights = {};
for (const f of sl) {
  const date = String(pick(f, /calendardate$/i)).slice(0, 10);
  let secs = num(pick(f, /(^|\.)sleepTimeSeconds$/i, /(^|\.)durationInSeconds$/i, /sleep.*duration.*seconds/i, /totalSleep.*Seconds/i));
  const deep = num(pick(f, /deepSleep(Duration)?(In)?Seconds/i)), light = num(pick(f, /lightSleep(Duration)?(In)?Seconds/i)), rem = num(pick(f, /remSleep(Duration)?(In)?Seconds/i)), awake = num(pick(f, /awake(Sleep)?(Duration)?(In)?Seconds/i));
  if (!secs && (deep || light || rem)) secs = (deep || 0) + (light || 0) + (rem || 0);
  if (!date || !secs) continue;
  const start = f.sleepStartTimestampLocal != null ? localIso(f.sleepStartTimestampLocal) : toIso(f.sleepStartTimestampGMT);
  const end = f.sleepEndTimestampLocal != null ? localIso(f.sleepEndTimestampLocal) : toIso(f.sleepEndTimestampGMT);
  nights[date] = {
    date, hours: +(secs / 3600).toFixed(2),
    score: num(pick(f, /sleepScores?\.overall\.value$/i, /overallSleepScore(\.value)?$/i, /sleepScore(\.value)?$/i, /score.*overall/i)),
    start, end,
    deep: deep != null ? +(deep / 3600).toFixed(2) : null, rem: rem != null ? +(rem / 3600).toFixed(2) : null, light: light != null ? +(light / 3600).toFixed(2) : null, awake: awake != null ? +(awake / 3600).toFixed(2) : null,
    restingHr: num(pick(f, /restingHeartRate$/i)), hrv: num(pick(f, /avgOvernightHrv$/i)),
    sleepStress: num(f.avgSleepStress), awakeCount: num(f.awakeCount),
    needHours: num(f["sleepNeed.actual"]) != null ? +(num(f["sleepNeed.actual"]) / 60).toFixed(2) : null,
    feedback: f.sleepScoreFeedback || null,
  };
}

// ---- daily health: steps, resting HR, stress, body battery
const ds = await range(() => "/usersummary-service/v2/dailysummaries", 28, (a, b) => ({ startDate: a, endDate: b }));
console.log(`Daily summary records: ${ds.length}. Fields: ${keysOf(ds).slice(0, 80).join(", ")}`);
const days = {};
for (const f of ds) {
  const date = String(pick(f, /calendardate$/i)).slice(0, 10); if (!date || date === "null") continue;
  const mod = num(f["intensityMinutes.moderate"]), vig = num(f["intensityMinutes.vigorous"]);
  days[date] = {
    date,
    steps: num(f["movement.steps.value"] ?? pick(f, /(^|\.)totalSteps$/i)),
    restingHr: num(f["heartRate.restingValue"] ?? pick(f, /restingHeartRate$/i)),
    stress: num(f["stress.avgLevel"] ?? pick(f, /averageStressLevel$/i)),
    bodyBatteryHigh: num(f["bodyBattery.maxValue"]),
    bodyBatteryLow: num(f["bodyBattery.minValue"]),
    bodyBatteryCharged: num(f["bodyBattery.chargedValue"]),
    intensityMinutes: mod == null && vig == null ? null : (mod || 0) + 2 * (vig || 0),
  };
}
const hrvR = await range((a, b) => `/hrv-service/hrv/daily/${a}/${b}`, 28);
console.log(`HRV records: ${hrvR.length}. Fields: ${keysOf(hrvR).slice(0, 40).join(", ")}`);
for (const f of hrvR) { const date = String(pick(f, /calendardate$/i)).slice(0, 10); const v = num(pick(f, /lastNightAvg$/i, /weeklyAvg$/i, /avg/i)); if (date && v != null) { days[date] = days[date] || { date }; days[date].hrv = v; if (nights[date]) nights[date].hrv = nights[date].hrv ?? v; } }

const now = new Date().toISOString();
const sortV = (o) => Object.values(o).sort((a, b) => a.date.localeCompare(b.date));
const nightList = sortV(nights), dayList = sortV(days);
if (!nightList.length && !dayList.length) { console.log("Nothing parsed; leaving files unchanged."); process.exit(1); }
fs.writeFileSync("data/sleep.json", JSON.stringify({ updated: now, source: "Garmin", note: "", nights: nightList }, null, 2));
fs.writeFileSync("data/health.json", JSON.stringify({ updated: now, source: "Garmin", days: dayList }, null, 2));
console.log(`Wrote ${nightList.length} nights, ${dayList.length} days.`);

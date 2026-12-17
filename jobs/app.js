// Jobs Dashboard
// Tracks job applications (Jobs) and job emails (Inbox).
// Data lives in Supabase when configured (config.js), otherwise in this browser.

const $ = (s) => document.querySelector(s);
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const safeUrl = (u) => (typeof u === "string" && u.startsWith("https://") ? u : null);

// ---------- dates (always local, never UTC) ----------
const pad = (n) => String(n).padStart(2, "0");
const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const monthOf = (k) => k.slice(0, 7);
const parse = (k) => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); };
const addDays = (k, n) => { const d = parse(k); d.setDate(d.getDate() + n); return keyOf(d); };
const todayKey = () => keyOf(new Date());
const fmt = (k, opts) => parse(k).toLocaleDateString("en-GB", opts);
const monthName = (m) => parse(m + "-01").toLocaleDateString("en-GB", { month: "long", year: "numeric" });

// ---------- state ----------
const state = {
  sb: null,
  user: null,
  jobs: [],
  jobsCloud: null,
  jobFilter: null,
  jobEdit: null,
};

// ---------- sync ----------
function setSync(text, ok) {
  const s = $("#sync-status");
  s.textContent = text;
  s.classList.toggle("ok", !!ok);
}

async function initSupabase() {
  const cfg = window.DASHBOARD_CONFIG || {};
  if (!cfg.supabaseUrl || !cfg.supabaseAnonKey) { setSync("Saved on this device", false); return; }
  const btn = $("#sync-btn");
  btn.hidden = false;
  // supabase-js is bundled in vendor/ so ad blockers and CDNs can't stop it loading.
  const lib = window.supabase;
  if (!lib || typeof lib.createClient !== "function") {
    setSync("Sync unavailable, saved here", false);
    btn.disabled = true;
    return;
  }
  state.sb = lib.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
  const { data } = await state.sb.auth.getSession();
  await onAuth(data.session);
  state.sb.auth.onAuthStateChange((_e, session) => { if ((session?.user?.id || null) !== (state.user?.id || null)) onAuth(session); });
  btn.addEventListener("click", async () => {
    if (state.user) { await state.sb.auth.signOut(); } else { $("#login-msg").textContent = ""; $("#login").showModal(); }
  });
}

async function onAuth(session) {
  state.user = session?.user || null;
  const btn = $("#sync-btn");
  if (state.user) {
    btn.textContent = "Sign out";
    setSync("Syncing", false);
    await loadJobsCloud();
    loadInbox().then(() => { if (location.hash === "#inbox") renderInbox(); });
  } else {
    state.inbox = null;
    updateInboxCount();
    btn.textContent = "Sign in to sync";
    setSync("Saved on this device", false);
  }
  render();
}

function bindLogin() {
  const dlg = $("#login");
  $("#login-cancel").addEventListener("click", () => dlg.close());
  $("#login-form").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    if (!state.sb) return;
    const email = $("#login-email").value.trim();
    const msg = $("#login-msg");
    msg.textContent = "Sending...";
    const { error } = await state.sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname } });
    msg.textContent = error ? "Couldn't send the link: " + error.message : "Check your email for the sign-in link.";
  });
}

// ---------- Inbox: job emails ----------
// A scheduled task reads Gmail (read-only) and adds a short summary of every job-related
// email to the Supabase "inbox_items" table. Only the signed-in owner can read them.
const INBOX_KINDS = ["Interview", "Offer", "Assessment", "Reply", "Rejection", "Confirmation", "Registration", "Other"];
async function loadInbox() {
  if (!state.sb || !state.user) { state.inbox = null; return; }
  const { data, error } = await state.sb.from("inbox_items").select("*").order("received_at", { ascending: false }).limit(300);
  state.inboxMissing = !!error;
  state.inbox = error ? [] : data;
  updateInboxCount();
}
function updateInboxCount() {
  const n = (state.inbox || []).filter((i) => !i.done).length;
  const el = $("#inbox-count");
  if (!el) return;
  el.hidden = !n;
  el.textContent = n;
}
async function setInboxDone(item, done) {
  item.done = done;
  updateInboxCount();
  renderInbox();
  const { error } = await state.sb.from("inbox_items").update({ done }).eq("id", item.id);
  setSync(error ? "Couldn't save, try again" : "Synced", !error);
}
// Apple Mail opens a specific email from its Message-ID header: message://%3C<id>%3E
const mailLink = (id) => {
  if (typeof id !== "string") return null;
  const clean = id.trim().replace(/^<|>$/g, "");
  return /^[^\s<>]+@[^\s<>]+$/.test(clean) ? `message://%3C${encodeURIComponent(clean)}%3E` : null;
};
function inboxRow(i) {
  const when = i.received_at ? new Date(i.received_at).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }) : "";
  const kind = INBOX_KINDS.includes(i.kind) ? i.kind : "Other";
  return `<li class="inbox-item ${i.done ? "done" : ""}">
    <div class="job-main">
      <div class="job-t"><strong>${esc(i.company || i.sender || "Unknown sender")}</strong> <span class="pill ik-${kind.toLowerCase()}">${esc(kind)}</span> <span class="muted small">${esc(when)}</span></div>
      <div class="job-r">${esc(i.subject || "")}</div>
      ${i.summary ? `<div class="small job-n">${esc(i.summary)}</div>` : ""}
      ${i.action ? `<div class="small inbox-action">To do: ${esc(i.action)}${i.due ? ` · by ${esc(dShort(i.due))}` : ""}</div>` : ""}
    </div>
    <div class="job-side">
      ${mailLink(i.message_id) ? `<a class="btn btn-sm" href="${esc(mailLink(i.message_id))}">Open in Mail</a>${safeUrl(i.link) ? `<a class="small muted gmail-link" href="${esc(i.link)}" target="_blank" rel="noopener">Gmail</a>` : ""}`
        : safeUrl(i.link) ? `<a class="btn btn-sm" href="${esc(i.link)}" target="_blank" rel="noopener">Open in Gmail</a>` : ""}
      <button class="btn btn-sm ${i.done ? "" : "primary"}" data-done="${esc(i.id)}">${i.done ? "Undo" : "Done"}</button>
    </div>
  </li>`;
}
// Generic emails: application received, talent sign-up confirmed, and anything else that needs nothing from you.
const isGenericInbox = (i) => ["Confirmation", "Registration"].includes(i.kind) || (!INBOX_KINDS.includes(i.kind) || i.kind === "Other") && !i.action;
const INBOX_HIDE_KEY = "content-dashboard-inbox-hide-generic-v1";
async function renderInbox() {
  const el = $("#view-inbox");
  if (!state.sb || !state.user) {
    el.innerHTML = `<div class="li-head news-head"><div><h2>Inbox</h2><p class="muted">Every job email in one place: replies, interviews, assessments, confirmations and talent sign-ups.</p></div></div>
      <p class="notice">Sign in (top right) to see your inbox. Your emails are private to your account and never stored in the website's code.</p>`;
    return;
  }
  if (state.inbox == null) { el.innerHTML = `<p class="muted">Loading your inbox...</p>`; await loadInbox(); }
  const filter = state.inboxFilter || "New";
  if (state.inboxHideGeneric == null) { try { state.inboxHideGeneric = localStorage.getItem(INBOX_HIDE_KEY) === "1"; } catch { state.inboxHideGeneric = false; } }
  const all = state.inbox || [];
  const hiddenCount = all.filter((i) => isGenericInbox(i) && !i.done).length;
  const items = state.inboxHideGeneric ? all.filter((i) => !isGenericInbox(i)) : all;
  const shown = items.filter((i) => filter === "All" ? true : filter === "New" ? !i.done : !i.done && i.action);
  const toAct = items.filter((i) => !i.done && i.action).length;
  el.innerHTML = `
    <div class="li-head news-head">
      <div><h2>Inbox</h2><p class="muted">Every job email in one place: replies, interviews, assessments, confirmations and talent sign-ups. Checked in Gmail three times a day.</p></div>
      <button class="btn" id="inbox-refresh">Refresh</button>
    </div>
    ${state.inboxMissing ? `<p class="notice">The inbox table isn't set up yet. Run <code>supabase/inbox.sql</code> in Supabase once, plus the private setup line.</p>` : ""}
    <div class="pager job-filter">${["New", "To do", "All"].map((f) => `<button class="btn btn-sm ${f === filter ? "sel" : ""}" data-ifilter="${f}">${f}${f === "To do" ? ` (${toAct})` : f === "New" ? ` (${items.filter((i) => !i.done).length})` : ""}</button>`).join("")}
      <label class="switch small"><input type="checkbox" id="inbox-hide-generic" ${state.inboxHideGeneric ? "checked" : ""}><span class="switch-track"></span>Hide confirmations and sign-ups${state.inboxHideGeneric && hiddenCount ? ` (${hiddenCount} hidden)` : ""}</label></div>
    ${shown.length ? `<ul class="jobs">${shown.map(inboxRow).join("")}</ul>` : `<div class="blankslate"><h3>${items.length ? "All caught up" : "Nothing here yet"}</h3><p class="muted">${items.length ? "New job emails will show up here." : "Job emails appear after the next Gmail check."}</p></div>`}`;
  el.querySelectorAll("[data-ifilter]").forEach((b) => b.addEventListener("click", () => { state.inboxFilter = b.dataset.ifilter; renderInbox(); }));
  el.querySelectorAll("[data-done]").forEach((b) => b.addEventListener("click", () => {
    const it = items.find((i) => i.id === b.dataset.done);
    if (it) setInboxDone(it, !it.done);
  }));
  $("#inbox-hide-generic").addEventListener("change", (e) => { state.inboxHideGeneric = e.target.checked; try { localStorage.setItem(INBOX_HIDE_KEY, e.target.checked ? "1" : "0"); } catch { /* storage unavailable */ } renderInbox(); });
  $("#inbox-refresh").addEventListener("click", async () => { state.inbox = null; renderInbox(); });
}

// ---------- Jobs: application tracker ----------
// Saved on this device, and synced to the Supabase "applications" table when signed in.
const JOBS_KEY = "content-dashboard-jobs-v1";
const JOB_STATUSES = ["To apply", "Applied", "Interview", "Offer", "Rejected"];
const JOB_KINDS = ["Startup", "Apprenticeship", "Internship", "Job"];
const FOLLOW_UP_DAYS = 7;

function loadJobs() {
  try { const j = JSON.parse(localStorage.getItem(JOBS_KEY)); return Array.isArray(j) ? j : []; } catch { return []; }
}
function saveJobsLocal() {
  try { localStorage.setItem(JOBS_KEY, JSON.stringify(state.jobs)); } catch { /* storage unavailable */ }
}
const newId = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));

async function pushJob(job) {
  if (!state.sb || !state.user || state.jobsCloud === false) return;
  const { error } = await state.sb.from("applications").upsert(
    { id: job.id, user_id: state.user.id, data: job, updated_at: new Date().toISOString() }, { onConflict: "id" });
  setSync(error ? "Sync failed, saved here" : "Synced", !error);
}
async function dropJob(id) {
  if (!state.sb || !state.user || state.jobsCloud === false) return;
  const { error } = await state.sb.from("applications").delete().eq("id", id);
  setSync(error ? "Sync failed, saved here" : "Synced", !error);
}

async function loadJobsCloud() {
  const { data, error } = await state.sb.from("applications").select("id, data");
  if (error) { state.jobsCloud = false; return; } // table not created yet: keep working on this device
  state.jobsCloud = true;
  const byId = new Map(data.map((r) => [r.id, r.data]));
  const toPush = [];
  for (const j of state.jobs) {
    const c = byId.get(j.id);
    if (!c || (j.updated || "") > (c.updated || "")) { byId.set(j.id, j); toPush.push(j); }
  }
  state.jobs = [...byId.values()];
  saveJobsLocal();
  for (const j of toPush) await pushJob(j);
}

function upsertJob(job) {
  job.updated = new Date().toISOString();
  const i = state.jobs.findIndex((j) => j.id === job.id);
  if (i >= 0) state.jobs[i] = job; else state.jobs.push(job);
  saveJobsLocal();
  pushJob(job);
}
function removeJob(id) {
  state.jobs = state.jobs.filter((j) => j.id !== id);
  saveJobsLocal();
  dropJob(id);
}
function setStatus(job, status) {
  job.status = status;
  if (status === "Applied" && !job.applied) {
    job.applied = todayKey();
    if (!job.followUp) job.followUp = addDays(job.applied, FOLLOW_UP_DAYS);
  }
  upsertJob(job);
}

const dShort = (k) => (k ? fmt(k, { day: "numeric", month: "short" }) : "");
const daysTo = (k) => Math.round((parse(k) - parse(todayKey())) / 86400000);

function attentionItems() {
  const out = [];
  for (const j of state.jobs) {
    if (j.status === "To apply" && j.deadline && daysTo(j.deadline) <= 21 && daysTo(j.deadline) >= 0)
      out.push({ j, when: j.deadline, text: `Apply by ${dShort(j.deadline)} (${daysTo(j.deadline)} days)` });
    if (j.status === "Applied" && j.followUp && daysTo(j.followUp) <= 0)
      out.push({ j, when: j.followUp, text: `Follow up (due ${dShort(j.followUp)})` });
    if (j.status === "Interview" && j.interview && daysTo(j.interview) >= 0 && daysTo(j.interview) <= 7)
      out.push({ j, when: j.interview, text: `Interview ${dShort(j.interview)}` });
  }
  return out.sort((a, b) => a.when.localeCompare(b.when));
}

// Job leads: adverts researched for you, refreshed twice a week by a scheduled task.
async function loadLeads() {
  if (state.leads) return;
  try {
    const r = await fetch("../data/job-leads.json", { cache: "no-cache" });
    state.leads = r.ok ? await r.json() : { leads: [] };
  } catch { state.leads = { leads: [] }; }
}
const norm = (u) => (u || "").replace(/[?#].*$/, "").replace(/\/$/, "").toLowerCase();
const tracked = (l) => state.jobs.some((j) => norm(j.url) === norm(l.url) || (j.company === l.company && j.role === l.role));

const openLeads = () => (state.leads?.leads || []).filter((l) => (!l.deadline || daysTo(l.deadline) >= 0) && !tracked(l) && !(state.hiddenLeads || []).includes(norm(l.url)));
const comingLeads = () => (state.leads?.coming || []).filter((l) => !tracked(l) && !(state.hiddenLeads || []).includes(norm(l.url)));
const watchLeads = () => (state.leads?.watch || []).filter((l) => !tracked(l) && !(state.hiddenLeads || []).includes(norm(l.url)));

// Sorting and filtering for job leads. chance and fit are 1 to 5 estimates set with each lead.
const LEAD_SORTS = [["soon", "Closing soonest"], ["chance", "Best chance first"], ["fit", "Best fit first"], ["pay", "Highest pay"]];
const isLondon = (l) => /london|\b(EC|WC)\d|\b(E|N|NW|SE|SW|W)\d{1,2}\b/i.test(l.location || "") && !/^remote/i.test(l.location || "");
const leadPay = (l) => { const m = String(l.pay || "").replace(/,/g, "").match(/£(\d+)/g); return m ? Math.max(...m.map((x) => Number(x.slice(1)))) : 0; };
const LEAD_TYPES = [["all", "All"], ["startup", "Startups"], ["job", "Jobs"], ["internship", "Internships"]];
const leadType = (l) => /intern|programme/i.test(l.kind || "") ? "internship" : /startup/i.test(l.kind || "") ? "startup" : "job";
const leadTypeSel = () => { const t = (state.leadFilter || {}).type; return LEAD_TYPES.some(([v]) => v === t) ? t : "all"; };
function shapeLeads(arr) {
  const f = state.leadFilter || {};
  let rows = arr.map((l, i) => [l, i]);
  if (leadTypeSel() !== "all") rows = rows.filter(([l]) => leadType(l) === leadTypeSel());
  if (f.place === "london") rows = rows.filter(([l]) => isLondon(l));
  if (f.place === "outside") rows = rows.filter(([l]) => !isLondon(l));
  const s = f.sort || "soon";
  const by = {
    soon: (a, b) => (a.deadline || "9999").localeCompare(b.deadline || "9999"),
    chance: (a, b) => (b.chance || 0) - (a.chance || 0) || (b.fit || 0) - (a.fit || 0),
    fit: (a, b) => (b.fit || 0) - (a.fit || 0) || (b.chance || 0) - (a.chance || 0),
    pay: (a, b) => leadPay(b) - leadPay(a),
  }[s];
  return rows.sort(([a], [b]) => by(a, b));
}
const dots = (n) => "●".repeat(n || 0) + "○".repeat(5 - (n || 0));

function leadsPanel() {
  if (!state.leadFilter) { try { state.leadFilter = JSON.parse(localStorage.getItem("content-dashboard-lead-filter-v1") || "{}"); } catch { state.leadFilter = {}; } }
  const all = (state.leads?.leads || []).filter((l) => !l.deadline || daysTo(l.deadline) >= 0);
  const soon = state.leads?.coming || [];
  const firms = state.leads?.watch || [];
  if (!all.length && !soon.length && !firms.length) return "";
  const tab = ["coming", "watch"].includes(state.leadsTab) ? state.leadsTab : "open";
  const fresh = openLeads();
  const later = comingLeads();
  const watch = watchLeads();
  const item = (l, i, key) => `<li class="lead">
    <div class="job-main">
      <div class="job-t"><a href="${esc(safeUrl(l.url) || "#")}" target="_blank" rel="noopener">${esc(l.company)}</a> <span class="pill">${esc(l.kind)}</span></div>
      <div class="job-r">${esc(l.role)}</div>
      ${l.chance || l.fit ? `<div class="small lead-score"><span title="My estimate of your chance of getting it">Chance <b>${dots(l.chance)}</b></span><span title="How close it is to your interests in tech, data and AI">Fit <b>${dots(l.fit)}</b></span></div>` : ""}
      <div class="small muted">${[l.location, l.pay, l.opens ? `Opens ${l.opens}` : "", l.deadline ? `Closes ${dShort(l.deadline)} (${daysTo(l.deadline)} day${daysTo(l.deadline) === 1 ? "" : "s"})` : ""].filter(Boolean).map(esc).join(" · ")}</div>
      ${l.why ? `<div class="small job-n">${esc(l.why)}</div>` : ""}
      ${l.when ? `<div class="small muted">Usually hires: ${esc(l.when)}</div>` : ""}
      ${l.checked ? `<div class="small lead-check">${CHECK} ${esc(l.checked)}</div>` : ""}
    </div>
    <div class="job-side"><button class="btn btn-sm primary" data-${key}="${i}">${key === "lead" ? "Add to tracker" : "Track it"}</button><button class="btn btn-sm" data-hide-${key}="${i}">Not for me</button></div>
  </li>`;
  const list = tab === "open" ? fresh : tab === "coming" ? later : watch;
  const key = tab === "open" ? "lead" : tab === "coming" ? "soon" : "watch";
  const empty = tab === "open" ? "You've added or hidden every lead. New ones arrive twice a week." : tab === "coming" ? "Nothing coming up right now. The refresh adds schemes here before they open." : "No companies on the watch list right now.";
  return `<details class="card leads" ${state.leadsOpen === false ? "" : "open"}>
    <summary><strong>Job leads</strong> <span class="muted small">${fresh.length} open · ${later.length} coming up · ${watch.length} to watch · updated ${esc(state.leads.updated ? dShort(state.leads.updated) : "")}</span></summary>
    <div class="pager lead-tabs"><button class="btn btn-sm ${tab === "open" ? "sel" : ""}" data-ltab="open">Open now (${fresh.length})</button><button class="btn btn-sm ${tab === "coming" ? "sel" : ""}" data-ltab="coming">Coming up (${later.length})</button><button class="btn btn-sm ${tab === "watch" ? "sel" : ""}" data-ltab="watch">Companies to watch (${watch.length})</button></div>
    ${tab === "watch" ? `<p class="muted small">No open advert right now, but these firms regularly take on people without a degree. Get on their talent lists so you hear first.</p>` : ""}
    <div class="lead-controls">
      <label class="small">Sort <select id="lead-sort">${LEAD_SORTS.map(([v, n]) => `<option value="${v}" ${((state.leadFilter || {}).sort || "soon") === v ? "selected" : ""}>${n}</option>`).join("")}</select></label>
      <div class="pager">${LEAD_TYPES.map(([v, n]) => `<button class="btn btn-sm ${leadTypeSel() === v ? "sel" : ""}" data-ltype="${v}">${n}</button>`).join("")}</div>
      <div class="pager">${[["all", "Anywhere"], ["london", "London"], ["outside", "Outside London"]].map(([v, n]) => `<button class="btn btn-sm ${((state.leadFilter || {}).place || "all") === v ? "sel" : ""}" data-lplace="${v}">${n}</button>`).join("")}</div>
    </div>
    ${(() => { const shown = shapeLeads(list); return shown.length ? `<ul class="jobs">${shown.map(([l, i]) => item(l, i, key)).join("")}</ul>` : `<p class="muted small">${list.length ? "Nothing matches these filters." : empty}</p>`; })()}
  </details>`;
}

function jobForm(j) {
  const v = (f) => esc(j?.[f] || "");
  const opts = (list, cur) => list.map((o) => `<option ${o === cur ? "selected" : ""}>${esc(o)}</option>`).join("");
  return `<form class="card job-form" id="job-form">
    <h3>${j ? "Edit application" : "Add application"}</h3>
    <div class="jf-grid">
      <label>Company<input name="company" required value="${v("company")}"></label>
      <label>Role<input name="role" required value="${v("role")}"></label>
      <label>Type<select name="kind">${opts(JOB_KINDS, j?.kind || "Startup")}</select></label>
      <label>Status<select name="status">${opts(JOB_STATUSES, j?.status || "To apply")}</select></label>
      <label class="wide">Link<input name="url" type="url" placeholder="https://" value="${v("url")}"></label>
      <label>Deadline<input name="deadline" type="date" value="${v("deadline")}"></label>
      <label>Applied on<input name="applied" type="date" value="${v("applied")}"></label>
      <label>Follow up on<input name="followUp" type="date" value="${v("followUp")}"></label>
      <label>Interview on<input name="interview" type="date" value="${v("interview")}"></label>
      <label>Salary<input name="salary" placeholder="e.g. £28k" value="${v("salary")}"></label>
      <label>Contact<input name="contact" placeholder="Name or email" value="${v("contact")}"></label>
      <label class="wide">Notes<textarea name="notes" rows="3">${v("notes")}</textarea></label>
    </div>
    <div class="row">
      <button type="button" class="btn ghost" id="job-cancel">Cancel</button>
      <button type="submit" class="btn primary">${j ? "Save" : "Add"}</button>
    </div>
  </form>`;
}

function jobRow(j) {
  const url = safeUrl(j.url);
  const dates = [
    j.deadline && j.status === "To apply" ? `Deadline ${dShort(j.deadline)}` : "",
    j.applied ? `Applied ${dShort(j.applied)}` : "",
    j.followUp && j.status === "Applied" ? `Follow up ${dShort(j.followUp)}` : "",
    j.interview ? `Interview ${dShort(j.interview)}` : "",
    j.salary ? esc(j.salary) : "",
  ].filter(Boolean).join(" · ");
  return `<li class="job" data-id="${esc(j.id)}">
    <div class="job-main">
      <div class="job-t">${url ? `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(j.company)}</a>` : esc(j.company)} <span class="pill">${esc(j.kind)}</span></div>
      <div class="job-r">${esc(j.role)}</div>
      ${dates ? `<div class="small muted">${dates}</div>` : ""}
      ${j.contact ? `<div class="small muted">Contact: ${esc(j.contact)}</div>` : ""}
      ${j.notes ? `<div class="small job-n">${esc(j.notes)}</div>` : ""}
    </div>
    <div class="job-side">
      <select class="job-status st-${esc(j.status.replace(/\s/g, "-").toLowerCase())}" data-status aria-label="Status">${JOB_STATUSES.map((s) => `<option ${s === j.status ? "selected" : ""}>${s}</option>`).join("")}</select>
      <div class="job-btns"><button class="btn btn-sm" data-edit>Edit</button><button class="btn btn-sm danger" data-del>Delete</button></div>
    </div>
  </li>`;
}

function renderJobs() {
  const el = $("#view-jobs");
  const filter = state.jobFilter || "Active";
  const count = (s) => state.jobs.filter((j) => j.status === s).length;
  const active = (j) => j.status !== "Rejected";
  const shown = state.jobs
    .filter((j) => filter === "All" ? true : filter === "Active" ? active(j) : j.status === filter)
    .sort((a, b) => JOB_STATUSES.indexOf(a.status) - JOB_STATUSES.indexOf(b.status) || (b.updated || "").localeCompare(a.updated || ""));
  const attn = attentionItems();
  const editing = state.jobEdit === "new" ? null : state.jobs.find((j) => j.id === state.jobEdit);
  if (!state.jobsTab) { try { state.jobsTab = localStorage.getItem("content-dashboard-jobs-tab-v1") || "pipeline"; } catch { state.jobsTab = "pipeline"; } }
  const jt = ["leads", "interview"].includes(state.jobsTab) ? state.jobsTab : "pipeline";
  const leadCount = openLeads().length;
  const pipeCount = state.jobs.filter(active).length;
  el.innerHTML = `
    <div class="li-head news-head">
      <div><h2>Job applications</h2><p class="muted">Every role you're going for, what's due, and who to chase.</p></div>
      <button class="btn primary" id="job-add">Add application</button>
    </div>
    <div class="pager jobs-tabs" role="tablist">
      <button class="btn ${jt === "pipeline" ? "sel" : ""}" role="tab" aria-selected="${jt === "pipeline"}" data-jtab="pipeline">Pipeline <span class="muted small">${pipeCount}</span></button>
      <button class="btn ${jt === "leads" ? "sel" : ""}" role="tab" aria-selected="${jt === "leads"}" data-jtab="leads">Job leads <span class="muted small">${leadCount}</span></button>
      <button class="btn ${jt === "interview" ? "sel" : ""}" role="tab" aria-selected="${jt === "interview"}" data-jtab="interview">Interview trainer</button>
    </div>
    ${state.jobsCloud === false && state.user ? `<p class="notice">Applications are only saved on this device until the jobs table is added in Supabase. Run <code>supabase/applications.sql</code> once to sync them.</p>` : ""}
    ${state.jobEdit ? jobForm(editing) : ""}
    ${jt === "interview" ? `<div id="iv-trainer"></div>` : jt === "leads" ? (leadsPanel() || `<div class="blankslate"><h3>No job leads right now</h3><p class="muted">New ones arrive twice a week.</p></div>`) : `
    <div class="stats job-stats">
      <div class="stat"><span class="stat-n">${count("To apply")}</span><span class="stat-l">To apply</span></div>
      <div class="stat"><span class="stat-n">${count("Applied")}</span><span class="stat-l">Applied</span></div>
      <div class="stat"><span class="stat-n">${count("Interview")}</span><span class="stat-l">Interviews</span></div>
      <div class="stat"><span class="stat-n">${count("Offer")}</span><span class="stat-l">Offers</span></div>
    </div>
    ${attn.length ? `<div class="card attn"><h3>Needs attention</h3><ul>${attn.map((a) => `<li><strong>${esc(a.j.company)}</strong> <span class="muted">${esc(a.j.role)}</span><br><span class="small">${esc(a.text)}</span></li>`).join("")}</ul></div>` : ""}
    <div class="pager job-filter">${["Active", ...JOB_STATUSES, "All"].map((f) => `<button class="btn btn-sm ${f === filter ? "sel" : ""}" data-filter="${f}">${f}</button>`).join("")}</div>
    ${shown.length ? `<ul class="jobs">${shown.map(jobRow).join("")}</ul>` : `<div class="blankslate">
      <h3>${state.jobs.length ? "Nothing here" : "No applications yet"}</h3>
      <p class="muted">${state.jobs.length ? "Try another filter." : "Add one yourself, or add one from the Job leads tab."}</p>
    </div>`}`}`;

  if (jt === "interview" && window.InterviewTrainer) window.InterviewTrainer.mount(el.querySelector("#iv-trainer"));
  const fresh = openLeads();
  const later = comingLeads();
  const watch = watchLeads();
  const hide = (l) => {
    state.hiddenLeads = [...(state.hiddenLeads || []), norm(l.url)];
    try { localStorage.setItem("content-dashboard-hidden-leads-v1", JSON.stringify(state.hiddenLeads)); } catch { /* storage unavailable */ }
    renderJobs();
  };
  const track = (l) => {
    upsertJob({ id: newId(), status: "To apply", company: l.company, role: l.role, kind: JOB_KINDS.includes(l.kind) ? l.kind : "Job", url: l.url, deadline: l.deadline || "", salary: l.pay || "", notes: [l.opens ? `Opens ${l.opens}` : "", l.when ? `Usually hires ${l.when}` : "", l.location, l.why, l.checked].filter(Boolean).join(". ") });
    renderJobs();
  };
  el.querySelectorAll("[data-jtab]").forEach((b) => b.addEventListener("click", () => { state.jobsTab = b.dataset.jtab; try { localStorage.setItem("content-dashboard-jobs-tab-v1", state.jobsTab); } catch { /* storage unavailable */ } renderJobs(); }));
  el.querySelector(".leads")?.addEventListener("toggle", (e) => { state.leadsOpen = e.target.open; });
  const setLF = (k, v) => { state.leadFilter = { ...(state.leadFilter || {}), [k]: v }; try { localStorage.setItem("content-dashboard-lead-filter-v1", JSON.stringify(state.leadFilter)); } catch { /* storage unavailable */ } renderJobs(); };
  el.querySelector("#lead-sort")?.addEventListener("change", (e) => setLF("sort", e.target.value));
  el.querySelectorAll("[data-ltype]").forEach((b) => b.addEventListener("click", (e) => { e.preventDefault(); setLF("type", b.dataset.ltype); }));
  el.querySelectorAll("[data-lplace]").forEach((b) => b.addEventListener("click", (e) => { e.preventDefault(); setLF("place", b.dataset.lplace); }));
  el.querySelectorAll("[data-ltab]").forEach((b) => b.addEventListener("click", (e) => { e.preventDefault(); state.leadsTab = b.dataset.ltab; renderJobs(); }));
  el.querySelectorAll("[data-lead]").forEach((b) => b.addEventListener("click", () => track(fresh[Number(b.dataset.lead)])));
  el.querySelectorAll("[data-soon]").forEach((b) => b.addEventListener("click", () => track(later[Number(b.dataset.soon)])));
  el.querySelectorAll("[data-hide-lead]").forEach((b) => b.addEventListener("click", () => hide(fresh[Number(b.dataset.hideLead)])));
  el.querySelectorAll("[data-hide-soon]").forEach((b) => b.addEventListener("click", () => hide(later[Number(b.dataset.hideSoon)])));
  el.querySelectorAll("[data-watch]").forEach((b) => b.addEventListener("click", () => track(watch[Number(b.dataset.watch)])));
  el.querySelectorAll("[data-hide-watch]").forEach((b) => b.addEventListener("click", () => hide(watch[Number(b.dataset.hideWatch)])));
  $("#job-add").addEventListener("click", () => { state.jobEdit = "new"; renderJobs(); $("#job-form input")?.focus(); });
  el.querySelectorAll("[data-filter]").forEach((b) => b.addEventListener("click", () => { state.jobFilter = b.dataset.filter; renderJobs(); }));
  const form = $("#job-form");
  if (form) {
    $("#job-cancel").addEventListener("click", () => { state.jobEdit = null; renderJobs(); });
    form.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const f = Object.fromEntries(new FormData(form).entries());
      for (const k of Object.keys(f)) f[k] = f[k].trim();
      const job = { ...(editing || { id: newId() }), ...f };
      if (job.status === "Applied" && !job.applied) job.applied = todayKey();
      if (job.applied && !job.followUp && job.status === "Applied") job.followUp = addDays(job.applied, FOLLOW_UP_DAYS);
      upsertJob(job);
      state.jobEdit = null;
      renderJobs();
    });
  }
  el.querySelectorAll(".job").forEach((li) => {
    const job = state.jobs.find((j) => j.id === li.dataset.id);
    li.querySelector("[data-status]").addEventListener("change", (e) => { setStatus(job, e.target.value); renderJobs(); });
    li.querySelector("[data-edit]").addEventListener("click", () => { state.jobEdit = job.id; renderJobs(); window.scrollTo(0, 0); });
    li.querySelector("[data-del]").addEventListener("click", (e) => {
      const b = e.currentTarget;
      if (b.dataset.confirm) { removeJob(job.id); renderJobs(); return; }
      b.dataset.confirm = "1"; b.textContent = "Confirm delete";
      setTimeout(() => { if (b.isConnected) { delete b.dataset.confirm; b.textContent = "Delete"; } }, 3000);
    });
  });
}

// ---------- routing ----------
function render() {
  const app = location.hash.slice(1) === "inbox" ? "inbox" : "jobs";
  document.querySelectorAll(".apps a").forEach((a) => {
    const on = a.dataset.app === app;
    a.classList.toggle("on", on);
    if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  });
  $("#view-inbox").hidden = app !== "inbox";
  $("#view-jobs").hidden = app !== "jobs";
  if (app === "inbox") { renderInbox(); return; }
  renderJobs();
  if (!state.leads) loadLeads().then(() => { if (location.hash.slice(1) !== "inbox") renderJobs(); });
}

// ---------- start ----------
(async () => {
  state.jobs = loadJobs();
  try { state.hiddenLeads = JSON.parse(localStorage.getItem("content-dashboard-hidden-leads-v1")) || []; } catch { state.hiddenLeads = []; }
  bindLogin();
  window.addEventListener("hashchange", () => { render(); window.scrollTo(0, 0); });
  render();
  initSupabase();
})();

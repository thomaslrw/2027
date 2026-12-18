// 2027 dashboard. What it shows comes from the JSON files in data/.
// Your own items (ideas, opportunities, saved reels, statuses) save in this browser,
// and in Supabase (table brand_items) once you sign in.

const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const safeUrl = (u) => (typeof u === "string" && u.startsWith("https://") ? u : null);
const fmt = (n) => Number(n || 0).toLocaleString("en-GB", { notation: n >= 10000 ? "compact" : "standard", maximumFractionDigits: 1 });
const day = (d) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const CHECK_KEY = "branding-checklist-v1";

const FILES = ["presets", "posts", "posts-archive", "spark", "foryou", "life", "brand", "icp", "content", "checklist", "inspiration", "opportunities", "ideas", "reels", "news", "analytics", "top-posts", "performance", "sleep", "health"];
const MAIN = ["today", "content", "spark", "data", "opportunities", "inspiration", "news", "analytics"];
const LIFE = ["vision", "goals", "habits", "training", "review"];
const FOUND = ["icp", "brand", "pillars", "presets", "checklist"];
const VIEWS = [...MAIN, ...LIFE, ...FOUND];
const data = {};
const state = {};

const HERO = {
  presets: ["Foundations · Presets", "One look, <em>every</em> video.", "Your editing and branding baseline. Change anything when you find something better."],
  data: ["Data", "Follow the <em>numbers</em>.", "Everything you tick, log and post, turned into what's working, the holes, and what to double down on."],
  today: ["", "", ""],
  vision: ["Life · Vision", "Why I'm <em>doing this</em>.", "Come back here when doubt hits or you drift off track."],
  goals: ["Life · Goals", "2027, <em>on purpose</em>.", "Where the year is going, quarter by quarter."],
  habits: ["Life · Habits", "Small things, <em>every day</em>.", "The daily checklist, tracked over time."],
  training: ["Life · Training", "Show up and <em>lift</em>.", "Seven days, starting Monday."],
  review: ["Life · Weekly review", "What <em>worked</em> this week?", "Five minutes every Sunday. Honest answers only."],
  content: ["Content · Daily", "Three posts a day. <em>Real work</em>, shown working.", "Today's three, the queue behind them, and the ideas in your head."],
  spark: ["Spark", "Things to <em>react</em> to.", "Positions, prompts and problems to get your own opinions and ideas flowing."],
  opportunities: ["Opportunities", "Open <em>doors</em>, not just deals.", "UGC, brand deals, collabs and the people worth knowing. Content first, outreach light."],
  inspiration: ["Inspiration", "Study what <em>works</em>. Never copy it.", "Top posts from the creators you follow, ranked by views, plus reels you've saved."],
  news: ["AI News · Filtered", "AI that actually <em>helps</em>.", "Every story comes with why your audience cares, how it fits the mission and a hook to post it. Hype gets skipped."],
  analytics: ["Analytics · Buffer", "What's <em>landing</em>.", "Posts, views and engagement across Instagram, TikTok and YouTube."],
  icp: ["Foundations · ICP", "Who I'm <em>talking</em> to.", ""],
  brand: ["Foundations · Brand", "", ""],
  pillars: ["Foundations · Pillars", "What I post, and <em>how</em>.", ""],
  checklist: ["Foundations · Checklist", "Before anything <em>goes out</em>.", "Tick every box, then post."],
};

// ---------- your own items ----------
const STORE_KEY = "branding-items-v1";
const sync = { sb: null, user: null };
let items = loadItems();
function loadItems() { try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch { return {}; } }
function saveLocal() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(items)); }
  catch {
    // storage full (journal photos): keep only the last 7 photos on this device; all of them stay in sync when signed in
    try {
      const keep = new Set(Object.values(items).filter((i) => i.kind === "journal" && i.photo).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 7).map((i) => i.id));
      const lite = Object.fromEntries(Object.entries(items).map(([k, v]) => [k, v.kind === "journal" && v.photo && !keep.has(k) ? { ...v, photo: "" } : v]));
      localStorage.setItem(STORE_KEY, JSON.stringify(lite));
    } catch { /* storage unavailable */ }
  }
}
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const byKind = (k) => Object.values(items).filter((i) => i.kind === k && !i.deleted).sort((x, y) => (y.created || "").localeCompare(x.created || ""));

async function putItem(it) {
  it.updated = new Date().toISOString();
  items[it.id] = it;
  saveLocal();
  if (!sync.sb || !sync.user) return;
  const { error } = await sync.sb.from("brand_items").upsert({ id: it.id, kind: it.kind, data: it, updated_at: it.updated }, { onConflict: "id" });
  setSync(error ? "Sync failed, saved here" : "Synced", !error);
}
async function dropItem(id) {
  delete items[id];
  saveLocal();
  if (!sync.sb || !sync.user) return;
  const { error } = await sync.sb.from("brand_items").delete().eq("id", id);
  setSync(error ? "Sync failed, saved here" : "Synced", !error);
}
async function loadCloud() {
  const { data: rows, error } = await sync.sb.from("brand_items").select("id, data, updated_at");
  if (error) { setSync(error.code === "42P01" ? "Run supabase/brand.sql to sync" : "Sync failed, saved here", false); return; }
  const cloud = {};
  for (const r of rows) cloud[r.id] = r.data;
  const up = Object.values(items).filter((it) => !cloud[it.id] || (it.updated || "") > (cloud[it.id].updated || ""));
  if (up.length) {
    await sync.sb.from("brand_items").upsert(up.map((it) => ({ id: it.id, kind: it.kind, data: it, updated_at: it.updated || new Date().toISOString() })), { onConflict: "id" });
    for (const it of up) cloud[it.id] = it;
  }
  items = cloud;
  saveLocal();
  setSync("Synced", true);
}
function setSync(text, ok) { const s = $("#sync-status"); s.textContent = text; s.classList.toggle("ok", !!ok); }
async function initSync() {
  const cfg = window.DASHBOARD_CONFIG || {};
  const lib = window.supabase;
  if (!cfg.supabaseUrl || !cfg.supabaseAnonKey || !lib?.createClient) return;
  const btn = $("#sync-btn");
  btn.hidden = false;
  sync.sb = lib.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
  const onAuth = async (session) => {
    sync.user = session?.user || null;
    btn.textContent = sync.user ? "Sign out" : "Sign in";
    if (sync.user) { setSync("Syncing", false); await loadCloud(); } else setSync("Saved on this device", false);
    render();
  };
  const { data: s } = await sync.sb.auth.getSession();
  await onAuth(s.session);
  sync.sb.auth.onAuthStateChange((_e, session) => { if ((session?.user?.id || null) !== (sync.user?.id || null)) onAuth(session); });
  btn.addEventListener("click", async () => { if (sync.user) await sync.sb.auth.signOut(); else { $("#login-msg").textContent = ""; $("#login").showModal(); } });
  $("#login-cancel").addEventListener("click", () => $("#login").close());
  $("#login-form").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const msg = $("#login-msg");
    msg.textContent = "Sending...";
    const { error } = await sync.sb.auth.signInWithOtp({ email: $("#login-email").value.trim(), options: { emailRedirectTo: location.origin + location.pathname } });
    msg.textContent = error ? "Couldn't send the link: " + error.message : "Check your email for the sign-in link.";
  });
}

// ---------- building blocks ----------
const block = (kicker, title, inner, sub = "", right = "") => `<section class="block">
  ${kicker || title ? `<div class="block-head"><div>${kicker ? `<p class="mono kicker">${esc(kicker)}</p>` : ""}${title ? `<h2>${esc(title)}</h2>` : ""}${sub ? `<p class="sub">${esc(sub)}</p>` : ""}</div>${right}</div>` : ""}
  ${inner}</section>`;
const list = (arr, cls = "") => `<ul class="list ${cls}">${arr.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>`;
const chips = (arr, cls = "") => `<div class="chips">${arr.map((i) => `<span class="chip ${cls}">${esc(i)}</span>`).join("")}</div>`;
const card = (tag, title, body, cls = "") => `<div class="glass card ${cls}">${tag ? `<span class="tag">${esc(tag)}</span>` : ""}${title ? `<h3>${esc(title)}</h3>` : ""}${body}</div>`;

// ---------- Content: a queue of planned posts, three a day, rolling forward ----------
// earlier months' posts come first, so anything never ticked is next in line
const postList = () => [...(data["posts-archive"].posts || []), ...data.posts.posts];
const notStarted = () => dkey() < data.posts.start;
const postDone = (id) => items["pdone-" + id];
function todaysPosts() {
  if (notStarted()) return [];
  const k = dkey();
  const doneToday = postList().filter((p) => postDone(p.id)?.date === k);
  const undone = postList().filter((p) => !postDone(p.id));
  return [...doneToday, ...undone.slice(0, Math.max(0, 3 - doneToday.length))];
}
function upcomingPosts() {
  const shown = new Set(todaysPosts().map((p) => p.id));
  return postList().filter((p) => !postDone(p.id) && !shown.has(p.id));
}
const hookPick = (id) => items["hook-" + id];
const chosenHook = (p) => { const h = hookPick(p.id); return p.hooks?.[h?.i]?.text || p.hook; };
function hookBlock(p, full) {
  const pick = hookPick(p.id);
  if (!p.hooks?.length || (!full && pick)) return `<p class="hookline"><span class="mono say">Say</span>"${esc(chosenHook(p))}"</p>`;
  return `<div class="hookopts"><span class="mono say">${pick ? "Say" : "Pick a hook"}</span>${p.hooks.map((h, i) => `<button class="hookopt ${pick?.i === i ? "sel" : ""}" data-hook="${esc(p.id)}" data-hi="${i}"><span class="mono">${esc(h.angle)}</span>"${esc(h.text)}"</button>`).join("")}</div>`;
}
async function pickHook(id, i) {
  if (hookPick(id)?.i === i) await dropItem("hook-" + id);
  else await putItem({ id: "hook-" + id, kind: "hook", post: id, i, created: new Date().toISOString() });
  render();
}
const PILLAR_TAG = { "Breakdowns": "pb", "Tested": "pt", "Explained": "pe", "Slop vs real": "ps" };
function postCard(p, n, full) {
  const done = !!postDone(p.id);
  const beat = (label, text) => text ? `<dt>${esc(label)}</dt><dd>${esc(text)}</dd>` : "";
  return `<article class="glass card postc ${done ? "done" : ""}">
    <div class="postc-top"><span class="num-s">${String(n).padStart(2, "0")}</span>${p.slot ? `<span class="ptag pslot">${esc(p.slot)}</span>` : ""}<span class="ptag ${PILLAR_TAG[p.pillar] || ""}">${esc(p.pillar)}</span><span class="fmt">${esc(p.format)}</span></div>
    <h3>${esc(p.title)}</h3>
    ${hookBlock(p, full)}
    ${full ? `<dl class="beats">
      ${beat("Stakes", p.stakes)}
      ${p.steps?.length ? `<dt>Steps</dt><dd><ol>${p.steps.map((x) => `<li>${esc(x)}</li>`).join("")}</ol></dd>` : ""}
      ${beat("Twist", p.twist)}${beat("Payoff", p.payoff)}${beat("Takeaway", p.takeaway)}${beat("Close", p.close)}
      ${beat("On screen", p.show)}
    </dl>
    ${p.prep ? `<p class="prep">Prep: ${esc(p.prep)}</p>` : ""}
    ${p.research?.length ? `<div class="research"><span class="tag">Read first</span>${list(p.research)}</div>` : ""}
    <p class="why"><b>Why it's here:</b> ${esc(p.why)}</p>` : ""}
    <div class="acts" style="margin-top:14px">
      <button class="btn sm ${done ? "sel" : "primary"}" data-pdone="${esc(p.id)}">${done ? "Posted ✓ (undo)" : "Mark as posted"}</button>
      ${full ? "" : `<button class="btn sm ghost" data-popen="${esc(p.id)}">${state.openPost === p.id ? "Hide" : "Open"}</button>`}
    </div>
  </article>`;
}
function renderContent() {
  const all = postList();
  const today = todaysPosts();
  const up = upcomingPosts();
  const doneCount = all.filter((p) => postDone(p.id)).length;
  const idx = (p) => all.indexOf(p) + 1;
  const offset = today.length;
  const base = notStarted() ? new Date(data.posts.start + "T12:00:00") : new Date();
  const when = (i) => { const d = addDays(base, Math.floor((i + offset) / 3)); return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }); };
  const s = data.posts;
  const pillars = data.content.pillars.map((p) => p.name);
  const mine = byKind("idea");

  return block("Today · " + new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }), notStarted() ? "Starts " + day(data.posts.start + "T12:00:00") : today.length ? "Today's three" : "All posted", today.length
      ? `<div class="today-posts">${today.map((p) => postCard(p, idx(p), true)).join("")}</div>`
      : notStarted() ? `<div class="glass empty-state"><h3>Nothing to film today</h3><p class="muted" style="margin:0">The first three are at the top of the queue below. Have a read tonight.</p></div>`
      : `<div class="glass empty-state"><h3>Every planned post is out</h3><p class="muted" style="margin:0">Next month's plan lands on the 1st.</p></div>`,
      s.note, `<span class="pill">${doneCount} / ${all.length} posted</span>`) +
    block("Coming up", "The queue", up.length ? `<div class="queue">${up.map((p, i) => `<div class="qrow ${state.openPost === p.id ? "open" : ""}">
        <span class="qdate mono">${esc(when(i))}</span>${state.openPost === p.id ? postCard(p, idx(p), true) : `<button class="glass qitem" data-popen="${esc(p.id)}"><span class="num-s">${String(idx(p)).padStart(2, "0")}</span>${p.slot ? `<span class="ptag pslot">${esc(p.slot)}</span>` : ""}<span class="qtitle">${esc(p.title)}</span></button>`}
      </div>`).join("")}</div>` : `<p class="muted">Nothing left in the queue this month.</p>`, "Miss a day and everything moves forward, so the order never breaks.") +
    block("Every post", "The structure", `<div class="grid g2"><div class="glass card"><ol class="structure">${s.structure.map((b) => `<li><b>${esc(b.beat)}</b> <span class="mono">${esc(b.time)}</span><p>${esc(b.rule)}</p></li>`).join("")}</ol></div>
      <div class="glass card"><span class="tag">Non-negotiables</span>${list(s.rules)}</div></div>`, "Built from retention research: small specific curiosity gaps, stacked loops, a surprise halfway, and a payoff you can see.") +
    block("Capture", "Your ideas", `
      <div class="glass card capture">
        <textarea class="input" id="idea-text" placeholder="Type an idea the moment it hits you..."></textarea>
        <div class="row"><select class="input" id="idea-pillar" style="flex:0 1 240px"><option value="">Type (optional)</option>${[...pillars, "Opinion", "Personal"].map((p) => `<option>${esc(p)}</option>`).join("")}</select><button class="btn primary" id="idea-add">Save idea</button></div>
      </div>
      ${mine.length ? `<div class="ideas-list">${mine.map((i) => `
        <div class="glass idea ${i.done ? "done" : ""}"><div><p>${esc(i.text)}</p><p class="meta">${esc(i.pillar || "Idea")} · ${esc(day(i.created))}</p></div>
        <span class="acts"><button class="btn sm" data-done="${esc(i.id)}">${i.done ? "Undo" : "Made it"}</button><button class="btn sm ghost" data-del="${esc(i.id)}">Delete</button></span></div>`).join("")}</div>`
        : `<p class="muted small" style="margin-top:14px">Nothing saved yet. Ideas stay here until you delete them.</p>`}`);
}
async function togglePost(id) {
  if (postDone(id)) await dropItem("pdone-" + id);
  else await putItem({ id: "pdone-" + id, kind: "pdone", post: id, date: dkey(), created: new Date().toISOString() });
  render();
}
function bindPosts() {
  $$("[data-pdone]").forEach((b) => b.addEventListener("click", () => togglePost(b.dataset.pdone)));
  $$("[data-hook]").forEach((b) => b.addEventListener("click", () => pickHook(b.dataset.hook, Number(b.dataset.hi))));
  $$("[data-popen]").forEach((b) => b.addEventListener("click", () => { state.openPost = state.openPost === b.dataset.popen ? null : b.dataset.popen; render(); }));
}
function bindIdeaCapture() {
  $("#idea-add")?.addEventListener("click", async () => {
    const text = $("#idea-text").value.trim();
    if (!text) return;
    await putItem({ id: "idea-" + uid(), kind: "idea", text, pillar: $("#idea-pillar").value, done: false, created: new Date().toISOString() });
    render();
  });
  $$("[data-done]").forEach((b) => b.addEventListener("click", async () => { const it = items[b.dataset.done]; if (it) { it.done = !it.done; await putItem(it); render(); } }));
}
function bindContent() { bindPosts(); bindIdeaCapture(); }

// ---------- Spark ----------
function renderSpark() {
  const sp = data.spark;
  const saveBtn = (text, type) => `<button class="btn sm ghost" data-spark="${esc(text)}" data-type="${esc(type)}">Save as idea</button>`;
  return block("This month", "Positions to react to", `<div class="grid g2">${sp.positions.map((x) => `<div class="glass card spark"><p class="big">${esc(x)}</p><div class="acts">${saveBtn(x, "Opinion")}</div></div>`).join("")}</div>`, sp.intro) +
    block("Sit with these", "Prompts", `<div class="grid g2">${sp.prompts.map((x) => `<div class="glass card spark"><p>${esc(x)}</p><div class="acts">${saveBtn(x, "Personal")}</div></div>`).join("")}</div>`) +
    block("The ICP's words", "Problems to solve on camera", `<div class="grid g4">${sp.pains.map((x) => `<div class="glass card spark"><p>${esc(x)}</p><div class="acts">${saveBtn(x, "Breakdowns")}</div></div>`).join("")}</div>`) +
    block("Try one this week", "Formats that are working", `<div class="grid g2">${sp.formats.map((f) => card(f.from, f.name, `<p class="muted">${esc(f.how)}</p>`)).join("")}</div>`);
}
function bindSpark() {
  $$("[data-spark]").forEach((b) => b.addEventListener("click", async () => {
    await putItem({ id: "idea-" + uid(), kind: "idea", text: b.dataset.spark, pillar: b.dataset.type, done: false, created: new Date().toISOString() });
    b.textContent = "Saved to Content ✓"; b.disabled = true;
  }));
}

// ---------- Opportunities ----------
function renderOpportunities() {
  const o = data.opportunities;
  const opps = byKind("opp");
  const lanes = o.statuses.map((st) => {
    const inLane = opps.filter((x) => (x.status || o.statuses[0]) === st);
    return `<div class="glass lane"><h4>${esc(st)} <b>${inLane.length}</b></h4>${inLane.map((x) => {
      const url = safeUrl(x.link);
      return `<div class="opp"><b>${esc(x.name)}</b><p class="meta">${esc(x.type)}${x.note ? " · " + esc(x.note) : ""}</p>
        <div class="acts"><select class="input" data-move="${esc(x.id)}">${o.statuses.map((s) => `<option ${s === st ? "selected" : ""}>${esc(s)}</option>`).join("")}</select>
        ${url ? `<a class="btn sm" href="${esc(url)}" target="_blank" rel="noopener">Open</a>` : ""}<button class="btn sm ghost" data-del="${esc(x.id)}">✕</button></div></div>`;
    }).join("")}</div>`;
  }).join("");

  return block("Pipeline", "Who you're working towards", `
      <div class="glass card capture" style="margin-bottom:14px"><div class="row" style="margin-top:0">
        <input class="input" id="opp-name" placeholder="Brand, person or platform">
        <select class="input" id="opp-type" style="flex:0 1 170px">${o.types.map((t) => `<option>${esc(t)}</option>`).join("")}</select>
        <input class="input" id="opp-note" placeholder="Note (optional)">
        <input class="input" id="opp-link" placeholder="https:// link (optional)">
        <button class="btn primary" id="opp-add">Add</button></div></div>
      <div class="pipeline">${lanes}</div>`, o.intro) +
    block("The approach", "Quality first, then get seen", `<div class="grid g3">${o.approach.map((a, i) => card("", a.title, `<p class="stage-num">0${i + 1} · ${esc(a.stage)}</p><p class="muted">${esc(a.text)}</p>${list(a.steps)}`)).join("")}</div>`) +
    block("Where to get seen", "Platforms and places", `<div class="grid g3">${o.platforms.map((p) => {
      const url = safeUrl(p.url);
      return card(p.type, "", `<h3>${esc(p.name)}${url ? `<a class="small" href="${esc(url)}" target="_blank" rel="noopener">Visit ↗</a>` : ""}</h3><p class="muted">${esc(p.what)}</p>`, "platform");
    }).join("")}</div>`) +
    block("Deal rules", "What I say yes to", `<div class="grid g2">${card("Rules", "", list(o.rules))}${card("Brands that fit", "", list(o.brandFits.map((b) => b.type + ": " + b.why)))}</div>`);
}
function bindOpportunities() {
  $("#opp-add").addEventListener("click", async () => {
    const name = $("#opp-name").value.trim();
    if (!name) return;
    const link = $("#opp-link").value.trim();
    await putItem({ id: "opp-" + uid(), kind: "opp", name, type: $("#opp-type").value, note: $("#opp-note").value.trim(), link: safeUrl(link) || "", status: data.opportunities.statuses[0], created: new Date().toISOString() });
    render();
  });
  $$("[data-move]").forEach((s) => s.addEventListener("change", async () => { const it = items[s.dataset.move]; if (it) { it.status = s.value; await putItem(it); render(); } }));
}

// ---------- Inspiration ----------
function reelCode(url) { const m = String(url || "").match(/instagram\.com\/(?:[\w.]+\/)?(?:reel|reels|p|tv)\/([\w-]+)/i); return m ? m[1] : null; }
const allCreators = () => data.inspiration.groups.flatMap((g) => g.creators);
function renderInspiration() {
  const tp = data["top-posts"];
  const creators = allCreators();
  const cf = state.creatorFilter || "All";
  const posts = (tp.posts || []).filter((p) => cf === "All" || p.handle === cf);
  const handles = ["All", ...new Set((tp.posts || []).map((p) => p.handle))];
  const top = tp.posts?.length
    ? `<div class="filters">${handles.map((h) => `<button class="btn sm ${h === cf ? "sel" : ""}" data-cf="${esc(h)}">${esc(h)}</button>`).join("")}</div>
       <div class="posts">${posts.slice(0, 24).map((p) => `<div class="glass tp">
          <span class="tag" style="margin:0">@${esc(p.handle)} · ${esc(day(p.date))}</span>
          <div class="stat">${fmt(p.views)}<small>views</small></div>
          <p class="mono" style="color:var(--muted);margin:0">${fmt(p.likes)} likes · ${fmt(p.comments)} comments</p>
          <p class="cap">${esc(p.caption || "")}</p>
          <div class="acts" style="margin-top:auto">${state.open === p.code ? "" : `<button class="btn sm" data-watch="${esc(p.code)}">Watch here</button>`}<a class="btn sm ghost" href="https://www.instagram.com/reel/${esc(p.code)}/" target="_blank" rel="noopener">Instagram ↗</a></div>
          ${state.open === p.code ? `<iframe loading="lazy" src="https://www.instagram.com/reel/${esc(p.code)}/embed/" title="Reel by ${esc(p.handle)}"></iframe>` : ""}
        </div>`).join("")}</div>`
    : `<div class="glass empty-state"><h3>Top posts appear here automatically</h3><p class="muted">Once a week, the site pulls each creator's recent posts from Scrape Creators and ranks them by views. It needs your API key added once:</p>
        <ol class="steps-list"><li>Copy your key from <a href="https://app.scrapecreators.com" target="_blank" rel="noopener">app.scrapecreators.com</a></li>
        <li>In the GitHub repo: Settings → Secrets and variables → Actions → New repository secret</li>
        <li>Name it <code>SCRAPE_CREATORS_API_KEY</code>, paste the key, save</li>
        <li>Actions tab → Refresh top posts → Run workflow</li></ol></div>`;

  const fy = data.foryou;
  const pf = state.fyPlat || "All";
  const fyItems = (fy.items || []).filter((x) => pf === "All" || x.platform === pf);
  const embed = (x) => x.platform === "tiktok" ? `https://www.tiktok.com/embed/v2/${encodeURIComponent(x.id)}` : `https://www.instagram.com/reel/${encodeURIComponent(x.id)}/embed/`;
  const forYou = fy.items?.length
    ? `<div class="filters">${["All", "instagram", "tiktok"].map((p) => `<button class="btn sm ${p === pf ? "sel" : ""}" data-fyp="${p}">${p === "All" ? "All" : p === "tiktok" ? "TikTok" : "Instagram"}</button>`).join("")}</div>
       <div class="posts">${fyItems.map((x) => { const url = safeUrl(x.url); const key = x.platform + x.id; return `<div class="glass tp">
          <span class="tag" style="margin:0">${x.platform === "tiktok" ? "TikTok" : "Instagram"} · @${esc(x.handle)}</span>
          <div class="stat">${fmt(x.views)}<small>views</small></div>
          ${x.outlier ? `<p class="mono" style="color:var(--orange-2);margin:0">${esc(Number(x.outlier).toFixed(1))}× their usual</p>` : ""}
          <p class="cap">${esc(x.why || x.caption || "")}</p>
          <div class="acts" style="margin-top:auto">${state.open === key ? "" : `<button class="btn sm" data-watch="${esc(key)}">Watch here</button>`}${url ? `<a class="btn sm ghost" href="${esc(url)}" target="_blank" rel="noopener">Open ↗</a>` : ""}</div>
          ${state.open === key ? `<iframe loading="lazy" src="${esc(embed(x))}" title="Video by ${esc(x.handle)}" allow="encrypted-media"></iframe>` : ""}
        </div>`; }).join("")}</div>`
    : `<div class="glass empty-state"><h3>Your For You feed fills every Monday</h3><p class="muted" style="margin:0">Reels and TikToks in your space that beat the creator's usual views by a mile, from people you follow and people you don't. Each one comes with why it worked.</p></div>`;

  const mine = byKind("reel");
  const shared = (data.reels.reels || []).map((r) => ({ ...r, shared: true }));
  const reels = [...mine, ...shared];
  return block("For you", "Videos that broke out this week", forYou, fy.updated ? "Updated " + day(fy.updated) + "." : "") +
    block("Top posts", "From the creators you follow", top, tp.updated ? "Updated " + day(tp.updated) + ". Ranked by views across the last few weeks." : "") +
    block("Saved", "Reels to study", `
      <div class="glass card capture"><div class="row" style="margin-top:0">
        <input class="input" id="reel-url" placeholder="Paste an Instagram reel link">
        <input class="input" id="reel-note" placeholder="What's worth taking from it?">
        <button class="btn primary" id="reel-add">Save</button></div><p class="small" id="reel-msg" style="margin:8px 0 0;color:var(--orange-2)"></p></div>
      ${reels.length ? `<div class="reels" style="margin-top:14px">${reels.map((r) => {
        const code = reelCode(r.url);
        return code ? `<div class="glass reel"><iframe loading="lazy" src="https://www.instagram.com/reel/${esc(code)}/embed/" title="Saved reel"></iframe>
          ${r.note ? `<p class="small" style="margin:10px 4px 0">${esc(r.note)}</p>` : ""}
          <div class="reel-foot"><span class="tag" style="margin:0">${esc(r.creator || "Saved")}</span>${r.shared ? "" : `<button class="btn sm ghost" data-del="${esc(r.id)}">Remove</button>`}</div></div>` : "";
      }).join("")}</div>` : ""}`) +
    block("Creators", "Who I learn from", `<div class="grid g3">${creators.map((c) => {
      const url = safeUrl(c.url);
      return card("@" + c.handle, c.name, `<p class="muted">${esc(c.who)}</p><p class="small"><span class="hl">Take:</span> ${esc(c.take)}</p><p class="small"><span class="hl">Leave:</span> ${esc(c.leave)}</p>${url ? `<a class="small" href="${esc(url)}" target="_blank" rel="noopener">Open profile ↗</a>` : ""}`);
    }).join("")}</div>`, data.inspiration.note);
}
function bindInspiration() {
  $("#reel-add").addEventListener("click", async () => {
    const url = $("#reel-url").value.trim();
    if (!reelCode(url)) { $("#reel-msg").textContent = "That doesn't look like an Instagram reel or post link."; return; }
    await putItem({ id: "reel-" + uid(), kind: "reel", url, note: $("#reel-note").value.trim(), created: new Date().toISOString() });
    render();
  });
  $$("[data-cf]").forEach((b) => b.addEventListener("click", () => { state.creatorFilter = b.dataset.cf; render(); }));
  $$("[data-fyp]").forEach((b) => b.addEventListener("click", () => { state.fyPlat = b.dataset.fyp; render(); }));
  $$("[data-watch]").forEach((b) => b.addEventListener("click", () => { state.open = b.dataset.watch; render(); }));
}

// ---------- AI News ----------
function renderNews() {
  const n = data.news;
  const area = state.newsArea || "All";
  const all = n.items.filter((s) => s.verdict !== "Skip");
  const skipped = n.items.length - all.length;
  const areas = ["All", ...new Set(all.map((s) => s.area).filter(Boolean))];
  const shown = (state.showSkipped ? n.items : all).filter((s) => area === "All" || s.area === area || s.verdict === "Skip");
  const order = { "Post it": 0, "Try first": 1, "Watch": 2, "Skip": 3 };
  shown.sort((x, y) => (order[x.verdict] ?? 9) - (order[y.verdict] ?? 9) || (y.date || "").localeCompare(x.date || ""));
  const vcls = (v) => v === "Post it" || v === "Show it" ? "go" : v === "Try first" ? "try" : v === "Watch" ? "watch" : "skip";
  const counts = { post: all.filter((s) => vcls(s.verdict) === "go").length, try: all.filter((s) => s.verdict === "Try first").length, watch: all.filter((s) => s.verdict === "Watch").length };
  return block("Updated " + day(n.updated), "What's new, filtered for the mission", `
    <div class="glass filter-note"><span class="dot"></span><p class="small" style="margin:0"><b>The filter:</b> <span class="muted">${esc(n.filter)}</span></p></div>
    <div class="news-bar"><div class="chips">${areas.map((a) => `<button class="nchip ${a === area ? "on" : ""}" data-narea="${esc(a)}">${esc(a)}</button>`).join("")}</div>
      <p class="mono small muted">${counts.post} to post · ${counts.try} to test first · ${counts.watch} to watch</p></div>
    <div class="news">${shown.map((s, i) => {
      const url = safeUrl(s.url); const c = vcls(s.verdict);
      return `<article class="glass story ${c === "skip" ? "skip" : ""}">
        <div><p class="src">${esc(day(s.date))} · ${esc(s.source)}${s.area && s.area !== "Skip" ? ` · ${esc(s.area)}` : ""}</p>
          <h3>${esc(s.title)}<span class="verdict ${c}">${esc(s.verdict)}</span></h3>
          <p class="muted">${esc(s.what)}</p>
          ${s.uk ? `<p class="uk mono small">UK: ${esc(s.uk)}</p>` : ""}
          ${url ? `<a class="small" href="${esc(url)}" target="_blank" rel="noopener">Read the source ↗</a>` : ""}</div>
        <dl class="angle"><dt>Why the ICP cares</dt><dd>${esc(s.sam)}</dd>
          ${s.mission ? `<dt>The mission link</dt><dd>${esc(s.mission)}</dd>` : ""}
          ${s.hook ? `<dt>Hook</dt><dd class="hook"><span>"${esc(s.hook)}"</span><button class="btn sm ghost" data-nhook="${i}">Copy</button></dd>` : ""}
          <dt>How to post it</dt><dd>${esc(s.format)}</dd></dl>
      </article>`;
    }).join("")}</div>
    ${skipped ? `<p style="margin-top:16px"><button class="btn sm ghost" id="toggle-skip">${state.showSkipped ? "Hide" : "Show"} ${skipped} skipped</button></p>` : ""}`,
    "Post it: ready to film. Try first: test it on a real job before posting. Watch: not in the UK yet, post when it lands.");
}
function bindNews() {
  $("#toggle-skip")?.addEventListener("click", () => { state.showSkipped = !state.showSkipped; render(); });
  $$("[data-narea]").forEach((b) => b.addEventListener("click", () => { state.newsArea = b.dataset.narea; render(); }));
  $$("[data-nhook]").forEach((b) => b.addEventListener("click", async () => {
    const t = b.closest(".hook").querySelector("span").textContent.replace(/^"|"$/g, "");
    try { await navigator.clipboard.writeText(t); b.textContent = "Copied"; } catch { b.textContent = "Couldn't copy"; }
    setTimeout(() => (b.textContent = "Copy"), 1500);
  }));
}

// ---------- Analytics ----------
const SERVICE = { instagram: "IG", tiktok: "TT", youtube: "YT" };

// ---------- Toolkit (link in bio) click counts, from the tool-kit page ----------
let KIT = null; // null = not loaded, false = not set up, array = rows
async function loadKit() {
  const cfg = window.DASHBOARD_CONFIG || {};
  if (!cfg.supabaseUrl) { KIT = false; return; }
  try {
    const r = await fetch(cfg.supabaseUrl + "/rest/v1/rpc/kit_stats", { method: "POST", headers: { apikey: cfg.supabaseAnonKey, Authorization: "Bearer " + cfg.supabaseAnonKey, "Content-Type": "application/json" }, body: JSON.stringify({ days: 90 }) });
    KIT = r.ok ? await r.json() : false;
  } catch { KIT = false; }
  if (["analytics", "data"].includes(viewName())) render();
}
const viewName = () => (location.hash.replace("#", "") || "today");
function kitSum(rows, f) { return rows.filter(f).reduce((a, r) => a + Number(r.n || 0), 0); }
function kitBlock() {
  const link = `<a href="https://thomaslrw.github.io/tool-kit/" target="_blank" rel="noopener">thomaslrw.github.io/tool-kit</a>`;
  if (KIT === null) return block("Toolkit · link in bio", "Loading clicks…", `<p class="muted small">${link}</p>`);
  if (KIT === false) return block("Toolkit · link in bio", "Not counting yet", `<div class="glass card"><p style="margin:0">Run <span class="mono">kit.sql</span> (in the tool-kit repo) once in Supabase's SQL editor and visits, copies and follow clicks from ${link} show up here.</p></div>`);
  const since = dkey(addDays(new Date(), -29)), R = KIT.filter((r) => r.day >= since);
  const views = kitSum(R, (r) => r.kind === "view"), opens = kitSum(R, (r) => r.kind === "open"), copies = kitSum(R, (r) => r.kind === "copy"), follows = kitSum(R, (r) => r.kind === "follow"), links = kitSum(R, (r) => r.kind === "link");
  const kpi = (l, v, sub) => `<div class="glass kpi"><p class="l" style="margin:0">${esc(l)}</p><div class="v" data-count="${v}">${fmt(v)}</div>${sub ? `<p class="muted small" style="margin:6px 0 0">${sub}</p>` : ""}</div>`;
  const pct = (a, b) => (b ? Math.round(a / b * 100) + "% of visits" : "");
  const srcs = ["instagram", "tiktok", "youtube", "direct", "other"].map((s) => ({ label: s[0].toUpperCase() + s.slice(1), v: kitSum(R, (r) => r.kind === "view" && r.src === s) })).filter((x) => x.v);
  const items = {}; R.filter((r) => r.kind === "copy" || r.kind === "open").forEach((r) => { const k = r.kind + ":" + r.item; items[k] = (items[k] || 0) + Number(r.n); });
  const top = Object.entries(items).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => ({ label: k.replace("open:", "Opened · ").replace("copy:", "Copied · "), v }));
  const daysArr = [...Array(30)].map((_, i) => dkey(addDays(new Date(), i - 29)));
  const line = daysArr.map((d) => ({ date: d, v: kitSum(R, (r) => r.day === d && r.kind === "view") }));
  const mx = Math.max(1, ...srcs.map((x) => x.v)), mi = Math.max(1, ...top.map((x) => x.v));
  return block("Toolkit · link in bio · last 30 days", "Who's using the free tools", `
    <div class="kpis">${kpi("Visits", views)}${kpi("Guides opened", opens, pct(opens, views))}${kpi("Copies", copies, pct(copies, views))}${kpi("Follow clicks", follows, pct(follows, views))}</div>
    <div class="grid g2" style="margin-top:14px">
      <div class="glass card"><span class="tag">Visits per day</span>${lineChart(line)}</div>
      <div class="glass card"><span class="tag">Where visitors came from</span>${srcs.length ? bars(srcs, { max: mx, unit: "" }) : `<p class="muted small">No visits yet.</p>`}</div>
    </div>
    <div class="glass card" style="margin-top:14px"><span class="tag">Most used</span>${top.length ? bars(top, { max: mi, unit: "" }) : `<p class="muted small">Nothing copied yet.</p>`}<p class="muted small" style="margin:10px 0 0">${links} outbound link clicks (Garmin page, share). Instagram also shows link taps in your profile insights.</p></div>`,
    "Counts from thomaslrw.github.io/tool-kit. Anonymous, no cookies.");
}

function renderAnalytics() {
  const a = data.analytics;
  const t = a.totals;
  const kpi = (l, v) => `<div class="glass kpi"><p class="l" style="margin:0">${esc(l)}</p><div class="v">${v}</div></div>`;
  return kitBlock() + block(a.window + " · updated " + day(a.updated), "Across every channel", `
      <div class="kpis">${kpi("Posts", fmt(t.posts))}${kpi("Views", fmt(t.views))}${kpi("Reactions", fmt(t.reactions))}${kpi("Engagement", (t.engagementRate || 0).toFixed(1) + "%")}</div>
      ${a.note ? `<p class="muted small" style="margin-top:14px">${esc(a.note)}</p>` : ""}`) +
    block("Channels", "Connected through Buffer", `<div class="grid" style="gap:10px">${a.channels.map((c) => `
      <div class="glass channel"><span class="ic">${esc(SERVICE[c.service] || "·")}</span>
        <div><b>${esc(c.name)}</b><p class="mono" style="margin:2px 0 0;color:var(--muted)">${esc(c.service)}</p></div>
        <div class="nums"><div><b>${fmt(c.posts)}</b><span>Posts</span></div><div><b>${fmt(c.views)}</b><span>Views</span></div><div><b>${fmt(c.reactions)}</b><span>Reactions</span></div><div><b>${fmt(c.comments)}</b><span>Comments</span></div></div>
      </div>`).join("")}</div>`);
}

// ---------- Foundations ----------
function renderBrand() {
  const b = data.brand;
  return [
    block("The contrarian view", b.contrarian.headline, `<p class="big">${esc(b.contrarian.body)}</p>
      <div class="grid g2" style="margin-top:20px">${b.contrarian.lines.map((l) => card("", "", `<p class="big" style="margin:0">${esc(l)}</p>`)).join("")}</div>`),
    block("What I believe", "Five beliefs behind every video", `<div class="grid g3">${b.beliefs.map((x) => card("", x.title, `<p class="muted">${esc(x.text)}</p>`)).join("")}</div>`),
    block("Positioning", "Against and for", `<div class="grid g2">${card("Against", "", list(b.against, "x"))}${card("For", "", list(b.for))}</div>`),
    block("Tone of voice", "How I sound", `<div class="grid g3">${b.voice.traits.map((t) => card("", t.name, `<p class="muted">${esc(t.text)}</p>`)).join("")}</div>
      <div class="grid g2" style="margin-top:14px">${card("Say", "", chips(b.voice.use))}${card("Never say", "", chips(b.voice.avoid, "no"))}</div>`),
  ].join("");
}
function renderIcp() {
  const c = data.icp;
  return [
    block("Who I'm talking to", c.name, `<p class="big">${esc(c.oneLiner)}</p>
      <div class="grid g3" style="margin-top:20px">${c.profile.map((p) => card(p.label, "", `<p>${esc(p.value)}</p>`)).join("")}</div>`),
    block("Four ICP types", "Every video speaks to at least one", `<div class="grid g2">${c.segments.map((s) => card("", s.name, `<p class="muted">${esc(s.goal)}</p><p class="small"><span class="hl">Example:</span> ${esc(s.example)}</p>`)).join("")}</div>`),
    block("Inside their head", "Pains and desires", `<div class="grid g2">${card("Pains", "", list(c.pains, "x"))}${card("Desires", "", list(c.desires))}</div>`),
    block("Objections", "What they think, and how I answer", `<div class="grid g2">${c.objections.map((o) => card("", `"${o.q}"`, `<p class="muted">${esc(o.a)}</p>`)).join("")}</div>`),
    block("Their world", "", `<div class="grid g3">${card("Where they are", "", list(c.whereTheyAre))}${card("What they pay for", "", list(c.alreadyPaysFor))}${card("Their words", "", list(c.theirWords))}</div>`),
    block("Not the ICP", "Who it's not for", `<div class="grid g2">${card("", "", list(c.notSam, "x"))}${card("The ICP test", "", `<p class="big" style="margin:0">${esc(c.test)}</p>`)}</div>`),
  ].join("");
}
const PILLAR_COLOURS = ["#f26a1b", "#c4520c", "#a8754a", "#736d66", "#3b3631"];
function renderPillars() {
  const c = data.content;
  const bar = `<div class="bar">${c.pillars.map((p, i) => `<span title="${esc(p.name)} ${p.share}%" style="width:${p.share}%;background:${PILLAR_COLOURS[i % 5]}"></span>`).join("")}</div>`;
  return [
    block("Content pillars", "The mix", `${bar}<div class="grid g3">${c.pillars.map((p, i) => card("", "", `<p class="pct" style="color:${PILLAR_COLOURS[i % 5]}">${p.share}%</p><h3>${esc(p.name)}</h3><p class="muted">${esc(p.purpose)}</p>${list(p.examples)}`)).join("")}</div>`, c.weeklyMix),
    block("Formats", "Short, long and LinkedIn", `<div class="grid g3">${c.formats.map((f) => card(f.where, f.name, `<p class="hl small">${esc(f.length)}</p><p class="muted">${esc(f.shape)}</p>`)).join("")}</div>`, c.repurpose),
    block("Anatomy", "Every breakdown follows this", `<div class="grid g4">${c.anatomy.map((a, i) => card("0" + (i + 1), a.step, `<p class="muted">${esc(a.text)}</p>`)).join("")}</div>`),
    block("Where it's going", "From the desk to real life", `<div class="grid g3">${c.evolution.map((e) => card(e.stage, e.name, `<p class="muted">${esc(e.text)}</p>`)).join("")}</div>`),
  ].join("");
}
function loadChecks() { try { return JSON.parse(localStorage.getItem(CHECK_KEY)) || { piece: "", ticks: {} }; } catch { return { piece: "", ticks: {} }; } }
function saveChecks(s) { try { localStorage.setItem(CHECK_KEY, JSON.stringify(s)); } catch { /* storage unavailable */ } }
function renderChecklist() {
  const s = loadChecks();
  const groups = data.checklist.groups;
  const total = groups.reduce((n, g) => n + g.items.length, 0);
  const ticked = Object.values(s.ticks).filter(Boolean).length;
  return block("", "", `
    <div class="check-top"><input class="input" id="piece" placeholder="Which piece of content is this for?" value="${esc(s.piece)}">
      <span class="progress"><span class="hl" id="ticked">${ticked}</span> / ${total}</span><button class="btn" id="reset">New piece</button></div>
    <div class="grid g2">${groups.map((g, gi) => card("", g.name, `<div class="checks">${g.items.map((it, ii) => `<label><input type="checkbox" data-id="${gi}-${ii}" ${s.ticks[`${gi}-${ii}`] ? "checked" : ""}><span>${esc(it)}</span></label>`).join("")}</div>`)).join("")}</div>`);
}
function bindChecklist() {
  $$(".checks input").forEach((el) => el.addEventListener("change", () => {
    const s = loadChecks(); s.ticks[el.dataset.id] = el.checked; saveChecks(s);
    $("#ticked").textContent = Object.values(s.ticks).filter(Boolean).length;
  }));
  $("#piece").addEventListener("input", (e) => { const s = loadChecks(); s.piece = e.target.value; saveChecks(s); });
  $("#reset").addEventListener("click", () => { saveChecks({ piece: "", ticks: {} }); render(); });
}

// ---------- dates ----------
const dkey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const todaySession = (d = new Date()) => data.life.split.find((s) => s.day === WEEKDAYS[d.getDay()]);
const allHabits = () => data.life.habits.flatMap((g) => g.items);
const dayRec = (k) => items["day-" + k] || { id: "day-" + k, kind: "day", date: k, habits: {} };
const habitDone = (k, id) => dayRec(k).habits?.[id] === true;
const habitNo = (k, id) => dayRec(k).habits?.[id] === false;
function streak(id) {
  let d = new Date(), n = 0;
  if (!habitDone(dkey(d), id)) d = addDays(d, -1);
  while (habitDone(dkey(d), id)) { n++; d = addDays(d, -1); }
  return n;
}
function dayScore(k) {
  const hs = allHabits();
  const done = hs.filter((h) => habitDone(k, h.id)).length;
  const todos = byKind("todo").filter((t) => t.doneDate === k || (t.date <= k && !t.done && k === dkey()));
  const tdone = todos.filter((t) => t.done).length;
  const total = hs.length + todos.length;
  return total ? Math.round(((done + tdone) / total) * 100) : 0;
}
// ISO-ish week key, weeks start Monday
function weekStart(d = new Date()) { const x = new Date(d); const wd = (x.getDay() + 6) % 7; x.setDate(x.getDate() - wd); x.setHours(0, 0, 0, 0); return x; }

// ---------- Today ----------
function renderToday() {
  const k = dkey();
  const s = todaySession();
  const sl = data.life.sleep;
  const todos = byKind("todo").filter((t) => (!t.done && t.date <= k) || t.doneDate === k).sort((a, b) => (a.done - b.done) || (a.created || "").localeCompare(b.created || ""));
  const score = dayScore(k);
  const best = Math.max(0, ...allHabits().map((h) => streak(h.id)));
  const today3 = todaysPosts();
  const postedN = today3.filter((p) => postDone(p.id)).length;

  const now = new Date(), wake = new Date(now), bed = new Date(now);
  wake.setHours(Math.floor(SL().wake), Math.round(SL().wake % 1 * 60), 0, 0); bed.setHours(Math.floor(SL().bed), Math.round(SL().bed % 1 * 60), 0, 0);
  const dayPct = Math.max(0, Math.min(100, (now - wake) / (bed - wake) * 100));
  const hoursLeft = Math.max(0, (bed - now) / 36e5);
  const lines = (data.life.lines && data.life.lines.length) ? data.life.lines : data.spark.positions;
  const fed = Object.values(items).filter((i) => i && i.kind === "pdone").length;
  const started = !notStarted() && today3.length;
  const gate = !started ? "" : postedN >= 3
    ? `<div class="glass card gate done"><span class="mono">Real work</span><p><b>Done. 3 out today.</b> Anything else is a bonus.</p></div>`
    : `<div class="glass card gate"><span class="mono">Real work first</span><p><b>${postedN}/3 posted.</b> No building, tweaking or planning until these are out.</p><a class="btn primary sm" href="#content">Open today's posts</a></div>`;
  const line = lines[Math.floor(Date.now() / 864e5) % lines.length];
  return block("", "", `<div class="glass card dayband">
      ${ring(dayPct, "of the day", hoursLeft > 0 ? hoursLeft.toFixed(1) + "h to " + SL().B : "Bed by " + SL().B)}
      ${ring(score, "done", `${allHabits().filter((h) => habitDone(k, h.id)).length}/${allHabits().length} habits`)}
      <blockquote class="dayline"><span class="mono">Today's line</span><p>${esc(line)}</p></blockquote>
    </div>
    ${(() => { const n = nightOn(k); return n ? `<p class="lastnight mono">Last night · ${n.hours}h${n.score ? " · score " + n.score : ""}${n.start ? " · asleep " + hhmm(clockH(n.start)) : ""}${n.end ? " · up " + hhmm(clockH(n.end)) : ""}</p>` : ""; })()}
    ${gate}
    <a class="doubt" href="#vision"><span class="mono">Doubting it?</span> It's a data gathering machine. <b>${fed}</b> input${fed === 1 ? "" : "s"} fed in so far. Read your why →</a>`) + block("", "", `<div class="kpis">
      <div class="glass kpi"><p class="l" style="margin:0">Day score</p><div class="v">${score}<span class="unit">%</span></div><div class="meter"><i style="width:${score}%"></i></div></div>
      <div class="glass kpi"><p class="l" style="margin:0">Training</p><div class="v sm">${esc(s?.session || "Rest")}</div><p class="muted small" style="margin:6px 0 0">${esc(s?.focus || "")}</p></div>
      <div class="glass kpi"><p class="l" style="margin:0">Sleep plan</p><div class="v sm">${esc(sl.wake)} <span class="muted">→</span> ${esc(sl.bed)}</div><p class="muted small" style="margin:6px 0 0">Phone down ${esc(sl.phoneDown)}</p></div>
      <div class="glass kpi"><p class="l" style="margin:0">Best streak</p><div class="v">${best}<span class="unit">days</span></div></div>
    </div>`) +
    `<div class="today-grid">
      <div>${block("To do", "Today's list", `
        <div class="glass card capture"><div class="row" style="margin-top:0"><input class="input" id="todo-text" placeholder="Add a task and press Enter"><button class="btn primary" id="todo-add">Add</button></div></div>
        <div class="todos">${todos.length ? todos.map((t) => `<label class="glass todo ${t.done ? "done" : ""}">
            <input type="checkbox" data-todo="${esc(t.id)}" ${t.done ? "checked" : ""}>
            <span>${esc(t.text)}${t.date < k && !t.done ? `<em class="carried">from ${esc(day(t.date))}</em>` : ""}</span>
            <button class="x" data-del="${esc(t.id)}" aria-label="Delete">✕</button></label>`).join("") : `<p class="muted small">Nothing on the list. Add the first thing you'll do.</p>`}</div>
        <p class="muted small" style="margin-top:10px">Unticked tasks carry over to tomorrow.</p>`)}
        ${block("Content", "Today's 3 posts", `<div class="glass card"><div class="threeposts">${today3.map((p) => `<label class="tpost ${postDone(p.id) ? "done" : ""}"><input type="checkbox" data-tpost="${esc(p.id)}" ${postDone(p.id) ? "checked" : ""}><span>${esc(p.title)}<small>${esc(p.pillar)}</small></span></label>`).join("") || `<p class="muted">${notStarted() ? "First three start " + esc(day(data.posts.start + "T12:00:00")) + "." : "Every planned post is out."}</p>`}</div>
          <p class="small" style="margin:14px 0 0">${postedN === 3 ? `<span class="hl">All 3 out today.</span>` : `<a href="#content">Open the structures →</a>`}</p></div>`)}
      </div>
      <div>${block("Habits", "The daily checklist", data.life.habits.map((g) => `<div class="glass card habit-group"><span class="tag">${esc(g.group)}</span>
          <div class="checks">${g.items.map((h) => `<div class="hrow${habitNo(k, h.id) ? " no" : ""}"><label title="${esc(h.why)}"><input type="checkbox" data-habit="${esc(h.id)}" ${habitDone(k, h.id) ? "checked" : ""}><span>${esc(h.id === "train" && s ? "Train: " + s.session : h.name)}${streak(h.id) > 1 ? ` <b class="streak">${streak(h.id)}🔥</b>` : ""}</span></label><button class="nobtn${habitNo(k, h.id) ? " on" : ""}" data-hno="${esc(h.id)}" title="Didn't happen today">No</button></div>`).join("")}</div></div>`).join(""))}</div>
    </div>` +
    journalBlock(k) +
    (new Date().getDay() === 0 ? block("Sunday", "Time for the weekly review", `<a class="btn primary" href="#review">Open the review</a>`) : "");
}
function bindToday() {
  const k = dkey();
  const add = async () => {
    const text = $("#todo-text").value.trim();
    if (!text) return;
    await putItem({ id: "todo-" + uid(), kind: "todo", text, date: k, done: false, created: new Date().toISOString() });
    render(); $("#todo-text")?.focus();
  };
  $("#todo-add").addEventListener("click", add);
  $("#todo-text").addEventListener("keydown", (e) => { if (e.key === "Enter") add(); });
  $$("[data-todo]").forEach((c) => c.addEventListener("change", async () => {
    const it = items[c.dataset.todo]; if (!it) return;
    it.done = c.checked; it.doneDate = c.checked ? k : null; await putItem(it); render();
  }));
  $$("[data-tpost]").forEach((c) => c.addEventListener("change", () => togglePost(c.dataset.tpost)));
  bindJournal(k);
  const setHabit = async (id, v) => {
    const rec = dayRec(k); const hb = { ...(rec.habits || {}) };
    if (v === undefined) delete hb[id]; else hb[id] = v;
    rec.habits = hb;
    if (v === true) rec.times = { ...(rec.times || {}), [id]: new Date().toISOString() };
    else if (rec.times?.[id]) { const t = { ...rec.times }; delete t[id]; rec.times = t; }
    await putItem(rec); render();
  };
  $$("[data-habit]").forEach((c) => c.addEventListener("change", () => setHabit(c.dataset.habit, c.checked ? true : undefined)));
  $$("[data-hno]").forEach((b) => b.addEventListener("click", () => setHabit(b.dataset.hno, habitNo(k, b.dataset.hno) ? undefined : false)));
}


// ---------- Journal: text or a photo of the page, plus how the day felt ----------
const journalOn = (k) => items["journal-" + k];
function journalBlock(k) {
  const j = journalOn(k) || {};
  const feel = ["Rough", "Meh", "OK", "Good", "Great"];
  return block("End of day", "Journal", `<div class="glass card journal">
    <p class="small muted" style="margin:0 0 10px">How did today feel?</p>
    <div class="feel">${feel.map((f, i) => `<button class="btn sm ${j.feel === i + 1 ? "sel" : ""}" data-feel="${i + 1}">${i + 1} · ${f}</button>`).join("")}</div>
    <textarea class="input jtext" id="j-text" placeholder="What did you do, what got in the way, what did you notice? Or upload a photo of your journal page below.">${esc(j.text || "")}</textarea>
    <div class="row">
      <label class="btn sm" style="cursor:pointer">${j.photo ? "Replace photo" : "Upload journal photo"}<input type="file" id="j-photo" accept="image/*" hidden></label>
      <button class="btn primary sm" id="j-save">Save</button>
      <span class="small muted" id="j-msg">${j.updated ? "Saved " + new Date(j.updated).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : ""}</span>
    </div>
    ${j.photo ? `<div class="jphoto"><img src="${j.photo}" alt="Journal page for ${esc(k)}"><button class="btn sm ghost" id="j-rmphoto">Remove photo</button></div>` : ""}
  </div>`, "Saving ticks the Journal habit. How the day felt becomes a data point next to your output and sleep.");
}
function shrinkImage(file, max = 1200) {
  return new Promise((res, rej) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => { const sc = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement("canvas"); c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res(c.toDataURL("image/jpeg", 0.62)); };
    img.onerror = rej; img.src = url;
  });
}
async function saveJournal(k, patch) {
  const j = { id: "journal-" + k, kind: "journal", date: k, created: journalOn(k)?.created || new Date().toISOString(), ...(journalOn(k) || {}), ...patch };
  await putItem(j);
  if (j.text || j.photo) { const rec = dayRec(k); if (!rec.habits?.journal) { rec.habits = { ...(rec.habits || {}), journal: true }; rec.times = { ...(rec.times || {}), journal: new Date().toISOString() }; await putItem(rec); } }
}
function bindJournal(k) {
  $$("[data-feel]").forEach((b) => b.addEventListener("click", async () => { await saveJournal(k, { feel: Number(b.dataset.feel), text: $("#j-text").value }); render(); }));
  $("#j-save")?.addEventListener("click", async () => { await saveJournal(k, { text: $("#j-text").value }); render(); });
  $("#j-photo")?.addEventListener("change", async (e) => { const f = e.target.files[0]; if (!f) return; $("#j-msg").textContent = "Saving photo…"; try { await saveJournal(k, { photo: await shrinkImage(f), text: $("#j-text").value }); render(); } catch { $("#j-msg").textContent = "Couldn't read that image"; } });
  $("#j-rmphoto")?.addEventListener("click", async () => { await saveJournal(k, { photo: "" }); render(); });
}

// ---------- Habits ----------
function renderHabits() {
  const span = innerWidth < 700 ? 7 : 21;
  const days = Array.from({ length: span }, (_, i) => addDays(new Date(), i - span + 1));
  const rate = (id) => Math.round((days.filter((d) => habitDone(dkey(d), id)).length / days.length) * 100);
  return block(`Last ${span} days`, "Every habit, every day", `<div class="glass card hgrid-wrap"><table class="hgrid">
      <thead><tr><th></th>${days.map((d) => `<th class="${dkey(d) === dkey() ? "now" : ""}">${"SMTWTFS"[d.getDay()]}<br><small>${d.getDate()}</small></th>`).join("")}<th>Streak</th><th>${span}d</th></tr></thead>
      <tbody>${data.life.habits.map((g) => `<tr class="grp"><td colspan="${days.length + 3}">${esc(g.group)}</td></tr>${g.items.map((h) => `<tr><td class="hn">${esc(h.name)}</td>${days.map((d) => `<td><i class="${habitDone(dkey(d), h.id) ? "on" : habitNo(dkey(d), h.id) ? "no" : ""}"></i></td>`).join("")}<td class="sn">${streak(h.id)}</td><td class="sn">${rate(h.id)}%</td></tr>`).join("")}`).join("")}</tbody></table></div>
      <p class="muted small" style="margin-top:12px">Tick or mark No on the Today page. Orange is done, dark is a No, blank is not logged.</p>`) +
    block("Why each one", "The reasoning", `<div class="grid g2">${data.life.habits.map((g) => card(g.group, "", `<ul class="list">${g.items.map((h) => `<li><b>${esc(h.name)}.</b> <span class="muted">${esc(h.why)}</span></li>`).join("")}</ul>`)).join("")}</div>`);
}

// ---------- Training ----------
function renderTraining() {
  const today = WEEKDAYS[new Date().getDay()];
  const ws = weekStart();
  return block("Weekly split", "Push, pull, legs, arms and shoulders", `<div class="week">${data.life.split.map((s, i) => {
    const d = addDays(ws, i);
    const done = habitDone(dkey(d), "train");
    return `<div class="glass card dayc ${s.day === today ? "now" : ""} ${done ? "did" : ""}"><span class="tag">${esc(s.day)}${s.day === today ? " · today" : ""}</span><h3>${esc(s.session)}</h3><p class="muted small">${esc(s.focus)}</p>${done ? `<p class="small hl" style="margin-top:auto">Done ✓</p>` : ""}</div>`;
  }).join("")}</div>`, "Tick \"Train\" on the Today page and it shows here.");
}

// ---------- Goals ----------
function renderGoals() {
  const g = data.life.goals;
  const now = new Date(), q = Math.floor(now.getMonth() / 3);
  const count = (id) => Number(items["followers-" + id]?.count || 0);
  return block(g.year, g.headline, `<p class="big muted">${esc(g.why)}</p>`) +
    block("Audience", "10,000 on each platform", `<div class="grid g3">${g.platforms.map((p) => {
      const c = count(p.id), pct = Math.min(100, (c / p.target) * 100);
      return `<div class="glass card"><span class="tag">${esc(p.name)}</span>
        <div class="v-big">${fmt(c)}<small> / ${fmt(p.target)}</small></div>
        <div class="meter"><i style="width:${pct}%"></i>${p.milestones.map((m, i) => `<b style="left:${(m / p.target) * 100}%" title="Q${i + 1}: ${fmt(m)}"></b>`).join("")}</div>
        <p class="mono" style="color:var(--muted);margin:10px 0 12px">Milestones: ${p.milestones.map((m, i) => `Q${i + 1} ${fmt(m)}`).join(" · ")}</p>
        ${p.note ? `<p class="muted small">${esc(p.note)}</p>` : ""}
        <div class="row"><input class="input" type="number" min="0" placeholder="Current followers" data-fol="${esc(p.id)}" style="flex:1 1 120px"><button class="btn sm" data-fol-save="${esc(p.id)}">Update</button></div></div>`;
    }).join("")}</div>`) +
    block("By quarter", "The year, broken down", `<div class="grid g4">${g.quarters.map((x, i) => card(x.q + " · " + x.months + (i === q && now.getFullYear() === 2027 ? " · now" : ""), x.theme, list(x.goals), i === q && now.getFullYear() === 2027 ? "nowq" : "")).join("")}</div>
      <p class="muted small" style="margin-top:12px">Output target: ${fmt(g.output.postsTarget)} posts. ${esc(g.output.note)}</p>`);
}
function bindGoals() {
  $$("[data-fol-save]").forEach((b) => b.addEventListener("click", async () => {
    const id = b.dataset.folSave, v = Number($(`[data-fol="${id}"]`).value);
    if (!(v >= 0)) return;
    await putItem({ id: "followers-" + id, kind: "followers", count: v, created: new Date().toISOString() });
    await putItem({ id: "flog-" + id + "-" + dkey(), kind: "flog", platform: id, count: v, date: dkey(), created: new Date().toISOString() });
    render();
  }));
}

// ---------- Weekly review ----------
function renderReview() {
  const ws = weekStart();
  const wk = "review-" + dkey(ws);
  const rec = items[wk] || {};
  const days = Array.from({ length: 7 }, (_, i) => dkey(addDays(ws, i))).filter((k) => k <= dkey());
  const hs = allHabits();
  const ticks = days.reduce((n, k) => n + hs.filter((h) => habitDone(k, h.id)).length, 0);
  const pct = days.length ? Math.round((ticks / (days.length * hs.length)) * 100) : 0;
  const todosDone = byKind("todo").filter((t) => t.done && days.includes(t.doneDate)).length;
  const postDays = days.filter((k) => habitDone(k, "post-3")).length;
  const trainDays = days.filter((k) => habitDone(k, "train")).length;
  const past = byKind("review").filter((r) => r.id !== wk).slice(0, 6);
  return block("Week of " + day(ws), "The numbers", `<div class="kpis">
      <div class="glass kpi"><p class="l" style="margin:0">Habits hit</p><div class="v">${pct}<span class="unit">%</span></div></div>
      <div class="glass kpi"><p class="l" style="margin:0">To-dos done</p><div class="v">${todosDone}</div></div>
      <div class="glass kpi"><p class="l" style="margin:0">Days with 3 posts</p><div class="v">${postDays}<span class="unit">/ ${days.length}</span></div></div>
      <div class="glass kpi"><p class="l" style="margin:0">Sessions trained</p><div class="v">${trainDays}<span class="unit">/ ${days.length}</span></div></div></div>`) +
    block("Reflect", "Five minutes, honestly", `<div class="glass card">${data.life.review.map((q, i) => `<p class="tag" style="margin:${i ? "18px" : "0"} 0 8px">${esc(q)}</p><textarea class="input" data-rq="${i}">${esc(rec.answers?.[i] || "")}</textarea>`).join("")}
      <div class="row"><button class="btn primary" id="review-save">Save review</button><span class="small muted" id="review-msg">${rec.updated ? "Saved " + esc(day(rec.updated)) : ""}</span></div></div>`) +
    (past.length ? block("Past weeks", "", `<div class="grid g2">${past.map((r) => card("Week of " + day(r.week), "", `<p class="small"><span class="hl">Focus:</span> ${esc(r.answers?.[2] || "")}</p><p class="muted small">${esc(r.answers?.[0] || "")}</p>`)).join("")}</div>`) : "");
}
function bindReview() {
  $("#review-save").addEventListener("click", async () => {
    const ws = weekStart();
    await putItem({ id: "review-" + dkey(ws), kind: "review", week: dkey(ws), answers: [...$$("[data-rq]")].map((t) => t.value.trim()), created: new Date().toISOString() });
    $("#review-msg").textContent = "Saved";
  });
}

// ---------- Vision ----------
function engine() {
  const fed = Object.values(items).filter((i) => i && i.kind === "pdone").length;
  const start = new Date("2026-12-18T00:00:00");
  const dayN = Math.max(0, Math.floor((Date.now() - start) / 864e5) + 1);
  const t = Math.min(1, dayN / 365);
  // compounding curve: flat for a long time, then it turns
  const W = 860, H = 90, x0 = 20;
  const f = (u) => (Math.exp(6 * u) - 1) / (Math.exp(6) - 1);
  let d = "";
  for (let i = 0; i <= 60; i++) { const u = i / 60; d += (i ? "L" : "M") + (x0 + u * (W - x0 * 2)).toFixed(1) + " " + (H - 8 - f(u) * (H - 20)).toFixed(1); }
  const mx = x0 + t * (W - x0 * 2), my = H - 8 - f(t) * (H - 20);
  const fill = Math.min(0.92, 0.08 + Math.log10(1 + fed) / 3.2); // chamber charge
  const cubes = Array.from({ length: 7 }, (_, i) => `<rect class="eng-in" x="-14" y="-7" width="14" height="14" rx="3" style="animation-delay:${(i * 0.857).toFixed(2)}s"/>`).join("");
  const rings = [0, 1, 2].map((i) => `<circle class="eng-ring" cx="450" cy="120" r="${46 + i * 14}" style="animation-duration:${18 + i * 9}s;animation-direction:${i % 2 ? "reverse" : "normal"}"/>`).join("");
  return `<div class="glass card engine">
    <svg viewBox="0 0 900 250" class="eng-svg" aria-hidden="true">
      <defs>
        <linearGradient id="eng-feed" x1="0" x2="1"><stop offset="0" stop-color="#f26a1b" stop-opacity="0"/><stop offset="1" stop-color="#f26a1b" stop-opacity=".55"/></linearGradient>
        <radialGradient id="eng-core"><stop offset="0" stop-color="#f26a1b" stop-opacity=".9"/><stop offset="1" stop-color="#f26a1b" stop-opacity="0"/></radialGradient>
        <radialGradient id="eng-out"><stop offset="0" stop-color="#f26a1b" stop-opacity=".35"/><stop offset=".6" stop-color="#f26a1b" stop-opacity=".08"/><stop offset="1" stop-color="#f26a1b" stop-opacity="0"/></radialGradient>
        <clipPath id="eng-clip"><rect x="390" y="60" width="120" height="120" rx="22"/></clipPath>
      </defs>
      <text x="40" y="54" class="eng-lab">INPUT · 3 / DAY</text>
      <line x1="40" y1="120" x2="388" y2="120" class="eng-rail"/>
      <line x1="40" y1="120" x2="388" y2="120" class="eng-feedline"/>
      <g class="eng-belt">${cubes}</g>
      <rect x="390" y="60" width="120" height="120" rx="22" class="eng-box"/>
      <g clip-path="url(#eng-clip)">
        <rect x="390" y="${(180 - 120 * fill).toFixed(1)}" width="120" height="${(120 * fill).toFixed(1)}" class="eng-charge"/>
        <circle cx="450" cy="120" r="34" fill="url(#eng-core)" class="eng-pulse"/>
      </g>
      ${rings}
      <text x="450" y="206" class="eng-lab mid">TIME · COMPOUNDING</text>
      <line x1="512" y1="120" x2="700" y2="120" class="eng-rail dash"/>
      <circle cx="780" cy="120" r="${(70 + 40 * t).toFixed(0)}" fill="url(#eng-out)" class="eng-bloom"/>
      <circle cx="780" cy="120" r="54" class="eng-outring"/>
      <text x="780" y="116" class="eng-lab mid big">OUTPUT</text>
      <text x="780" y="134" class="eng-lab mid">loading…</text>
      <text x="860" y="54" class="eng-lab end">ARRIVES LATE · ARRIVES BIG</text>
    </svg>
    <svg viewBox="0 0 ${W} ${H}" class="eng-curve" aria-hidden="true">
      <path d="${d}" class="eng-path"/>
      <line x1="${mx.toFixed(1)}" y1="6" x2="${mx.toFixed(1)}" y2="${H - 4}" class="eng-now"/>
      <circle cx="${mx.toFixed(1)}" cy="${my.toFixed(1)}" r="5" class="eng-dot"/>
      <text x="${Math.min(mx + 10, W - 120).toFixed(1)}" y="18" class="eng-lab">YOU ARE HERE · DAY ${dayN}</text>
      <text x="${W - x0}" y="${H - 14}" class="eng-lab end">DAY 365</text>
    </svg>
    <div class="eng-stats mono">
      <div><span class="eng-k">Inputs fed in</span><b data-count="${fed}">${fed}</b></div>
      <div><span class="eng-k">Day</span><b data-count="${dayN}">${dayN}</b></div>
      <div><span class="eng-k">Chamber</span><b>${Math.round(fill * 100)}%</b></div>
    </div>
    <p class="eng-quote">What if it does work out?<br><span>Focus on the input. The output will come to fruition. Time just has to catch up.</span></p>
  </div>`;
}

function renderVision() {
  const v = items["vision-draft"] || {};
  const sections = data.life.vision || [];
  return block("The engine", "Input in. Time does the rest.", engine()) + (sections.length ? sections.map((x) => block(x.kicker, x.title, `<div class="glass card"><p class="big" style="margin:0">${esc(x.text)}</p></div>`)).join("") :
    block("Coming soon", "Your vision, in your words", `<div class="glass empty-state"><p class="muted" style="margin:0">Write it below first: why you're doing this, who you're becoming, what life looks like when it works, and what to remember when doubt hits. Then Claude shapes it into this page.</p></div>`)) +
    block("Your draft", sections.length ? "Add to it any time" : "Write it raw", `<div class="glass card"><textarea class="input vision-text" id="vision-text" placeholder="Why am I doing this? What does it look like when it works? What do I need to hear when I want to quit?">${esc(v.text || "")}</textarea>
      <div class="row"><button class="btn primary" id="vision-save">Save</button><span class="small muted" id="vision-msg">${v.updated ? "Saved " + esc(day(v.updated)) : ""}</span></div></div>`);
}
function bindVision() {
  $("#vision-save").addEventListener("click", async () => {
    await putItem({ id: "vision-draft", kind: "vision", text: $("#vision-text").value, created: new Date().toISOString() });
    $("#vision-msg").textContent = "Saved";
  });
}

// ---------- Data: everything you tick or type becomes history, then insight ----------
const TRACK_START = "2026-12-18";
const keyToDate = (k) => new Date(k + "T12:00:00");
function daysBetween(fromKey, toKey) {
  const out = []; let d = keyToDate(fromKey); const end = keyToDate(toKey);
  while (d <= end) { out.push(dkey(d)); d = addDays(d, 1); }
  return out;
}
const trackedDays = () => dkey() < TRACK_START ? [] : daysBetween(TRACK_START, dkey());
const postsDoneOn = (k) => byKind("pdone").filter((x) => x.date === k);
const habitPct = (k) => { const hs = allHabits(); return Math.round(hs.filter((h) => habitDone(k, h.id)).length / hs.length * 100); };
// a day's score from the record: habits plus posts out (target 3)
function scoreOn(k) {
  const hs = allHabits();
  const h = hs.filter((x) => habitDone(k, x.id)).length;
  const p = Math.min(3, postsDoneOn(k).length);
  return Math.round((h + p) / (hs.length + 3) * 100);
}
const avg = (a) => a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0;
const pct = (n) => Math.round(n) + "%";

function followerSeries(pid) {
  const logs = byKind("flog").filter((x) => x.platform === pid).sort((a, b) => a.date.localeCompare(b.date));
  const byDay = {};
  ((data.performance && data.performance.followerHistory) || []).filter((x) => x.platform === pid).forEach((x) => { byDay[x.date] = x.followers; });
  logs.forEach((x) => { byDay[x.date] = x.count; });
  return Object.entries(byDay).sort(([a], [b]) => a.localeCompare(b)).map(([date, v]) => ({ date, v }));
}
function projectTo(series, target) {
  if (series.length < 2) return null;
  const a = series[0], b = series[series.length - 1];
  const days = (keyToDate(b.date) - keyToDate(a.date)) / 864e5;
  const perDay = days > 0 ? (b.v - a.v) / days : 0;
  if (perDay <= 0) return { perDay, date: null };
  return { perDay, date: addDays(keyToDate(b.date), Math.ceil((target - b.v) / perDay)) };
}

// the insight engine: rule-based reads on your own data

// ---------- automatic signals: no typing needed ----------
const hm = (t) => { const [a, b] = String(t || "0:0").split(":").map(Number); return a + (b || 0) / 60; };
const SL = () => { const x = data.life.sleep || {}; return { wake: hm(x.wake || "06:00"), bed: hm(x.bed || "22:00"), phone: hm(x.phoneDown || "20:00"), W: x.wake || "06:00", B: x.bed || "22:00", P: x.phoneDown || "20:00" }; };
const hrs = (iso) => { const d = new Date(iso); return d.getHours() + d.getMinutes() / 60; };
const hhmm = (h) => h == null || isNaN(h) ? "–" : `${String(Math.floor(h)).padStart(2, "0")}:${String(Math.round((h % 1) * 60) % 60).padStart(2, "0")}`;
function activityOn(k) {
  const ts = [];
  Object.values(items).forEach((it) => {
    if (!it) return;
    [it.created, it.updated].forEach((t) => { if (t && dkey(new Date(t)) === k) ts.push(hrs(t)); });
    if (it.kind === "day" && it.times) Object.values(it.times).forEach((t) => { if (t && dkey(new Date(t)) === k) ts.push(hrs(t)); });
  });
  if (!ts.length) return null;
  return { first: Math.min(...ts), last: Math.max(...ts) };
}
const tickTime = (k, id) => { const t = dayRec(k).times?.[id]; return t ? hrs(t) : null; };
const postHours = () => byKind("pdone").filter((x) => x.created).map((x) => hrs(x.created));
const perf = () => (data.performance && data.performance.posts) || [];
const nights = () => (data.sleep && data.sleep.nights) || [];
const healthDays = () => (data.health && data.health.days) || [];
const nightOn = (k) => nights().find((n) => n.date === k);
const clockH = (t) => { if (!t) return null; const m = String(t).match(/T(\d\d):(\d\d)/); return m ? +m[1] + +m[2] / 60 : null; };
const bedH = (n) => { const h = clockH(n.start); return h == null ? null : (h < 12 ? h + 24 : h); };
const words = (t) => new Set(String(t || "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w.length > 3));
function matchPlan(caption) {
  const cw = words(caption); let best = null, bestN = 1;
  postList().forEach((p) => { const pw = words(p.title + " " + chosenHook(p)); let n = 0; pw.forEach((w) => { if (cw.has(w)) n++; }); if (n > bestN) { bestN = n; best = p; } });
  return best;
}
function perfBy(field) {
  const groups = {};
  perf().forEach((x) => { const p = matchPlan(x.caption); const key = field === "hour" ? (x.published ? hhmm(Math.floor(hrs(x.published))) : null) : p?.[field]; if (!key) return; (groups[key] = groups[key] || []).push(Number(x.views || 0)); });
  return Object.entries(groups).map(([label, vs]) => ({ label, v: avg(vs), n: vs.length })).sort((a, b) => b.v - a.v);
}
function timeChart(points, { target, lo = 2, hi = 12, h = 140 } = {}) {
  if (points.length < 2) return `<p class="muted small">Fills in by itself as you tick things. Two days in, you'll see a line.</p>`;
  const W = 600, n = points.length, X = (i) => n === 1 ? W / 2 : i / (n - 1) * (W - 20) + 10;
  const clamp = (v) => Math.max(lo, Math.min(hi, v)), Y = (v) => (clamp(v) - lo) / (hi - lo) * (h - 20) + 10;
  const path = points.map((p, i) => `${i ? "L" : "M"}${X(i).toFixed(1)},${Y(p.v).toFixed(1)}`).join(" ");
  const ty = target != null ? Y(target) : null;
  return `<svg class="line" viewBox="0 0 ${W} ${h}" preserveAspectRatio="none">${ty != null ? `<line x1="0" x2="${W}" y1="${ty}" y2="${ty}" stroke="rgba(21,18,15,.3)" stroke-dasharray="4 5" vector-effect="non-scaling-stroke"/>` : ""}<path d="${path}" fill="none" stroke="#f26a1b" stroke-width="2.5" vector-effect="non-scaling-stroke"/></svg>
    <div class="cols-x mono"><span>${hhmm(lo)} top</span><span>${target != null ? "dashed = plan " + hhmm(target) : ""}</span><span>${hhmm(hi)} bottom</span></div>`;
}
function weekReport() {
  const ins = insights();
  const pick = (k, n) => ins.filter((x) => x.kind === k).slice(0, n).map((x) => `${x.title}: ${x.text}`);
  const more = [...pick("win", 2), ...pick("double", 2)].slice(0, 3);
  const fix = pick("hole", 3);
  const byP = perfBy("pillar"), byH = perfBy("hour");
  let exp = "Film all three posts before 10:00 on two days this week and compare how the day feels and scores.";
  if (byP.length > 1) exp = `Make 2 extra ${byP[0].label} posts this week: they average ${fmt(Math.round(byP[0].v))} views vs ${fmt(Math.round(byP[byP.length - 1].v))} for ${byP[byP.length - 1].label}.`;
  else if (byH.length > 1) exp = `Post at ${byH[0].label} on three days this week: it's your best slot so far.`;
  return { more, fix, exp };
}
function csvExport() {
  const rows = [["date", "score", "habits_pct", "posts", "first_activity", "last_activity", "woke_tick", "bed_tick", "sleep_hours", "sleep_score", "feel", "journaled"]];
  const sl = Object.fromEntries(nights().map((n) => [n.date, n]));
  trackedDays().forEach((k) => { const a = activityOn(k); rows.push([k, scoreOn(k), habitPct(k), postsDoneOn(k).length, a ? hhmm(a.first) : "", a ? hhmm(a.last) : "", hhmm(tickTime(k, "wake")), hhmm(tickTime(k, "bed")), sl[k]?.hours ?? "", sl[k]?.score ?? "", journalOn(k)?.feel ?? "", journalOn(k)?.text || journalOn(k)?.photo ? 1 : 0]); });
  const blob = new Blob([rows.map((r) => r.join(",")).join("\n")], { type: "text/csv" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `2027-data-${dkey()}.csv`; a.click();
}

function insights() {
  const out = [];
  const days = trackedDays();
  const past = days.filter((k) => k < dkey());
  const need = (n, what) => out.push({ kind: "wait", title: what, text: `Needs ${n} more day${n === 1 ? "" : "s"} of data.` });

  // posting pace
  const plan = postList();
  const posted = byKind("pdone").length;
  if (days.length) {
    const expected = Math.min(plan.length, days.length * 3 - (dkey() >= TRACK_START ? 3 - Math.min(3, postsDoneOn(dkey()).length) : 0));
    const diff = posted - Math.max(0, expected);
    out.push(diff >= 0
      ? { kind: "win", title: "Posting pace", text: `On pace: ${posted} posts out from ${days.length} day${days.length > 1 ? "s" : ""} tracked.` }
      : { kind: "hole", title: "Posting pace", text: `${-diff} post${diff < -1 ? "s" : ""} behind plan. The queue has rolled forward, so the order is safe, but the year's total is slipping.` });
  }

  // pillar mix vs target
  const done = byKind("pdone").map((x) => plan.find((p) => p.id === x.post)).filter(Boolean);
  if (done.length >= 9) {
    const target = Object.fromEntries(data.content.pillars.map((p) => [p.name, p.share]));
    const gaps = Object.keys(target).map((n) => ({ n, got: done.filter((p) => p.pillar === n).length / done.length * 100, want: target[n] })).sort((a, b) => (a.got - a.want) - (b.got - b.want));
    const g = gaps[0];
    if (g.want - g.got > 8) out.push({ kind: "hole", title: "Pillar mix", text: `${g.n} is ${pct(g.got)} of what you've posted vs ${g.want}% planned. You're skipping it more than the others.` });
    else out.push({ kind: "win", title: "Pillar mix", text: "What you've posted matches the planned mix." });
  } else if (days.length) need(Math.ceil((9 - done.length) / 3), "Pillar mix");

  // habits: strongest and weakest over the last 14 days
  const last14 = past.slice(-14);
  if (last14.length >= 5) {
    const rates = allHabits().map((h) => ({ h, r: last14.filter((k) => habitDone(k, h.id)).length / last14.length * 100 })).sort((a, b) => b.r - a.r);
    out.push({ kind: "win", title: "Strongest habits", text: rates.slice(0, 3).map((x) => `${x.h.name} (${pct(x.r)})`).join(", ") + "." });
    const weak = rates.slice(-3).reverse();
    out.push({ kind: "hole", title: "Weakest habits", text: weak.map((x) => `${x.h.name} (${pct(x.r)})`).join(", ") + ". Fix one of these before adding anything new." });
  } else if (days.length) need(5 - last14.length, "Habit strengths and gaps");

  // weekday pattern
  const last28 = past.slice(-28);
  if (last28.length >= 14) {
    const by = [0, 1, 2, 3, 4, 5, 6].map((d) => ({ d, s: avg(last28.filter((k) => keyToDate(k).getDay() === d).map(scoreOn)) }));
    const best = by.reduce((a, b) => (b.s > a.s ? b : a)), worst = by.reduce((a, b) => (b.s < a.s ? b : a));
    out.push({ kind: "double", title: "Weekly rhythm", text: `${WEEKDAYS[best.d]}s are your best days (${pct(best.s)}); ${WEEKDAYS[worst.d]}s your worst (${pct(worst.s)}). Plan the hardest filming for ${WEEKDAYS[best.d]}s.` });
  } else if (days.length) need(14 - last28.length, "Weekly rhythm");

  // sleep → next day
  const pairs = past.slice(0, -1).map((k, i) => ({ bed: habitDone(k, "bed"), next: scoreOn(past[i + 1]) }));
  const withBed = pairs.filter((p) => p.bed).map((p) => p.next), noBed = pairs.filter((p) => !p.bed).map((p) => p.next);
  if (withBed.length >= 3 && noBed.length >= 3) {
    const d = avg(withBed) - avg(noBed);
    out.push({ kind: d > 0 ? "double" : "hole", title: "Sleep and the next day", text: `After nights in bed by ${SL().B}, your next-day score averages ${pct(avg(withBed))} vs ${pct(avg(noBed))} otherwise.${d > 5 ? " The early night is doing real work. Protect it." : ""}` });
  } else if (past.length) need(Math.max(1, 6 - pairs.length), "Sleep and the next day");

  // early start → posting
  const wakeDays = past.filter((k) => habitDone(k, "wake")), lateDays = past.filter((k) => !habitDone(k, "wake"));
  if (wakeDays.length >= 3 && lateDays.length >= 3) {
    out.push({ kind: "double", title: "The early start", text: `On ${SL().W} days you post ${avg(wakeDays.map((k) => postsDoneOn(k).length)).toFixed(1)} videos on average, vs ${avg(lateDays.map((k) => postsDoneOn(k).length)).toFixed(1)} on later starts.` });
  }

  // to-dos
  const todos = byKind("todo");
  if (todos.length >= 5) {
    const recent = todos.filter((t) => t.date >= dkey(addDays(new Date(), -7)));
    const rate = recent.length ? recent.filter((t) => t.done).length / recent.length * 100 : 0;
    const open = todos.filter((t) => !t.done).sort((a, b) => a.date.localeCompare(b.date));
    const oldest = open[0] ? Math.round((new Date() - keyToDate(open[0].date)) / 864e5) : 0;
    out.push({ kind: rate >= 70 ? "win" : "hole", title: "To-dos", text: `${pct(rate)} of this week's tasks done.${oldest >= 3 ? ` "${open[0].text}" has been carried for ${oldest} days: do it, delegate it or delete it.` : ""}` });
  }

  // training
  const wk = Array.from({ length: 7 }, (_, i) => dkey(addDays(weekStart(), i))).filter((k) => k <= dkey() && k >= TRACK_START);
  if (wk.length) {
    const t = wk.filter((k) => habitDone(k, "train")).length;
    out.push({ kind: t >= wk.length - 1 ? "win" : "hole", title: "Training this week", text: `${t} of ${wk.length} sessions done.` });
  }

  // followers
  data.life.goals.platforms.forEach((p) => {
    const s = followerSeries(p.id);
    const pr = projectTo(s, p.target);
    if (pr?.date) out.push({ kind: pr.date <= new Date("2027-12-31") ? "win" : "hole", title: `${p.name} growth`, text: `+${pr.perDay.toFixed(1)} a day. At this rate you reach ${fmt(p.target)} around ${pr.date.toLocaleDateString("en-GB", { month: "short", year: "numeric" })}.` });
    else if (s.length < 2) out.push({ kind: "wait", title: `${p.name} growth`, text: "Log your follower count on Goals at least twice to see a projection." });
  });

  // opportunities and ideas
  const opps = byKind("opp");
  const stale = opps.filter((o) => !["Won", "Passed"].includes(o.status) && (new Date() - new Date(o.updated || o.created)) / 864e5 > 7);
  if (stale.length) out.push({ kind: "hole", title: "Opportunities going cold", text: `${stale.length} haven't moved in over a week: ${stale.slice(0, 3).map((o) => o.name).join(", ")}.` });
  const ideas = byKind("idea");
  if (ideas.length >= 5) out.push({ kind: "double", title: "Ideas", text: `${ideas.length} saved, ${ideas.filter((i) => i.done).length} made. ${ideas.filter((i) => !i.done).length > 10 ? "Plenty in the bank: pick one Spark idea a week." : ""}` });

  // Buffer
  const a = data.analytics.totals;
  if (a.posts > 0) out.push({ kind: "double", title: "Views per post", text: `${fmt(Math.round(a.views / a.posts))} views per post over the last 30 days (Buffer).` });
  // automatic: start time vs 04:00, late nights vs 19:00 phone down
  const recent = past.slice(-14).map((k) => ({ k, a: activityOn(k), w: tickTime(k, "wake") })).filter((x) => x.a);
  if (recent.length >= 5) {
    const starts = recent.map((x) => x.w ?? x.a.first), mean = avg(starts);
    out.push(mean <= SL().wake + 0.75
      ? { kind: "win", title: "Start time", text: `You're actually starting around ${hhmm(mean)}. The ${SL().W} plan is real.` }
      : { kind: "hole", title: "Start time", text: `Your day really starts around ${hhmm(mean)}, not ${SL().W}. That's ${((mean - SL().wake) * 60).toFixed(0)} minutes of the quiet hours gone. Fix the night before, not the alarm.` });
    const late = recent.filter((x) => x.a.last >= SL().phone + 0.5).length;
    if (late >= 3) out.push({ kind: "hole", title: "Phone down", text: `You were on the dashboard after ${hhmm(SL().phone + 0.5)} on ${late} of the last ${recent.length} days. Phone down at ${SL().P} is slipping.` });
  } else if (days.length) need(5 - recent.length, "Start time and evenings");
  // automatic: when posts get done
  const ph = postHours();
  if (ph.length >= 6) {
    const early = ph.filter((h) => h < 12).length / ph.length;
    out.push(early >= 0.6
      ? { kind: "win", title: "Real work first", text: `${Math.round(early * 100)}% of your posts are done before midday. That's the plan working.` }
      : { kind: "hole", title: "Real work first", text: `Only ${Math.round(early * 100)}% of posts are done before midday. The real work is drifting to later in the day.` });
  }
  // performance from vidIQ
  const byP = perfBy("pillar"), byS = perfBy("slot"), byF = perfBy("format");
  if (byP.length > 1) out.push({ kind: "double", title: "Best pillar", text: `${byP[0].label} averages ${fmt(Math.round(byP[0].v))} views per post, your best. ${byP[byP.length - 1].label} is lowest at ${fmt(Math.round(byP[byP.length - 1].v))}.` });
  if (byS.length > 1) out.push({ kind: "double", title: "Best slot", text: `${byS[0].label} posts lead on views (${fmt(Math.round(byS[0].v))} average).` });
  if (byF.length > 1) out.push({ kind: "double", title: "Best format", text: `"${byF[0].label}" is your strongest format so far.` });
  if (!perf().length && posted >= 3) out.push({ kind: "wait", title: "Views per post", text: "Connect TikTok and Instagram in vidIQ and this starts reading real views every Monday." });
  // sleep and health from Garmin (uses all history, not just since the start)
  const allN = nights().filter((n) => n.hours > 0);
  const ns = allN.slice(-30);
  if (ns.length >= 5) {
    const h = avg(ns.map((n) => n.hours)), need = avg(ns.filter((n) => n.needHours).map((n) => n.needHours)) || 7.5;
    const bed = avg(ns.map(bedH).filter((x) => x != null)), wake = avg(ns.map((n) => clockH(n.end)).filter((x) => x != null));
    const short = ns.filter((n) => n.hours < need - 0.5).length;
    out.push(h >= need - 0.25 ? { kind: "win", title: "Sleep", text: `Averaging ${h.toFixed(1)}h over your last ${ns.length} nights, right on Garmin's ${need.toFixed(1)}h need.` }
      : { kind: "hole", title: "Sleep debt", text: `Averaging ${h.toFixed(1)}h vs a ${need.toFixed(1)}h need (${short} of ${ns.length} nights short). Waking at ${SL().W} means asleep by ${hhmm((SL().wake + 24 - need) % 24)}.` });
    if (bed) out.push({ kind: Math.abs(bed - SL().bed) <= 0.75 ? "win" : "hole", title: "Bedtime", text: `Your real bedtime averages ${hhmm(bed % 24)}${wake ? `, waking ${hhmm(wake)}` : ""}. The plan is ${SL().B} to ${SL().W}.` });
    const sd = Math.sqrt(avg(ns.map(bedH).filter((x) => x != null).map((x) => (x - bed) ** 2)));
    if (sd > 1) out.push({ kind: "hole", title: "Bedtime swings", text: `Your bedtime moves by about ${sd.toFixed(1)}h night to night. A fixed ${SL().B} does more for your score than extra hours at random times.` });
    const sc = ns.filter((n) => n.score);
    if (sc.length >= 5) {
      const early = sc.filter((n) => bedH(n) != null && bedH(n) <= SL().bed + 1), late = sc.filter((n) => bedH(n) != null && bedH(n) > SL().bed + 1);
      if (early.length >= 2 && late.length >= 2) out.push({ kind: "double", title: "Early nights", text: `Nights in bed by ${hhmm(SL().bed + 1)} score ${Math.round(avg(early.map((n) => n.score)))} on average, later nights ${Math.round(avg(late.map((n) => n.score)))}.` });
    }
    const tracked = ns.filter((n) => n.date >= TRACK_START);
    const good = tracked.filter((n) => n.hours >= 7).map((n) => postsDoneOn(n.date).length);
    const bad = tracked.filter((n) => n.hours < 7).map((n) => postsDoneOn(n.date).length);
    if (good.length >= 2 && bad.length >= 2 && avg(good) !== avg(bad)) out.push({ kind: avg(good) > avg(bad) ? "double" : "win", title: "Sleep and output", text: `After 7h+ nights you post ${avg(good).toFixed(1)} a day, after short nights ${avg(bad).toFixed(1)}.` });
    const lastN = allN[allN.length - 1];
    if (lastN && (Date.now() - keyToDate(lastN.date)) / 864e5 > 3) out.push({ kind: "hole", title: "Garmin gap", text: `Latest night from your Garmin is ${day(lastN.date + "T12:00:00")}. Wear it to bed and open Garmin Connect each morning so it syncs.` });
  } else if (days.length) need(5 - ns.length, "Sleep trends (from Garmin)");
  const hd = healthDays().slice(-30).filter((d) => d.steps != null);
  if (hd.length >= 5) {
    const st = avg(hd.map((d) => d.steps));
    out.push({ kind: st >= 7000 ? "win" : "hole", title: "Movement", text: `Averaging ${fmt(Math.round(st))} steps a day over ${hd.length} days.${st < 7000 ? " A 20-minute walk after filming is the easy fix." : ""}` });
    const bb = hd.filter((d) => d.bodyBatteryHigh != null);
    if (bb.length >= 5) { const m = avg(bb.map((d) => d.bodyBatteryHigh)); if (m < 60) out.push({ kind: "hole", title: "Body Battery", text: `Your Body Battery tops out around ${Math.round(m)} on average. You're not recharging fully overnight.` }); }
  }

  // journal: how the day felt vs output
  const js = past.map((k) => ({ k, f: journalOn(k)?.feel })).filter((x) => x.f);
  if (js.length >= 7) {
    const hi = js.filter((x) => x.f >= 4).map((x) => postsDoneOn(x.k).length), lo = js.filter((x) => x.f <= 2).map((x) => postsDoneOn(x.k).length);
    const feelAvg = avg(js.slice(-7).map((x) => x.f));
    out.push({ kind: feelAvg >= 3.5 ? "win" : "hole", title: "How days feel", text: `Last 7 journaled days average ${feelAvg.toFixed(1)}/5.` });
    if (hi.length >= 2 && lo.length >= 2) out.push({ kind: "double", title: "Feel and output", text: `Good days (4-5) average ${avg(hi).toFixed(1)} posts, rough days (1-2) ${avg(lo).toFixed(1)}. ${avg(hi) > avg(lo) ? "Output and mood move together: protect the routine that makes good days." : "You still ship on rough days. That's the me vs me battle being won."}` });
  } else if (days.length) need(7 - js.length, "Mood vs output (rate your day in the journal)");

  return out;
}

// ---------- tiny SVG charts ----------
function heatmap() {
  const start = keyToDate(TRACK_START), end = new Date("2027-12-31T12:00:00");
  const first = addDays(start, -((start.getDay() + 6) % 7));
  const cells = []; let d = new Date(first), col = 0;
  const today = dkey();
  while (d <= end) {
    const k = dkey(d), row = (d.getDay() + 6) % 7;
    if (row === 0 && d > first) col++;
    const inRange = k >= TRACK_START;
    const s = inRange && k <= today ? scoreOn(k) : null;
    const fill = s === null ? (inRange ? "rgba(30,22,14,.05)" : "transparent") : s === 0 ? "rgba(30,22,14,.08)" : `rgba(242,106,27,${(0.18 + s / 100 * 0.82).toFixed(2)})`;
    cells.push(`<rect x="${col * 13}" y="${row * 13}" width="10" height="10" rx="2.5" fill="${fill}"${k === today ? ' stroke="#15120f" stroke-width="1.2"' : ""}><title>${k}${s !== null ? ": " + s + "%" : ""}</title></rect>`);
    d = addDays(d, 1);
  }
  const w = (col + 1) * 13;
  const months = []; let m = new Date(2027, 0, 1);
  while (m <= end) { const c = Math.floor((m - first) / 864e5 / 7); months.push(`<text x="${c * 13}" y="-6">${m.toLocaleDateString("en-GB", { month: "short" })}</text>`); m = new Date(m.getFullYear(), m.getMonth() + 1, 1); }
  return `<svg class="heat" viewBox="0 -16 ${w} ${7 * 13 + 16}" preserveAspectRatio="xMinYMin meet">${months.join("")}${cells.join("")}</svg>`;
}
function bars(rows, { max = 100, unit = "%", target } = {}) {
  return `<div class="bars">${rows.map((r) => `<div class="barrow"><span class="bl">${esc(r.label)}</span><span class="bt"><i style="width:${Math.max(0, Math.min(100, r.v / max * 100))}%"></i>${target !== undefined ? `<b style="left:${target / max * 100}%"></b>` : r.target !== undefined ? `<b style="left:${r.target / max * 100}%"></b>` : ""}</span><span class="bv mono" data-count="${Math.round(r.v)}" data-unit="${unit}">${Math.round(r.v)}${unit}</span></div>`).join("")}</div>`;
}
function lineChart(points, { target, h = 150 } = {}) {
  if (points.length < 2) return `<p class="muted small">Log at least two values to draw a line.</p>`;
  const W = 600, xs = points.map((p) => keyToDate(p.date).getTime()), ys = points.map((p) => p.v);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), yMax = Math.max(...ys, 1) * 1.15;
  const X = (x) => (x1 === x0 ? 0 : (x - x0) / (x1 - x0) * W), Y = (y) => h - y / yMax * h;
  const path = points.map((p, i) => `${i ? "L" : "M"}${X(keyToDate(p.date).getTime()).toFixed(1)},${Y(p.v).toFixed(1)}`).join(" ");
  return `<svg class="line" viewBox="0 0 ${W} ${h}" preserveAspectRatio="none"><path d="${path} L${W},${h} L0,${h} Z" fill="url(#lg)" opacity=".5"/><path d="${path}" fill="none" stroke="#f26a1b" stroke-width="2.5" vector-effect="non-scaling-stroke"/><defs><linearGradient id="lg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#f26a1b" stop-opacity=".35"/><stop offset="1" stop-color="#f26a1b" stop-opacity="0"/></linearGradient></defs></svg>`;
}
function ring(pctVal, label, sub) {
  const r = 52, c = 2 * Math.PI * r, off = c * (1 - Math.max(0, Math.min(100, pctVal)) / 100);
  return `<div class="ring"><svg viewBox="0 0 128 128"><circle cx="64" cy="64" r="${r}" class="ring-bg"/><circle cx="64" cy="64" r="${r}" class="ring-fg" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${c.toFixed(1)}" data-off="${off.toFixed(1)}"/></svg><div class="ring-t"><b data-count="${Math.round(pctVal)}" data-unit="%">${Math.round(pctVal)}%</b><span>${esc(label)}</span>${sub ? `<small>${esc(sub)}</small>` : ""}</div></div>`;
}

function renderData() {
  const days = trackedDays();
  const past = days.filter((k) => k < dkey());
  const all = postList();
  const ins = insights();
  const group = (k) => ins.filter((x) => x.kind === k);
  const insCard = (x) => `<div class="glass card ins ${x.kind}"><span class="tag">${esc(x.title)}</span><p>${esc(x.text)}</p></div>`;
  const avgScore = past.length ? avg(past.slice(-7).map(scoreOn)) : 0;
  const posted = byKind("pdone").length;
  const totalFollowers = data.life.goals.platforms.reduce((s, p) => s + Number(items["followers-" + p.id]?.count || 0), 0);
  const last14 = (past.length ? past : days).slice(-14);
  const plan = all;
  const done = byKind("pdone").map((x) => plan.find((p) => p.id === x.post)).filter(Boolean);
  const last30 = daysBetween(dkey(addDays(new Date(), -29)), dkey());

  return block("Since " + day(TRACK_START + "T12:00:00"), "The numbers", `<div class="kpis">
      <div class="glass kpi"><p class="l" style="margin:0">Days tracked</p><div class="v" data-count="${days.length}">${days.length}</div></div>
      <div class="glass kpi"><p class="l" style="margin:0">7-day avg score</p><div class="v"><span data-count="${Math.round(avgScore)}">${Math.round(avgScore)}</span><span class="unit">%</span></div></div>
      <div class="glass kpi"><p class="l" style="margin:0">Posts out</p><div class="v"><span data-count="${posted}">${posted}</span><span class="unit">/ ${all.length}</span></div></div>
      <div class="glass kpi"><p class="l" style="margin:0">Followers</p><div class="v" data-count="${totalFollowers}">${fmt(totalFollowers)}</div></div></div>`) +
    sourcesBlock() + reportBlock() +
    block("What the data says", "Insights", `
      <div class="ins-cols">
        <div><p class="mono col-h win">Working</p>${group("win").map(insCard).join("") || `<p class="muted small">Nothing yet.</p>`}</div>
        <div><p class="mono col-h hole">Holes</p>${group("hole").map(insCard).join("") || `<p class="muted small">Nothing yet.</p>`}</div>
        <div><p class="mono col-h double">Double down</p>${group("double").map(insCard).join("") || `<p class="muted small">Nothing yet.</p>`}</div>
      </div>
      ${group("wait").length ? `<div class="glass card waits"><span class="tag">Unlocks as you go</span>${list(group("wait").map((x) => x.title + ": " + x.text))}</div>` : ""}`, "Rules that read your own ticks, logs and numbers every time you open this page. The more you fill in, the sharper it gets.") +
    block("2027", "Every day of the year", `<div class="glass card heat-wrap">${heatmap()}<div class="heat-key mono"><span>Less</span>${[0.18, 0.45, 0.7, 1].map((o) => `<i style="background:rgba(242,106,27,${o})"></i>`).join("")}<span>More</span></div></div>`, "Each square is a day's score: habits ticked plus posts out.") +
    block("Habits", "Last 14 days", `<div class="glass card">${bars(allHabits().map((h) => ({ label: h.name, v: last14.length ? last14.filter((k) => habitDone(k, h.id)).length / last14.length * 100 : 0 })), { target: 80 })}</div>`, "The line marks 80%: the bar for a habit that's actually a habit.") +
    `<div class="grid g2">
      ${block("Rhythm", "By weekday", `<div class="glass card">${bars([1, 2, 3, 4, 5, 6, 0].map((d) => ({ label: WEEKDAYS[d].slice(0, 3), v: avg(past.slice(-28).filter((k) => keyToDate(k).getDay() === d).map(scoreOn)) })))}</div>`)}
      ${block("Content", "Mix: posted vs plan", `<div class="glass card">${bars(data.content.pillars.map((p) => ({ label: p.name, v: done.length ? done.filter((x) => x.pillar === p.name).length / done.length * 100 : 0, target: p.share })))}</div>`)}
    </div>` +
    block("Output", "Posts per day, last 30 days", `<div class="glass card">${(() => { const vals = last30.map((k) => postsDoneOn(k).length); return `<div class="cols">${vals.map((v, i) => `<i style="height:${v / 3 * 100}%" title="${last30[i]}: ${v}"></i>`).join("")}<b class="target" style="bottom:100%"></b></div><div class="cols-x mono"><span>${day(last30[0] + "T12:00:00")}</span><span>Today</span></div>`; })()}</div>`, "Target: 3 a day.") +
    perfBlock() + dayBlock() + sleepBlock() +
    block("Audience", "Followers over time", `<div class="grid g3">${data.life.goals.platforms.map((p) => { const s = followerSeries(p.id); const last = s[s.length - 1]?.v || 0; return `<div class="glass card"><span class="tag">${esc(p.name)}</span><div class="v-big">${fmt(last)}<small> / ${fmt(p.target)}</small></div>${lineChart(s)}</div>`; }).join("")}</div>`, "Filled every Monday from ScrapeCreators. You can still log counts on Goals.");
}
function sourcesBlock() {
  const P = data.performance || {}, S = data.sleep || {}, A = data.analytics || {};
  const src = [
    ["Your ticks", "Habits, posts, to-dos, with times", true, "Live"],
    ["Sync", "Same data on phone and Mac", !!sync.user, sync.user ? "Signed in" : "Sign in"],
    ["vidIQ", "Followers and views per post, Mondays", (P.posts || []).length > 0 || (P.accounts || []).length > 0, P.updated ? "Updated " + day(P.updated) : "Connect accounts"],
    ["Buffer", "Posts sent through Buffer, daily", (A.totals?.posts || 0) > 0, A.updated ? "Updated " + day(A.updated) : "Waiting"],
    ["Toolkit", "Visits, copies, follow clicks", Array.isArray(KIT) && KIT.length > 0, Array.isArray(KIT) ? "Counting" : "Run kit.sql"],
    ["Garmin", "Sleep, steps, stress, Body Battery", nights().length > 0, S.updated ? "Synced " + day(S.updated) : "Add API key"],
  ];
  return block("Where it comes from", "Data sources", `<div class="srcs">${src.map(([n, d, ok, st]) => `<div class="glass src ${ok ? "on" : ""}"><i></i><div><b>${esc(n)}</b><small>${esc(d)}</small></div><span class="mono">${esc(st)}</span></div>`).join("")}</div>`);
}
function reportBlock() {
  const r = weekReport();
  const li = (a, empty) => a.length ? `<ul>${a.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : `<p class="muted small">${empty}</p>`;
  return block("Take it away", "This week's report", `<div class="glass card report">
    <div class="rep-cols"><div><p class="mono col-h win">Do more</p>${li(r.more, "Fills in after a few days.")}</div><div><p class="mono col-h hole">Fix</p>${li(r.fix, "Nothing to fix yet.")}</div><div><p class="mono col-h double">This week's experiment</p><p>${esc(r.exp)}</p></div></div>
    <div class="row"><button class="btn primary sm" id="rep-copy">Copy report</button><button class="btn sm" id="rep-csv">Download all data (CSV)</button><span class="small muted" id="rep-msg"></span></div></div>`, "Built from everything below. Read it on Sunday with the weekly review.");
}
function perfBlock() {
  const ps = perf().slice().sort((a, b) => (b.views || 0) - (a.views || 0));
  if (!ps.length) return block("Performance", "What each post did", `<div class="glass empty-state"><p class="muted" style="margin:0">Views, likes and comments for every TikTok and Instagram post land here every Monday, matched to the plan so you can see which pillars, slots, formats and posting times win. Needs your accounts connected in vidIQ.</p></div>`);
  const row = (x) => { const p = matchPlan(x.caption); return `<tr><td>${esc(x.platform)}</td><td><a href="${esc(x.url || "#")}" target="_blank" rel="noopener">${esc((p?.title || x.caption || "").slice(0, 70))}</a></td><td class="mono">${fmt(x.views)}</td><td class="mono">${fmt(x.likes)}</td><td class="mono">${fmt(x.comments)}</td></tr>`; };
  const table = (a) => `<table class="ptable"><thead><tr><th></th><th>Post</th><th>Views</th><th>Likes</th><th>Comments</th></tr></thead><tbody>${a.map(row).join("")}</tbody></table>`;
  const g = (f, t) => { const r = perfBy(f); return r.length ? block("Average views", t, `<div class="glass card">${bars(r.map((x) => ({ label: `${x.label} (${x.n})`, v: x.v })), { max: Math.max(...r.map((x) => x.v), 1), unit: "" })}</div>`) : ""; };
  return block("Performance", "Top posts", `<div class="glass card">${table(ps.slice(0, 5))}</div>`, `Updated ${day(data.performance.updated)}.`) +
    (ps.length > 5 ? block("Performance", "Bottom posts", `<div class="glass card">${table(ps.slice(-3).reverse())}</div>`, "Rewatch these first 3 seconds. What would have stopped you?") : "") +
    `<div class="grid g2">${g("pillar", "By pillar")}${g("slot", "By slot")}${g("format", "By format")}${g("hour", "By posting hour")}</div>`;
}
function dayBlock() {
  const ks = trackedDays().slice(-21);
  const pts = (fn) => ks.map((k) => ({ date: k, v: fn(k) })).filter((p) => p.v != null);
  const start = pts((k) => clockH(nightOn(k)?.end) ?? tickTime(k, "wake") ?? activityOn(k)?.first);
  const end = pts((k) => tickTime(k, "bed") ?? activityOn(k)?.last);
  const ph = postHours(); const buckets = [[4, 8, "04–08"], [8, 12, "08–12"], [12, 16, "12–16"], [16, 20, "16–20"], [20, 24, "20–24"]];
  return block("Your day, automatically", "When you actually start and stop", `<div class="grid g2">
      <div class="glass card"><span class="tag">Start of day</span>${timeChart(start, { target: SL().wake, lo: SL().wake - 1, hi: SL().wake + 6 })}</div>
      <div class="glass card"><span class="tag">End of day</span>${timeChart(end, { target: SL().phone, lo: SL().phone - 2, hi: 25 })}</div>
    </div>
    <div class="glass card" style="margin-top:14px"><span class="tag">When posts get done</span>${ph.length ? bars(buckets.map(([a, b, l]) => ({ label: l, v: ph.filter((h) => h >= a && h < b).length / ph.length * 100 }))) : `<p class="muted small">Fills in as you tick posts.</p>`}</div>`,
    "No typing needed: wake time comes from your Garmin, the rest from when you tick things.");
}
function sleepBlock() {
  const ns = nights().filter((n) => n.hours > 0).slice(-30), hd = healthDays().filter((d) => d.steps != null).slice(-30);
  if (!ns.length && !hd.length) return block("Sleep", "From your Garmin", `<div class="glass empty-state"><p class="muted" style="margin:0">Hours, bedtime, wake time and sleep score every night, plus how sleep changes your output the next day.</p></div>`);
  const h = avg(ns.map((n) => n.hours)), last = ns[ns.length - 1];
  const bed = avg(ns.map(bedH).filter((x) => x != null)), wake = avg(ns.map((n) => clockH(n.end)).filter((x) => x != null));
  const sc = ns.filter((n) => n.score);
  const stage = (k) => avg(ns.filter((n) => n[k] != null).map((n) => n[k] / n.hours * 100));
  return block("Sleep", "From your Garmin", `<div class="kpis">
      <div class="glass kpi"><p class="l" style="margin:0">Avg sleep</p><div class="v">${h.toFixed(1)}<span class="unit">h</span></div><p class="muted small" style="margin:6px 0 0">Last ${ns.length} nights</p></div>
      <div class="glass kpi"><p class="l" style="margin:0">Avg score</p><div class="v">${sc.length ? Math.round(avg(sc.map((n) => n.score))) : "–"}</div></div>
      <div class="glass kpi"><p class="l" style="margin:0">Bed → wake</p><div class="v sm">${hhmm(bed % 24)} <span class="muted">→</span> ${hhmm(wake)}</div><p class="muted small" style="margin:6px 0 0">Plan ${SL().B} → ${SL().W}</p></div>
      <div class="glass kpi"><p class="l" style="margin:0">Latest night</p><div class="v sm">${last ? day(last.date + "T12:00:00") : "–"}</div><p class="muted small" style="margin:6px 0 0">${last ? `${last.hours}h · score ${last.score ?? "–"}` : ""}</p></div></div>
    <div class="grid g2" style="margin-top:14px">
      <div class="glass card"><span class="tag">Hours per night</span>${lineChart(ns.map((n) => ({ date: n.date, v: n.hours })))}</div>
      <div class="glass card"><span class="tag">Sleep score</span>${lineChart(sc.map((n) => ({ date: n.date, v: n.score })))}</div>
      <div class="glass card"><span class="tag">Bedtime</span>${timeChart(ns.map((n) => ({ date: n.date, v: bedH(n) })).filter((p) => p.v != null), { target: SL().bed, lo: SL().bed - 1, hi: SL().bed + 6 })}</div>
      <div class="glass card"><span class="tag">Sleep stages</span>${bars([["Deep", "deep"], ["REM", "rem"], ["Light", "light"], ["Awake", "awake"]].map(([l, k]) => ({ label: l, v: stage(k) })))}</div>
    </div>
    ${hd.length ? `<div class="grid g3" style="margin-top:14px">
      <div class="glass card"><span class="tag">Steps</span><div class="v-big">${fmt(Math.round(avg(hd.map((d) => d.steps))))}<small> / day</small></div>${lineChart(hd.map((d) => ({ date: d.date, v: d.steps })))}</div>
      <div class="glass card"><span class="tag">Stress</span><div class="v-big">${Math.round(avg(hd.filter((d) => d.stress != null && d.stress >= 0).map((d) => d.stress)))}<small> avg</small></div>${lineChart(hd.filter((d) => d.stress != null && d.stress >= 0).map((d) => ({ date: d.date, v: d.stress })))}</div>
      <div class="glass card"><span class="tag">Body Battery peak</span><div class="v-big">${Math.round(avg(hd.filter((d) => d.bodyBatteryHigh != null).map((d) => d.bodyBatteryHigh)))}<small> avg</small></div>${lineChart(hd.filter((d) => d.bodyBatteryHigh != null).map((d) => ({ date: d.date, v: d.bodyBatteryHigh })))}</div>
    </div>` : ""}`, `Synced from Garmin twice every morning. ${data.sleep?.updated ? "Last sync " + day(data.sleep.updated) + "." : ""}`);
}
function bindData() {
  const r = weekReport();
  $("#rep-copy")?.addEventListener("click", async () => {
    const txt = `Week of ${day(dkey())}\n\nDo more:\n${r.more.map((x) => "- " + x).join("\n") || "-"}\n\nFix:\n${r.fix.map((x) => "- " + x).join("\n") || "-"}\n\nExperiment:\n- ${r.exp}`;
    try { await navigator.clipboard.writeText(txt); $("#rep-msg").textContent = "Copied"; } catch { $("#rep-msg").textContent = "Couldn't copy"; }
  });
  $("#rep-csv")?.addEventListener("click", csvExport);
}

// ---------- alive: count-ups and rings ----------
function animateNumbers() {
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  $$("[data-count]").forEach((el) => {
    const to = Number(el.dataset.count), unit = el.dataset.unit || "";
    if (still || !to) return;
    const t0 = performance.now(), dur = 700;
    const step = (t) => { const p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3); el.textContent = fmt(Math.round(to * e)) + unit; if (p < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  });
  requestAnimationFrame(() => $$(".ring-fg").forEach((c) => { c.style.strokeDashoffset = c.dataset.off; }));
}

// ---------- the data strip under the nav ----------
function renderStrip() {
  const k = dkey();
  const hs = allHabits();
  const goals = data.life.goals.platforms;
  const fol = goals.reduce((s, p) => s + Number(items["followers-" + p.id]?.count || 0), 0);
  const best = Math.max(0, ...hs.map((h) => streak(h.id)));
  const toYearEnd = Math.ceil((new Date("2027-12-31T23:59:59") - new Date()) / 864e5);
  const doy = new Date() >= new Date("2027-01-01") ? `DAY ${Math.floor((new Date() - new Date("2027-01-01")) / 864e5) + 1}/365` : `T−${Math.ceil((new Date("2027-01-01") - new Date()) / 864e5)}D TO 2027`;
  $("#strip").innerHTML = [
    ["●", doy],
    ["SCORE", scoreOn(k) + "%"],
    ["HABITS", `${hs.filter((h) => habitDone(k, h.id)).length}/${hs.length}`],
    ["POSTS", `${Math.min(3, postsDoneOn(k).length)}/3`],
    ["STREAK", best + "D"],
    ["FOLLOWERS", fmt(fol) + "/30K"],
    ["2027 LEFT", toYearEnd + "D"],
  ].map(([a, b]) => `<span><em>${esc(a)}</em> ${esc(b)}</span>`).join("");
}

// ---------- Presets: the video style baseline, editable ----------
function presetVal(sec, i, def) { return items[`preset-${sec}-${i}`]?.value ?? def; }
function renderPresets() {
  const P = data.presets;
  const extra = (sec) => byKind("prow").filter((r) => r.section === sec).sort((a, b) => (a.created || "").localeCompare(b.created || ""));
  return block("Colour", "LUTs", `<div class="grid g3">${P.luts.map((l) => card("LUT", l.name, `<p class="muted">${esc(l.use)}</p><a class="btn sm primary" href="${esc(l.file)}" download>Download .cube</a>`)).join("")}</div>
      <div class="glass card" style="margin-top:14px"><span class="tag">Preview</span><img src="${esc(P.preview)}" alt="LUT preview: original, warm film, raw log, log converted, log warm film" class="lutprev"></div>`, P.intro) +
    P.sections.map((sec) => block("Preset", sec.name, `<div class="glass card"><div class="prows">
      ${sec.rows.map(([label, def], i) => { const v = presetVal(sec.id, i, def); return `<label class="prow"><span>${esc(label)}</span><input class="input" data-preset="${esc(sec.id)}-${i}" data-def="${esc(def)}" value="${esc(v)}">${v !== def ? `<button class="btn sm ghost" data-preset-reset="${esc(sec.id)}-${i}" title="Back to default">Reset</button>` : `<span></span>`}</label>`; }).join("")}
      ${extra(sec.id).map((r) => `<label class="prow"><input class="input lbl" data-prow="${esc(r.id)}" data-f="label" value="${esc(r.label)}" placeholder="Name"><input class="input" data-prow="${esc(r.id)}" data-f="value" value="${esc(r.value)}" placeholder="Value"><button class="btn sm ghost" data-del="${esc(r.id)}">✕</button></label>`).join("")}
      </div><button class="btn sm" data-prow-add="${esc(sec.id)}" style="margin-top:10px">+ Add a row</button></div>`)).join("");
}
function bindPresets() {
  $$("[data-preset]").forEach((el) => el.addEventListener("change", async () => {
    const v = el.value.trim();
    if (v === el.dataset.def || !v) await dropItem("preset-" + el.dataset.preset);
    else await putItem({ id: "preset-" + el.dataset.preset, kind: "preset", value: v, created: new Date().toISOString() });
    render();
  }));
  $$("[data-preset-reset]").forEach((b) => b.addEventListener("click", async (e) => { e.preventDefault(); await dropItem("preset-" + b.dataset.presetReset); render(); }));
  $$("[data-prow-add]").forEach((b) => b.addEventListener("click", async () => { await putItem({ id: "prow-" + uid(), kind: "prow", section: b.dataset.prowAdd, label: "", value: "", created: new Date().toISOString() }); render(); }));
  $$("[data-prow]").forEach((el) => el.addEventListener("change", async () => { const it = items[el.dataset.prow]; if (it) { it[el.dataset.f] = el.value.trim(); await putItem(it); } }));
}

// ---------- routing ----------
const RENDER = { presets: renderPresets, data: renderData, spark: renderSpark, today: renderToday, vision: renderVision, goals: renderGoals, habits: renderHabits, training: renderTraining, review: renderReview, content: renderContent, opportunities: renderOpportunities, inspiration: renderInspiration, news: renderNews, analytics: renderAnalytics, icp: renderIcp, brand: renderBrand, pillars: renderPillars, checklist: renderChecklist };
const BIND = { data: bindData, presets: bindPresets, spark: bindSpark, today: bindToday, vision: bindVision, goals: bindGoals, review: bindReview, content: bindContent, opportunities: bindOpportunities, inspiration: bindInspiration, news: bindNews, checklist: bindChecklist };

function render() {
  const h = location.hash.slice(1);
  const view = VIEWS.includes(h) ? h : "today";
  $$(".tabs > a, .menu a").forEach((a) => {
    const on = a.dataset.view === view;
    a.classList.toggle("on", on);
    if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  });
  $$(".more-btn").forEach((b) => b.classList.toggle("on", (b.dataset.menu === "life" ? LIFE : FOUND).includes(view)));
  let [k, t, s] = HERO[view];
  if (view === "today") {
    const now = new Date(), hr = now.getHours();
    k = now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    t = (hr < 12 ? "Morning" : hr < 18 ? "Afternoon" : "Evening") + `, Thomas. <em>${dayScore(dkey())}%</em> done.`;
    s = `${todaySession()?.session || "Rest"} day. Three posts, the checklist, then phone down at ${data.life.sleep.phoneDown}.`;
  }
  $("#hero-kicker").textContent = k;
  $("#hero-title").innerHTML = t || esc(data.brand.positioning);
  $("#hero-sub").textContent = s || (view === "brand" ? data.brand.subline : view === "icp" ? data.icp.oneLiner : "");
  $("#main").innerHTML = `<div class="view">${RENDER[view]()}</div>`;
  BIND[view]?.();
  renderStrip();
  animateNumbers();
  $$("[data-del]").forEach((b) => b.addEventListener("click", async () => { await dropItem(b.dataset.del); render(); }));
}

// background lights drift at different speeds as you scroll; the grid stays still
function initParallax() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const blobs = [...document.querySelectorAll(".blob")];
  let raf = 0;
  const draw = () => { raf = 0; const y = scrollY; blobs.forEach((b) => { b.style.transform = `translate3d(0, ${-y * +b.dataset.depth}px, 0)`; }); };
  addEventListener("scroll", () => { if (!raf) raf = requestAnimationFrame(draw); }, { passive: true });
  draw();
}


// ---------- Search: jump to any section on any page ----------
let searchIndex = [];
function buildSearch() {
  const label = (v) => { const a = document.querySelector(`[data-view="${v}"]`); return (a?.querySelector("span")?.textContent || a?.textContent || v).trim(); };
  const tmp = document.createElement("div"); const out = [];
  VIEWS.filter((v) => v !== "news").forEach((v) => {
    let html = ""; try { html = RENDER[v](); } catch { return; }
    tmp.innerHTML = html.replace(/></g, "> <");
    const [hk, ht, hs] = HERO[v] || [];
    const sub = document.querySelector(`[data-view="${v}"] small`)?.textContent || "";
    out.push({ v, n: -1, page: label(v), title: label(v), kicker: "Page", text: [hk, String(ht || "").replace(/<[^>]+>/g, ""), hs, sub].join(" ") });
    [...tmp.querySelectorAll("section.block")].forEach((sec, n) => {
      const h = sec.querySelector(".block-head h2")?.textContent || "", k = sec.querySelector(".block-head .kicker")?.textContent || "";
      const text = sec.textContent.replace(/\s+/g, " ").trim();
      if (h || k) out.push({ v, n, page: label(v), title: h || k, kicker: k, text });
    });
  });
  searchIndex = out;
}
function searchFor(q) {
  q = q.trim().toLowerCase(); if (!q) return [];
  const terms = q.split(/\s+/);
  return searchIndex.map((e) => {
    const t = e.title.toLowerCase(), k = e.kicker.toLowerCase(), p = e.page.toLowerCase(), x = e.text.toLowerCase();
    let s = 0;
    for (const w of terms) { if (t.includes(w)) s += t.startsWith(w) ? 12 : 8; else if (k.includes(w) || p.includes(w)) s += 5; else if (x.includes(w)) s += 2; else return null; }
    if (e.n === -1) s += 1;
    const i = x.indexOf(terms[0]);
    const snip = i >= 0 ? (i > 40 ? "…" : "") + e.text.slice(Math.max(0, i - 40), i + 80) + "…" : "";
    return { ...e, s, snip };
  }).filter(Boolean).sort((a, b) => b.s - a.s).slice(0, 8);
}
function goTo(v, n) {
  const scroll = () => { if (n < 0) { scrollTo({ top: 0, behavior: "smooth" }); return; } const sec = $$("#main section.block")[n]; if (sec) { sec.scrollIntoView({ behavior: "smooth", block: "start" }); sec.classList.add("flash"); setTimeout(() => sec.classList.remove("flash"), 1600); } };
  if (location.hash.slice(1) === v) scroll(); else { location.hash = v; setTimeout(scroll, 150); }
}
function initSearch() {
  const q = $("#search-q"), res = $("#search-res"); if (!q) return;
  let hits = [], sel = 0;
  const hl = (t, w) => { const e = esc(t); return w ? e.replace(new RegExp("(" + w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")", "ig"), "<mark>$1</mark>") : e; };
  const show = () => {
    hits = searchFor(q.value); sel = 0;
    if (!q.value.trim()) { res.hidden = true; return; }
    const w = q.value.trim().split(/\s+/)[0];
    res.innerHTML = hits.length ? hits.map((h, i) => `<button class="sr ${i === sel ? "on" : ""}" data-i="${i}"><span class="mono">${esc(h.page)}${h.kicker && h.kicker !== "Page" ? " · " + esc(h.kicker) : ""}</span><b>${hl(h.title, w)}</b>${h.snip ? `<small>${hl(h.snip, w)}</small>` : ""}</button>`).join("") : `<p class="muted small" style="margin:8px 10px">Nothing found for “${esc(q.value)}”.</p>`;
    res.hidden = false;
    res.querySelectorAll(".sr").forEach((b) => b.addEventListener("mousedown", (e) => { e.preventDefault(); pick(+b.dataset.i); }));
  };
  const pick = (i) => { const h = hits[i]; if (!h) return; res.hidden = true; q.value = ""; q.blur(); goTo(h.v, h.n); };
  q.addEventListener("focus", () => { buildSearch(); show(); });
  q.addEventListener("input", show);
  q.addEventListener("blur", () => setTimeout(() => { res.hidden = true; }, 120));
  q.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); sel = (sel + (e.key === "ArrowDown" ? 1 : -1) + hits.length) % Math.max(1, hits.length); res.querySelectorAll(".sr").forEach((b, i) => b.classList.toggle("on", i === sel)); }
    else if (e.key === "Enter") { e.preventDefault(); pick(sel); }
    else if (e.key === "Escape") { q.value = ""; res.hidden = true; q.blur(); }
  });
  addEventListener("keydown", (e) => {
    const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) || document.activeElement?.isContentEditable;
    if ((e.key === "/" && !typing) || (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey))) { e.preventDefault(); q.focus(); q.select(); }
  });
}

function initMenu() {
  const closeAll = () => { $$(".menu").forEach((m) => { m.hidden = true; }); $$(".more-btn").forEach((b) => b.setAttribute("aria-expanded", "false")); };
  $$(".more").forEach((m) => {
    const btn = m.querySelector(".more-btn"), menu = m.querySelector(".menu");
    document.body.appendChild(menu); // out of the glass nav, so it positions against the window
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const open = !menu.hidden;
      closeAll();
      if (open) return;
      const r = btn.getBoundingClientRect();
      menu.style.top = `${r.bottom + 8}px`;
      menu.style.left = `${Math.max(8, Math.min(r.left + r.width / 2 - 125, innerWidth - 258))}px`;
      menu.hidden = false;
      btn.setAttribute("aria-expanded", "true");
    });
  });
  document.addEventListener("click", (e) => { if (!e.target.closest(".menu")) closeAll(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeAll(); });
  window.addEventListener("hashchange", closeAll);
  window.addEventListener("scroll", closeAll, { passive: true });
}

(async () => {
  try {
    await Promise.all(FILES.map(async (f) => {
      const r = await fetch(`data/${f}.json`, { cache: "no-cache" });
      if (!r.ok) throw new Error(`Couldn't load data/${f}.json`);
      data[f] = await r.json();
    }));
  } catch (err) {
    $("#main").innerHTML = `<p class="muted">${esc(err.message)}</p>`;
    return;
  }
  initMenu();
  initSearch();
  initParallax();
  window.addEventListener("hashchange", () => { render(); window.scrollTo({ top: 0 }); });
  render();
  initSync();
  loadKit();
})();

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

const FILES = ["brand", "icp", "content", "checklist", "inspiration", "opportunities", "ideas", "reels", "news", "analytics", "top-posts"];
const MAIN = ["content", "opportunities", "inspiration", "news", "analytics"];
const FOUND = ["icp", "brand", "pillars", "checklist"];
const VIEWS = [...MAIN, ...FOUND];
const data = {};
const state = {};

const HERO = {
  content: ["Content · Daily", "Three posts a day. <em>Real work</em>, shown working.", "Today's short-form ideas, the ideas in your head, and the bank to pull from."],
  opportunities: ["Opportunities", "Open <em>doors</em>, not just deals.", "UGC, brand deals, collabs and the people worth knowing. Content first, outreach light."],
  inspiration: ["Inspiration", "Study what <em>works</em>. Never copy it.", "Top posts from the creators you follow, ranked by views, plus reels you've saved."],
  news: ["AI News · Filtered", "Only what you can <em>show</em> someone using.", "Each story comes with why Sam cares and how to turn it into a post. Hype gets skipped."],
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
function saveLocal() { try { localStorage.setItem(STORE_KEY, JSON.stringify(items)); } catch { /* storage unavailable */ } }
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

// ---------- Content ----------
const STATUSES = ["To make", "Filmed", "Posted"];
function renderContent() {
  const today = data.ideas.today || [];
  const slots = [0, 1, 2].map((i) => {
    const p = today[i];
    if (!p) return `<div class="glass card slot empty"><span class="num">0${i + 1}</span><p class="when">Post ${i + 1} of 3</p><p>Today's idea lands here once the daily ideas are set up.</p></div>`;
    return `<div class="glass card slot"><span class="num">0${i + 1}</span><span class="tag">${esc(p.pillar || "")}</span><h3>${esc(p.title)}</h3><p class="muted">${esc(p.hook || "")}</p></div>`;
  }).join("");

  const pillars = data.content.pillars.map((p) => p.name);
  const mine = byKind("idea");
  const pf = state.postFilter || "All";
  const posts = data.ideas.posts.filter((p) => pf === "All" || p.pillar === pf);
  const statusOf = (id) => items["status-" + id]?.status || "To make";

  return block("Today · " + new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }), "Three short-form posts", `<div class="today">${slots}</div>`) +
    block("Capture", "Your ideas", `
      <div class="glass card capture">
        <textarea class="input" id="idea-text" placeholder="Type an idea the moment it hits you..."></textarea>
        <div class="row"><select class="input" id="idea-pillar" style="flex:0 1 240px"><option value="">Pillar (optional)</option>${pillars.map((p) => `<option>${esc(p)}</option>`).join("")}</select><button class="btn primary" id="idea-add">Save idea</button></div>
      </div>
      ${mine.length ? `<div class="ideas-list">${mine.map((i) => `
        <div class="glass idea ${i.done ? "done" : ""}"><div><p>${esc(i.text)}</p><p class="meta">${esc(i.pillar || "No pillar")} · ${esc(day(i.created))}</p></div>
        <span class="acts"><button class="btn sm" data-done="${esc(i.id)}">${i.done ? "Undo" : "Made it"}</button><button class="btn sm ghost" data-del="${esc(i.id)}">Delete</button></span></div>`).join("")}</div>`
        : `<p class="muted small" style="margin-top:14px">Nothing saved yet. Ideas stay here until you delete them.</p>`}`) +
    block("The bank", "Post ideas", `
      <div class="filters">${["All", ...pillars].map((n) => `<button class="btn sm ${n === pf ? "sel" : ""}" data-pf="${esc(n)}">${esc(n)}</button>`).join("")}</div>
      <div class="grid g2">${posts.map((p) => card(p.pillar + " · " + p.sam, p.title, `<div class="post"><dl>
        <dt>Hook</dt><dd>${esc(p.hook)}</dd><dt>Show</dt><dd>${esc(p.show)}</dd><dt>Result</dt><dd>${esc(p.result)}</dd></dl>
        <div class="acts">${STATUSES.map((s) => `<button class="btn sm ${statusOf(p.id) === s ? "sel" : ""}" data-post="${esc(p.id)}" data-status="${esc(s)}">${esc(s)}</button>`).join("")}</div></div>`)).join("")}</div>`, data.ideas.note);
}
function bindContent() {
  $("#idea-add").addEventListener("click", async () => {
    const text = $("#idea-text").value.trim();
    if (!text) return;
    await putItem({ id: "idea-" + uid(), kind: "idea", text, pillar: $("#idea-pillar").value, done: false, created: new Date().toISOString() });
    render();
  });
  $$("[data-done]").forEach((b) => b.addEventListener("click", async () => { const it = items[b.dataset.done]; if (it) { it.done = !it.done; await putItem(it); render(); } }));
  $$("[data-pf]").forEach((b) => b.addEventListener("click", () => { state.postFilter = b.dataset.pf; render(); }));
  $$("[data-post]").forEach((b) => b.addEventListener("click", async () => {
    await putItem({ id: "status-" + b.dataset.post, kind: "status", status: b.dataset.status, created: new Date().toISOString() });
    render();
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

  const mine = byKind("reel");
  const shared = (data.reels.reels || []).map((r) => ({ ...r, shared: true }));
  const reels = [...mine, ...shared];
  return block("Top posts", "What's working right now", top, tp.updated ? "Updated " + day(tp.updated) + ". Ranked by views across the last few weeks." : "") +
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
  $$("[data-watch]").forEach((b) => b.addEventListener("click", () => { state.open = b.dataset.watch; render(); }));
}

// ---------- AI News ----------
function renderNews() {
  const n = data.news;
  const showSkipped = state.showSkipped;
  const stories = n.items.filter((s) => showSkipped || s.verdict !== "Skip");
  const skipped = n.items.length - n.items.filter((s) => s.verdict !== "Skip").length;
  return block("Updated " + day(n.updated), "This week, filtered", `
    <div class="glass filter-note"><span class="dot"></span><p class="small" style="margin:0"><b>The filter:</b> <span class="muted">${esc(n.filter)}</span></p></div>
    <div class="news">${stories.map((s) => {
      const url = safeUrl(s.url);
      const go = s.verdict !== "Skip";
      return `<article class="glass story ${go ? "" : "skip"}">
        <div><p class="src">${esc(day(s.date))} · ${esc(s.source)}</p>
          <h3>${esc(s.title)}<span class="verdict ${go ? "go" : "skip"}">${esc(s.verdict)}</span></h3>
          <p class="muted">${esc(s.what)}</p>${url ? `<a class="small" href="${esc(url)}" target="_blank" rel="noopener">Read the source ↗</a>` : ""}</div>
        <dl class="angle"><dt>Why Sam cares</dt><dd>${esc(s.sam)}</dd><dt>How to post it</dt><dd>${esc(s.format)}</dd></dl>
      </article>`;
    }).join("")}</div>
    ${skipped ? `<p style="margin-top:16px"><button class="btn sm ghost" id="toggle-skip">${showSkipped ? "Hide" : "Show"} ${skipped} skipped</button></p>` : ""}`);
}
function bindNews() { $("#toggle-skip")?.addEventListener("click", () => { state.showSkipped = !state.showSkipped; render(); }); }

// ---------- Analytics ----------
const SERVICE = { instagram: "IG", tiktok: "TT", youtube: "YT" };
function renderAnalytics() {
  const a = data.analytics;
  const t = a.totals;
  const kpi = (l, v) => `<div class="glass kpi"><p class="l" style="margin:0">${esc(l)}</p><div class="v">${v}</div></div>`;
  return block(a.window + " · updated " + day(a.updated), "Across every channel", `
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
    block("Four types of Sam", "Every video speaks to at least one", `<div class="grid g2">${c.segments.map((s) => card("", s.name, `<p class="muted">${esc(s.goal)}</p><p class="small"><span class="hl">Example:</span> ${esc(s.example)}</p>`)).join("")}</div>`),
    block("Inside their head", "Pains and desires", `<div class="grid g2">${card("Pains", "", list(c.pains, "x"))}${card("Desires", "", list(c.desires))}</div>`),
    block("Objections", "What they think, and how I answer", `<div class="grid g2">${c.objections.map((o) => card("", `"${o.q}"`, `<p class="muted">${esc(o.a)}</p>`)).join("")}</div>`),
    block("Their world", "", `<div class="grid g3">${card("Where they are", "", list(c.whereTheyAre))}${card("What they pay for", "", list(c.alreadyPaysFor))}${card("Their words", "", list(c.theirWords))}</div>`),
    block("Not Sam", "Who it's not for", `<div class="grid g2">${card("", "", list(c.notSam, "x"))}${card("The Sam test", "", `<p class="big" style="margin:0">${esc(c.test)}</p>`)}</div>`),
  ].join("");
}
const PILLAR_COLOURS = ["#ff6b1a", "#ff8a3d", "#ffb27a", "#8a857f", "#4a4642"];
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

// ---------- routing ----------
const RENDER = { content: renderContent, opportunities: renderOpportunities, inspiration: renderInspiration, news: renderNews, analytics: renderAnalytics, icp: renderIcp, brand: renderBrand, pillars: renderPillars, checklist: renderChecklist };
const BIND = { content: bindContent, opportunities: bindOpportunities, inspiration: bindInspiration, news: bindNews, checklist: bindChecklist };

function render() {
  const h = location.hash.slice(1);
  const view = VIEWS.includes(h) ? h : "content";
  $$(".tabs > a, .menu a").forEach((a) => {
    const on = a.dataset.view === view;
    a.classList.toggle("on", on);
    if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  });
  $("#more-btn").classList.toggle("on", FOUND.includes(view));
  const [k, t, s] = HERO[view];
  $("#hero-kicker").textContent = k;
  $("#hero-title").innerHTML = t || esc(data.brand.positioning);
  $("#hero-sub").textContent = s || (view === "brand" ? data.brand.subline : view === "icp" ? data.icp.oneLiner : "");
  $("#main").innerHTML = `<div class="view">${RENDER[view]()}</div>`;
  BIND[view]?.();
  $$("[data-del]").forEach((b) => b.addEventListener("click", async () => { await dropItem(b.dataset.del); render(); }));
}

// light follows the pointer across glass, with a slight 3D tilt on cards
function initLight() {
  let raf = 0;
  document.addEventListener("pointermove", (e) => {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      $$(".glass").forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.bottom < -200 || r.top > innerHeight + 200) return;
        el.style.setProperty("--mx", `${e.clientX - r.left}px`);
        el.style.setProperty("--my", `${e.clientY - r.top}px`);
      });
      const c = e.target.closest?.(".card");
      $$(".card[style*='--rx']").forEach((el) => { if (el !== c) { el.style.removeProperty("--rx"); el.style.removeProperty("--ry"); } });
      if (c && matchMedia("(hover: hover)").matches) {
        const r = c.getBoundingClientRect();
        c.style.setProperty("--ry", `${((e.clientX - r.left) / r.width - 0.5) * 4}deg`);
        c.style.setProperty("--rx", `${-((e.clientY - r.top) / r.height - 0.5) * 4}deg`);
      }
    });
  }, { passive: true });
}

function initMenu() {
  const btn = $("#more-btn"), menu = $("#more-menu");
  const close = () => { menu.hidden = true; btn.setAttribute("aria-expanded", "false"); };
  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    if (!menu.hidden) return close();
    const r = btn.getBoundingClientRect();
    menu.style.top = `${r.bottom}px`;
    menu.style.left = `${Math.min(r.left, innerWidth - 260)}px`;
    menu.hidden = false;
    btn.setAttribute("aria-expanded", "true");
  });
  document.addEventListener("click", (e) => { if (!menu.contains(e.target)) close(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
  window.addEventListener("hashchange", close);
  window.addEventListener("scroll", close, { passive: true });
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
  initLight();
  window.addEventListener("hashchange", () => { render(); window.scrollTo({ top: 0 }); });
  render();
  initSync();
})();

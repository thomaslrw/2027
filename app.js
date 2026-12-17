// Branding dashboard. Everything it shows comes from the JSON files in data/.
// The checklist's ticks save in this browser only.

const $ = (s) => document.querySelector(s);
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const safeUrl = (u) => (typeof u === "string" && u.startsWith("https://") ? u : null);
const CHECK_KEY = "branding-checklist-v1";

const FILES = ["brand", "icp", "content", "checklist", "inspiration", "opportunities", "ideas", "reels", "income"];
const VIEWS = ["brand", "income", "icp", "content", "checklist", "inspiration", "opportunities", "ideas"];
const data = {};
const state = {};

// ---------- your own items: ideas, reels and post progress ----------
// Saved in this browser, and in Supabase (table brand_items) once signed in.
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
  // anything newer on this device goes up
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
    btn.textContent = sync.user ? "Sign out" : "Sign in to sync";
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

const block = (kicker, title, inner) => `<section class="block">${kicker ? `<p class="kicker">${esc(kicker)}</p>` : ""}${title ? `<h2>${esc(title)}</h2>` : ""}${inner}</section>`;
const list = (items, cls = "dots") => `<ul class="list ${cls}">${items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>`;
const chips = (items, cls = "") => `<div class="chips">${items.map((i) => `<span class="chip ${cls}">${esc(i)}</span>`).join("")}</div>`;
const card = (tag, title, body) => `<div class="card">${tag ? `<span class="tag">${esc(tag)}</span>` : ""}${title ? `<h3>${esc(title)}</h3>` : ""}${body}</div>`;

// ---------- Brand ----------
function renderBrand() {
  const b = data.brand;
  return [
    block("The contrarian view", b.contrarian.headline, `
      <p class="big">${esc(b.contrarian.body)}</p>
      <div class="grid g2" style="margin-top:28px">${b.contrarian.lines.map((l) => card("", "", `<p class="big" style="font-size:20px;margin:0">${esc(l)}</p>`)).join("")}</div>`),
    block("What I believe", "Five beliefs behind every video", `<div class="grid g3">${b.beliefs.map((x) => card("", x.title, `<p class="muted">${esc(x.text)}</p>`)).join("")}</div>`),
    block("Positioning", "What I'm against, what I'm for", `<div class="grid g2">
      ${card("Against", "", list(b.against, "x"))}
      ${card("For", "", list(b.for))}
    </div>`),
    block("Tone of voice", "How I sound", `
      <div class="grid g3">${b.voice.traits.map((t) => card("", t.name, `<p class="muted">${esc(t.text)}</p>`)).join("")}</div>
      <div class="grid g2" style="margin-top:16px">
        ${card("Say", "", chips(b.voice.use))}
        ${card("Never say", "", chips(b.voice.avoid, "no"))}
      </div>`),
    block("Visual identity", "Colours", `<div class="swatches">${b.visual.palette.map((p) => `
      <div class="swatch"><i style="background:${esc(p.hex)}"></i><div><b>${esc(p.name)}</b><code>${esc(p.hex)}</code><p class="muted small" style="margin:6px 0 0">${esc(p.use)}</p></div></div>`).join("")}</div>`),
    block("", "Type", `<div class="grid g2">${b.visual.type.map((t) => card(t.role, t.font, `<p class="muted">${esc(t.note)}</p>`)).join("")}</div>`),
    block("The look", "Warm, calm, real", `<div class="grid g3">${b.visual.look.map((l) => card("", l.title, `<p class="muted">${esc(l.text)}</p>`)).join("")}</div>`),
  ].join("");
}

// ---------- ICP ----------
function renderIcp() {
  const c = data.icp;
  return [
    block("Who I'm talking to", c.name, `
      <p class="big">${esc(c.oneLiner)}</p>
      <div class="grid g3" style="margin-top:26px">${c.profile.map((p) => card(p.label, "", `<p style="margin:0">${esc(p.value)}</p>`)).join("")}</div>`),
    block("Four types of Sam", "Every video speaks to at least one", `<div class="grid g2">${c.segments.map((s) => card("", s.name, `<p class="muted">${esc(s.goal)}</p><p class="small" style="margin:0"><span class="hl">Example:</span> ${esc(s.example)}</p>`)).join("")}</div>`),
    block("Inside their head", "Pains and desires", `<div class="grid g2">
      ${card("Pains", "", list(c.pains, "x"))}
      ${card("Desires", "", list(c.desires))}
    </div>`),
    block("Objections", "What they think, and how I answer", `<div class="grid g2">${c.objections.map((o) => card("", `"${o.q}"`, `<p class="muted" style="margin:0">${esc(o.a)}</p>`)).join("")}</div>`),
    block("Their world", "", `<div class="grid g3">
      ${card("Where they are", "", list(c.whereTheyAre))}
      ${card("What they already pay for", "", list(c.alreadyPaysFor))}
      ${card("Their words", "", list(c.theirWords))}
    </div>`),
    block("Not Sam", "Who I'm not making content for", `<div class="grid g2">${card("", "", list(c.notSam, "x"))}${card("The Sam test", "", `<p class="big" style="font-size:22px;margin:0">${esc(c.test)}</p>`)}</div>`),
  ].join("");
}

// ---------- Content ----------
const PILLAR_COLOURS = ["#e0a458", "#f3c27a", "#c8742f", "#8c7f72", "#5a4636"];
function renderContent() {
  const c = data.content;
  const bar = `<div class="bar">${c.pillars.map((p, i) => `<span title="${esc(p.name)} ${p.share}%" style="width:${p.share}%;background:${PILLAR_COLOURS[i % PILLAR_COLOURS.length]}"></span>`).join("")}</div>`;
  return [
    block("Content pillars", "What I post, and how often", `${bar}
      <div class="grid g3">${c.pillars.map((p, i) => card("", "", `<p class="pct" style="color:${PILLAR_COLOURS[i % PILLAR_COLOURS.length]}">${p.share}%</p><h3>${esc(p.name)}</h3><p class="muted">${esc(p.purpose)}</p>${list(p.examples)}`)).join("")}</div>
      <p class="muted" style="margin-top:18px">${esc(c.weeklyMix)}</p>`),
    block("Formats", "Short, long and LinkedIn", `<div class="grid g3">${c.formats.map((f) => card(f.where, f.name, `<p class="hl small">${esc(f.length)}</p><p class="muted" style="margin:0">${esc(f.shape)}</p>`)).join("")}</div>
      <p class="muted" style="margin-top:18px">${esc(c.repurpose)}</p>`),
    block("Anatomy of a breakdown", "Every educational video follows this", `<div class="steps">${c.anatomy.map((a) => card("", a.step, `<p class="muted" style="margin:0">${esc(a.text)}</p>`)).join("")}</div>`),
    block("Where the content is going", "From the desk to real life", `<div class="grid g3">${c.evolution.map((e) => card(e.stage, e.name, `<p class="muted" style="margin:0">${esc(e.text)}</p>`)).join("")}</div>`),
  ].join("");
}

// ---------- Checklist ----------
function loadChecks() { try { return JSON.parse(localStorage.getItem(CHECK_KEY)) || { piece: "", ticks: {} }; } catch { return { piece: "", ticks: {} }; } }
function saveChecks(s) { try { localStorage.setItem(CHECK_KEY, JSON.stringify(s)); } catch { /* storage unavailable */ } }

function renderChecklist() {
  const s = loadChecks();
  const groups = data.checklist.groups;
  const total = groups.reduce((n, g) => n + g.items.length, 0);
  const ticked = Object.values(s.ticks).filter(Boolean).length;
  return block("Before anything goes out", "The checklist", `
    <div class="check-top">
      <input class="input" id="piece" placeholder="Which piece of content is this for?" value="${esc(s.piece)}">
      <span class="progress"><span class="hl" id="ticked">${ticked}</span> / ${total}</span>
      <button class="btn" id="reset">Start a new piece</button>
    </div>
    <div class="grid g2">${groups.map((g, gi) => card("", g.name, `<div class="checks">${g.items.map((it, ii) => {
      const id = `${gi}-${ii}`;
      return `<label><input type="checkbox" data-id="${id}" ${s.ticks[id] ? "checked" : ""}><span>${esc(it)}</span></label>`;
    }).join("")}</div>`)).join("")}</div>
    <p class="done-note" id="done-note" ${ticked === total ? "" : "hidden"}>Every box ticked. It's ready to post.</p>`);
}

function bindChecklist() {
  const total = data.checklist.groups.reduce((n, g) => n + g.items.length, 0);
  const update = () => {
    const s = loadChecks();
    const n = Object.values(s.ticks).filter(Boolean).length;
    $("#ticked").textContent = n;
    $("#done-note").hidden = n !== total;
  };
  document.querySelectorAll(".checks input").forEach((el) => el.addEventListener("change", () => {
    const s = loadChecks();
    s.ticks[el.dataset.id] = el.checked;
    saveChecks(s);
    update();
  }));
  $("#piece").addEventListener("input", (e) => { const s = loadChecks(); s.piece = e.target.value; saveChecks(s); });
  $("#reset").addEventListener("click", () => { saveChecks({ piece: "", ticks: {} }); render(); });
}

// ---------- Inspiration ----------
function renderInspiration() {
  const d = data.inspiration;
  return renderReels() + block("Creators that inspire me", "Learn the principle, never copy the content", `<p class="muted">${esc(d.note)}</p>`) +
    d.groups.map((g) => block("", g.name, `<div class="grid g2">${g.creators.map((c) => {
      const url = safeUrl(c.url);
      return card(c.handle, c.name, `<p class="muted">${esc(c.who)}</p>
        <p class="small"><span class="hl">Take:</span> ${esc(c.take)}</p>
        <p class="small"><span class="hl">Leave:</span> ${esc(c.leave)}</p>
        ${url ? `<a class="small" href="${esc(url)}" target="_blank" rel="noopener">Open</a>` : ""}`);
    }).join("")}</div>`)).join("");
}

// ---------- Reels ----------
function reelCode(url) {
  const m = String(url || "").match(/instagram\.com\/(?:[\w.]+\/)?(?:reel|reels|p|tv)\/([\w-]+)/i);
  return m ? m[1] : null;
}
function allCreators() { return data.inspiration.groups.flatMap((g) => g.creators); }
function reelCard(r, mine) {
  const code = reelCode(r.url);
  if (!code) return "";
  return `<div class="card reel">
    <iframe loading="lazy" src="https://www.instagram.com/reel/${esc(code)}/embed/" allowtransparency="true" allow="encrypted-media" title="Reel from ${esc(r.creator || "Instagram")}"></iframe>
    ${r.note ? `<p class="reel-note">${esc(r.note)}</p>` : ""}
    <div class="reel-foot"><span class="tag" style="margin:0">${esc(r.creator || "Instagram")}</span>
      <span class="acts"><a class="btn sm" href="https://www.instagram.com/reel/${esc(code)}/" target="_blank" rel="noopener">Open</a>${mine ? `<button class="btn sm" data-del="${esc(r.id)}">Remove</button>` : ""}</span></div>
  </div>`;
}
function renderReels() {
  const creators = allCreators();
  const filter = state.reelFilter || "All";
  const shared = (data.reels.reels || []).map((r) => ({ ...r, shared: true }));
  const mine = byKind("reel");
  const all = [...mine, ...shared].filter((r) => filter === "All" || r.creator === filter);
  const names = ["All", ...creators.map((c) => c.handle)];
  return block("Reels to study", "Watch here, not in the feed", `
    <div class="card idea-form">
      <p class="muted small" style="margin:0">On Instagram, tap the paper plane on a reel, then Copy link, and paste it here.</p>
      <div class="form-row">
        <input class="input" id="reel-url" placeholder="https://www.instagram.com/reel/...">
        <select class="input" id="reel-creator">${creators.map((c) => `<option>${esc(c.handle)}</option>`).join("")}<option>Other</option></select>
      </div>
      <div class="form-row"><input class="input" id="reel-note" placeholder="What's worth stealing from it? (optional)"><button class="btn primary" id="reel-add">Save reel</button></div>
      <p class="small" id="reel-msg" style="margin:0;color:var(--ember)"></p>
    </div>
    <div class="filters" style="margin-top:22px">${names.map((n) => `<button class="btn sm ${n === filter ? "sel" : ""}" data-rf="${esc(n)}">${esc(n)}</button>`).join("")}</div>
    ${all.length ? `<div class="reels">${all.map((r) => reelCard(r, !r.shared)).join("")}</div>` : `<p class="muted">No reels saved${filter === "All" ? "" : " for " + esc(filter)} yet. Paste one above.</p>`}`);
}
function bindReels() {
  $("#reel-add")?.addEventListener("click", async () => {
    const url = $("#reel-url").value.trim();
    if (!reelCode(url)) { $("#reel-msg").textContent = "That doesn't look like an Instagram reel or post link."; return; }
    await putItem({ id: "reel-" + uid(), kind: "reel", url, creator: $("#reel-creator").value, note: $("#reel-note").value.trim(), created: new Date().toISOString() });
    render();
  });
  document.querySelectorAll("[data-rf]").forEach((b) => b.addEventListener("click", () => { state.reelFilter = b.dataset.rf; render(); }));
  document.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", async () => { await dropItem(b.dataset.del); render(); }));
}

// ---------- Opportunities ----------
function renderOpportunities() {
  const o = data.opportunities;
  return [
    block("Opportunities", "Doors, not just money", `<p class="big">${esc(o.intro)}</p>`),
    block("Brand deals", "Rules for sponsored content", `<div class="grid g2">${card("Rules", "", list(o.rules))}${card("Media kit, when it's time", "", `${list(o.mediaKit)}<p class="muted small" style="margin-top:12px">${esc(o.mediaKitWhen)}</p>`)}</div>`),
    block("", "Brands that fit", `<div class="grid g3">${o.brandFits.map((b) => card("", b.type, `<p class="muted" style="margin:0">${esc(b.why)}</p>`)).join("")}</div>`),
    block("Opportunity map", "Every door is also content", `<div class="grid g3">${o.map.map((m) => card("", m.type, `<p class="muted" style="margin:0">${esc(m.content)}</p>`)).join("")}</div>
      <p class="hl" style="margin-top:18px">${esc(o.mapRule)}</p>`),
  ].join("");
}

// ---------- Ideas ----------
const STATUSES = ["To make", "Filmed", "Posted"];
function renderIdeas() {
  const pillars = data.content.pillars.map((p) => p.name);
  const mine = byKind("idea");
  const pf = state.postFilter || "All";
  const posts = data.ideas.posts.filter((p) => pf === "All" || p.pillar === pf);
  const statusOf = (id) => items["status-" + id]?.status || "To make";
  const mineHtml = mine.length ? `<div class="mine">${mine.map((i) => `
    <div class="card ${i.done ? "done" : ""}"><div><p>${esc(i.text)}</p><p class="meta">${esc(i.pillar || "No pillar")} · ${esc(new Date(i.created).toLocaleDateString("en-GB", { day: "numeric", month: "short" }))}</p></div>
      <span class="acts"><button class="btn sm" data-done="${esc(i.id)}">${i.done ? "Undo" : "Made it"}</button><button class="btn sm" data-del="${esc(i.id)}">Delete</button></span></div>`).join("")}</div>`
    : `<p class="muted" style="margin-top:16px">Nothing yet. Ideas you type here stay until you delete them.</p>`;
  return block("Your head", "My ideas", `
    <div class="card idea-form">
      <textarea class="input" id="idea-text" placeholder="Type an idea the moment it hits you..."></textarea>
      <div class="form-row"><select class="input" id="idea-pillar"><option value="">Pillar (optional)</option>${pillars.map((p) => `<option>${esc(p)}</option>`).join("")}</select><button class="btn primary" id="idea-add">Save idea</button></div>
    </div>${mineHtml}`) +
  block("Ready to make", "Post ideas", `<p class="muted">${esc(data.ideas.note)}</p>
    <div class="filters">${["All", ...pillars].map((n) => `<button class="btn sm ${n === pf ? "sel" : ""}" data-pf="${esc(n)}">${esc(n)}</button>`).join("")}</div>
    <div class="grid g2">${posts.map((p) => card(p.pillar + " · " + p.sam, p.title, `<div class="post"><dl>
      <dt>Hook</dt><dd>${esc(p.hook)}</dd><dt>Show</dt><dd>${esc(p.show)}</dd><dt>Result</dt><dd>${esc(p.result)}</dd><dt>Today</dt><dd>${esc(p.today)}</dd></dl>
      <div class="status">${STATUSES.map((s) => `<button class="btn sm ${statusOf(p.id) === s ? "sel" : ""}" data-post="${esc(p.id)}" data-status="${esc(s)}">${esc(s)}</button>`).join("")}</div></div>`)).join("")}</div>`);
}
function bindIdeas() {
  $("#idea-add").addEventListener("click", async () => {
    const text = $("#idea-text").value.trim();
    if (!text) return;
    await putItem({ id: "idea-" + uid(), kind: "idea", text, pillar: $("#idea-pillar").value, done: false, created: new Date().toISOString() });
    render();
  });
  document.querySelectorAll("[data-done]").forEach((b) => b.addEventListener("click", async () => { const it = items[b.dataset.done]; if (it) { it.done = !it.done; await putItem(it); render(); } }));
  document.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", async () => { await dropItem(b.dataset.del); render(); }));
  document.querySelectorAll("[data-pf]").forEach((b) => b.addEventListener("click", () => { state.postFilter = b.dataset.pf; render(); }));
  document.querySelectorAll("[data-post]").forEach((b) => b.addEventListener("click", async () => {
    await putItem({ id: "status-" + b.dataset.post, kind: "status", status: b.dataset.status, created: new Date().toISOString() });
    render();
  }));
}

// ---------- Income ----------
function renderIncome() {
  const d = data.income;
  const statusOf = (id) => items["income-" + id]?.status || d.statuses[0];
  const log = byKind("earning");
  const now = new Date();
  const thisMonth = log.filter((e) => { const t = new Date(e.date); return t.getMonth() === now.getMonth() && t.getFullYear() === now.getFullYear(); });
  const sum = (arr) => arr.reduce((n, e) => n + (Number(e.amount) || 0), 0);
  const gbp = (n) => "£" + n.toLocaleString("en-GB", { maximumFractionDigits: 2 });
  const stages = ["Now", "Next", "Later"];
  return block("Income", "Every way the brand earns", `<p class="big">${esc(d.intro)}</p>`) +
    block("Tracker", "What's come in", `
      <div class="grid g3">
        ${card("This month", "", `<p class="pct" style="margin:0">${gbp(sum(thisMonth))}</p>`)}
        ${card("All time", "", `<p class="pct" style="margin:0">${gbp(sum(log))}</p>`)}
        ${card("Streams earning", "", `<p class="pct" style="margin:0">${d.streams.filter((s) => statusOf(s.id) === "Earning").length} / ${d.streams.length}</p>`)}
      </div>
      <div class="card idea-form" style="margin-top:16px">
        <div class="form-row">
          <input class="input" id="earn-amount" type="number" min="0" step="0.01" placeholder="Amount (£)" style="flex:0 1 160px">
          <select class="input" id="earn-stream">${d.streams.map((s) => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join("")}</select>
          <input class="input" id="earn-note" placeholder="What was it for? (optional)">
          <button class="btn primary" id="earn-add">Add</button>
        </div>
      </div>
      ${log.length ? `<div class="mine">${log.slice(0, 12).map((e) => `<div class="card"><div><p><span class="hl">${gbp(Number(e.amount) || 0)}</span> · ${esc(d.streams.find((s) => s.id === e.stream)?.name || "Other")}</p><p class="meta">${esc(e.note || "")} ${e.note ? "· " : ""}${esc(new Date(e.date).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }))}</p></div><span class="acts"><button class="btn sm" data-del="${esc(e.id)}">Delete</button></span></div>`).join("")}</div>` : `<p class="muted" style="margin-top:14px">Nothing logged yet. The first one's the best one.</p>`}`) +
    stages.map((st) => block(st, st === "Now" ? "Start here" : st === "Next" ? "Unlocks with proof and audience" : "Builds over time", `<div class="grid g2">${d.streams.filter((s) => s.stage === st).map((s) => card(s.speed, s.name, `
      <p class="muted">${esc(s.what)}</p>
      <p class="small"><span class="hl">Why you:</span> ${esc(s.fit)}</p>
      <ul class="list dots small">${s.steps.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
      <div class="status" style="margin-top:12px">${d.statuses.map((x) => `<button class="btn sm ${statusOf(s.id) === x ? "sel" : ""}" data-income="${esc(s.id)}" data-status="${esc(x)}">${esc(x)}</button>`).join("")}</div>`)).join("")}</div>`)).join("");
}
function bindIncome() {
  $("#earn-add").addEventListener("click", async () => {
    const amount = parseFloat($("#earn-amount").value);
    if (!(amount > 0)) return;
    await putItem({ id: "earn-" + uid(), kind: "earning", amount, stream: $("#earn-stream").value, note: $("#earn-note").value.trim(), date: new Date().toISOString(), created: new Date().toISOString() });
    render();
  });
  document.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", async () => { await dropItem(b.dataset.del); render(); }));
  document.querySelectorAll("[data-income]").forEach((b) => b.addEventListener("click", async () => {
    await putItem({ id: "income-" + b.dataset.income, kind: "status", status: b.dataset.status, created: new Date().toISOString() });
    render();
  }));
}

// ---------- routing ----------
const RENDER = { brand: renderBrand, income: renderIncome, icp: renderIcp, content: renderContent, checklist: renderChecklist, inspiration: renderInspiration, opportunities: renderOpportunities, ideas: renderIdeas };

function render() {
  const h = location.hash.slice(1);
  const view = VIEWS.includes(h) ? h : "brand";
  document.querySelectorAll(".tabs a").forEach((a) => {
    const on = a.dataset.view === view;
    a.classList.toggle("on", on);
    if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  });
  const main = $("#main");
  main.innerHTML = `<div class="view">${RENDER[view]()}</div>`;
  if (view === "checklist") bindChecklist();
  if (view === "ideas") bindIdeas();
  if (view === "income") bindIncome();
  if (view === "inspiration") bindReels();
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
  $("#hero-title").textContent = data.brand.positioning;
  $("#hero-sub").textContent = data.brand.subline;
  window.addEventListener("hashchange", () => { render(); window.scrollTo(0, 0); });
  render();
  initSync();
})();

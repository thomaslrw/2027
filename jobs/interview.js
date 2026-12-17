// Interview trainer: a question bank with tips, a mock interview with a
// read-aloud interviewer and timer, and private notes for your own answers.
// Everything personal stays in this browser (localStorage); nothing is sent anywhere.
(function () {
  const KEY = "content-dashboard-interview-v1";
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const CATS = [
    ["intro", "About you"],
    ["why", "Motivation"],
    ["story", "Behavioural"],
    ["sales", "Sales and SDR"],
    ["support", "Customer support"],
    ["tech", "Tech and AI"],
    ["practical", "Practical"],
    ["close", "Closing"],
  ];

  // q: question, c: category, t: seconds to aim for, why: what they're testing,
  // how: how to answer, hit: what a strong answer covers, avoid: common mistakes
  const Q = [
    { c: "intro", t: 90, q: "Tell me about yourself.", why: "Can you tell a clear, relevant story in under two minutes?",
      how: "Present, past, future. Where you are now, the two or three experiences that led here, and why this role is the next step.",
      hit: ["A one-line summary of who you are", "Two or three relevant experiences, not your whole CV", "A thread that connects them", "Ends on why this role"],
      avoid: "Starting from school, reading your CV out, or ending without saying why you're here." },
    { c: "intro", t: 60, q: "Walk me through your CV.", why: "Do your moves make sense, and can you explain them?",
      how: "Go in order, one line per role: what you did and what you took from it. Explain each move as a step towards something.",
      hit: ["One sentence per role", "What each role taught you", "Moves framed as moving towards something", "Lands on this role"],
      avoid: "Long detail on old jobs, or sounding negative about any employer." },
    { c: "intro", t: 45, q: "What are your strengths?", why: "Self-awareness, and whether your strengths match the job.",
      how: "Pick two strengths the job advert asks for, and prove each with a quick example.",
      hit: ["Two strengths, not five", "Each matches the advert", "A short real example for each"],
      avoid: "Generic words like hard-working with no proof." },
    { c: "intro", t: 45, q: "What's your biggest weakness?", why: "Honesty and whether you work on yourself.",
      how: "A real but manageable weakness, what you're doing about it, and a sign it's improving.",
      hit: ["A genuine weakness", "Not core to this job", "What you're doing to improve", "Evidence of progress"],
      avoid: "Fake weaknesses like perfectionism, or one that rules you out of the role." },
    { c: "why", t: 60, q: "Why do you want to work here?", why: "Have you done your research, and do you actually care?",
      how: "Their mission or product in your own words, one specific thing you noticed (a value, a customer, a recent win), and why it matters to you.",
      hit: ["Shows you know what they do", "One specific detail from research", "A personal link", "Uses their language"],
      avoid: "Anything that could be said about any company, or only talking about what you'll get." },
    { c: "why", t: 60, q: "Why this role, and why now?", why: "Is this a considered move or a random application?",
      how: "What you're good at that the role needs, what you want to learn, and why the timing is right.",
      hit: ["Skills that match the role", "What you want to grow into", "A clear reason for timing", "Commitment to the company"],
      avoid: "Sounding like it's a stopgap or a way out of something." },
    { c: "why", t: 45, q: "Where do you see yourself in two or three years?", why: "Ambition, and whether you'll stay.",
      how: "Great at this job first, then growth inside the company, then deeper skills in the field.",
      hit: ["Excelling at this role", "Growth within the company", "Realistic ambition"],
      avoid: "Mentioning your own business, or a different career." },
    { c: "why", t: 60, q: "You're coming from a different field. Why the switch?", why: "Is the move thought through, and will your experience transfer?",
      how: "What you enjoyed about your old work that carries over, what drew you to this field, and what you've done to prepare.",
      hit: ["Moving towards something, not away", "Transferable skills named", "Proof you've invested in the switch"],
      avoid: "Complaining about your old job or apologising for your background." },
    { c: "story", t: 90, q: "Tell me about a time you worked under pressure.", why: "Do you stay calm and deliver when it counts?",
      how: "STAR: Situation, Task, Action, Result. Spend most of the time on what you did.",
      hit: ["Clear stakes and deadline", "Your specific actions", "How you stayed organised", "A concrete result"],
      avoid: "Saying 'we' the whole time, or no result at the end." },
    { c: "story", t: 75, q: "Tell me about a time you dealt with a difficult customer.", why: "Empathy, patience and problem-solving.",
      how: "STAR again. Show you listened first, stayed calm, fixed the actual problem and followed up.",
      hit: ["Listened and acknowledged", "Stayed calm", "Fixed the real issue", "Customer left happier"],
      avoid: "Blaming the customer." },
    { c: "story", t: 60, q: "Tell me about a mistake you made.", why: "Ownership and learning.",
      how: "A real, modest mistake. Own it quickly, explain the fix, then what you changed so it doesn't happen again.",
      hit: ["Owned it", "Fixed it quickly", "What you changed afterwards"],
      avoid: "A mistake that was really someone else's fault, or one with no lesson." },
    { c: "story", t: 75, q: "Tell me about something you improved at quickly.", why: "How fast you learn, which matters most in a new role.",
      how: "Where you started, how you learned (who, what you practised, how you got feedback), and the signs you were improving.",
      hit: ["Clear starting point and timeframe", "Your method", "Outside proof of progress", "How you'd apply it here"],
      avoid: "Saying you're a fast learner without showing it." },
    { c: "story", t: 60, q: "Tell me about a time you took initiative.", why: "Ownership without being told.",
      how: "Something you spotted that nobody asked you to do, what you did about it, and what changed.",
      hit: ["You noticed the problem", "You acted without being asked", "A measurable or visible result"],
      avoid: "Something that was actually part of your normal job." },
    { c: "story", t: 60, q: "Tell me about a time you failed or got rejected.", why: "Resilience.",
      how: "Short on the failure, longer on how you responded and what you did next.",
      hit: ["Honest about the setback", "How you bounced back", "What you did differently"],
      avoid: "Dwelling on it or sounding bitter." },
    { c: "sales", t: 60, q: "Why do you want to work in sales?", why: "Do you understand what the job is, and do you want it?",
      how: "You like people and conversations, you're motivated by clear targets, and you want a path to closing deals.",
      hit: ["Enjoys talking to people", "Motivated by targets", "Understands rejection is part of it", "Wants to grow into an AE"],
      avoid: "Only talking about money." },
    { c: "sales", t: 60, q: "How do you handle rejection?", why: "SDRs hear no most of the day.",
      how: "A no is information, not a verdict. Give a real example of keeping going and what you adjusted.",
      hit: ["Doesn't take it personally", "Learns from each no", "A real example", "Keeps volume up"],
      avoid: "Claiming it never bothers you." },
    { c: "sales", t: 90, q: "Sell me this pen.", why: "Do you ask questions before pitching?",
      how: "Don't pitch straight away. Ask what they use a pen for and what matters to them, then sell to that need and ask for the sale.",
      hit: ["Asked questions first", "Linked the pen to their need", "Kept it short", "Asked for the sale"],
      avoid: "Listing features without asking anything." },
    { c: "sales", t: 75, q: "How would you research a prospect before reaching out?", why: "Can you personalise outreach?",
      how: "Company news, their role and priorities, LinkedIn posts, tools they use, and one hook for your first line.",
      hit: ["Company and person research", "A specific hook", "Links it to a problem the product solves", "Keeps it quick"],
      avoid: "Spending an hour on one prospect, or no personal angle at all." },
    { c: "sales", t: 60, q: "Write or say a cold opening line to one of our customers.", why: "Can you get attention in seconds?",
      how: "Their problem first, one line of proof, a small clear ask.",
      hit: ["About them, not you", "Specific to their situation", "Short", "Easy next step"],
      avoid: "Starting with 'I hope this finds you well' or the product name." },
    { c: "sales", t: 60, q: "How do you stay organised with lots of prospects?", why: "Volume needs systems.",
      how: "A daily routine, a CRM or tracker, time blocks for calls and emails, and follow-up rules.",
      hit: ["A system or tool", "Daily routine", "Follow-ups never dropped"],
      avoid: "Saying you just remember things." },
    { c: "support", t: 75, q: "A customer is frustrated something hasn't arrived and they're losing money. What do you do?", why: "Ownership and calm.",
      how: "Acknowledge, check the facts, give a clear next step and time, escalate if needed, record it, follow up.",
      hit: ["Empathy first", "Checked the facts", "Clear next step and timeframe", "Logged and followed up"],
      avoid: "Promising things you can't control." },
    { c: "support", t: 60, q: "How do you stay calm when the queue keeps growing?", why: "High-volume roles.",
      how: "Prioritise by urgency, one ticket at a time, quick wins first, ask for help early.",
      hit: ["Prioritising", "Focus on one at a time", "Accuracy kept high", "Knows when to escalate"],
      avoid: "Saying you just work faster." },
    { c: "support", t: 60, q: "Give an example of your attention to detail.", why: "Accuracy-heavy work like onboarding or checks.",
      how: "A task where a small error would have mattered, and how you checked your work.",
      hit: ["Why the detail mattered", "Your checking method", "The result"],
      avoid: "Just saying you're detail-oriented." },
    { c: "tech", t: 75, q: "How have you used AI in your work or projects?", why: "Curiosity and hands-on experience.",
      how: "What you were trying to do, what you actually tried, and what changed in how you work.",
      hit: ["A real goal", "What you tried, including what didn't work", "What you took from it"],
      avoid: "Listing tools without saying what you did with them." },
    { c: "tech", t: 60, q: "How quickly do you pick up new software?", why: "Ramp-up time.",
      how: "A tool you learned recently, how you learned it, and how fast you were using it properly.",
      hit: ["Specific tool", "Your learning method", "Timeframe"],
      avoid: "Claiming you know a tool you don't." },
    { c: "tech", t: 60, q: "Explain our product to me as if I were a customer.", why: "Did you research, and can you simplify?",
      how: "Who it's for, the problem it solves, how it solves it, and why it matters, in plain words.",
      hit: ["Who it's for", "The problem", "How it helps", "No jargon"],
      avoid: "Reading their homepage back." },
    { c: "practical", t: 45, q: "How would you get to the office?", why: "Will commuting be a problem?",
      how: "A clear, confident plan with travel time, and any plan to move closer.",
      hit: ["Specific route and time", "Confident yes", "Any plan to relocate"],
      avoid: "Hesitating or sounding unsure." },
    { c: "practical", t: 30, q: "What are your salary expectations?", why: "Are you in budget?",
      how: "Ask their range first. Then give a number inside it you'd be happy with.",
      hit: ["Asked the range first", "A specific figure", "Calm, no apologising"],
      avoid: "Naming a number with no research, or refusing to answer." },
    { c: "practical", t: 30, q: "When could you start?", why: "Planning.",
      how: "An honest date, including any notice you owe.",
      hit: ["A clear date", "Notice period mentioned"],
      avoid: "Being vague." },
    { c: "practical", t: 30, q: "Are you interviewing anywhere else?", why: "Urgency and interest.",
      how: "Honest and positive: yes, a few, but this one stands out, and say why in a line.",
      hit: ["Honest", "This role is a priority", "One reason why"],
      avoid: "Naming other companies or overplaying offers." },
    { c: "close", t: 60, q: "Do you have any questions for me?", why: "Curiosity and preparation.",
      how: "Ask two or three: what great looks like in three months, a typical day, how people grow, next steps.",
      hit: ["At least two questions", "About the role and team, not perks", "Ask about next steps"],
      avoid: "Saying no, or asking things answered on their website." },
    { c: "close", t: 45, q: "Is there anything else you'd like us to know?", why: "A last chance to land your strongest point.",
      how: "Restate the one reason you'd be great in a sentence, and that you're keen.",
      hit: ["One strong reason", "Clear enthusiasm", "Short"],
      avoid: "Bringing up something new and negative." },
  ];
  Q.forEach((x, i) => { x.id = "q" + i; });

  const SETS = [
    ["screen", "Recruiter screen (8)", () => pick(["intro", "why", "why", "story", "support", "practical", "practical", "close"])],
    ["quick", "Quick 5", () => shuffle(Q).slice(0, 5)],
    ["story", "Behavioural", () => Q.filter((x) => x.c === "story")],
    ["sales", "Sales and SDR", () => Q.filter((x) => x.c === "sales" || x.c === "tech").slice(0, 8)],
    ["weak", "My weak ones", () => Q.filter((x) => (load().rate[x.id] ?? 2) < 2)],
  ];

  const TIPS = [
    ["Answer in STAR", "Situation, Task, Action, Result. Spend most of your time on the action, and always finish with a result."],
    ["Aim for 60 to 90 seconds", "Long answers lose people. Answer, give one example, stop. They'll ask if they want more."],
    ["Mirror the advert", "Read the job advert before every interview and use its words. Every answer should prove one thing it asks for."],
    ["Research three things", "What they sell and to whom, one recent piece of news, and one of their values. Mention one in 'why us'."],
    ["Prepare five stories", "Pressure, difficult customer, mistake, learning fast, initiative. Most behavioural questions fit one of them."],
    ["Never apologise for your background", "Frame every move as a step towards this role. Different experience is an advantage if you explain how it transfers."],
    ["Salary: ask first", "\"Could you share the range for the role?\" Then give a figure inside it."],
    ["On the day", "Test the link and microphone, join five minutes early, have the advert and your CV open, smile when you speak."],
    ["Afterwards", "Send a short thank-you the same day and note what they asked, so the next round is easier."],
  ];

  function pick(cats) {
    const used = new Set();
    return cats.map((c) => { const pool = shuffle(Q.filter((x) => x.c === c && !used.has(x.id))); const x = pool[0]; if (x) used.add(x.id); return x; }).filter(Boolean);
  }
  function shuffle(a) { return a.map((x) => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map((x) => x[1]); }
  function load() {
    try { const d = JSON.parse(localStorage.getItem(KEY) || "{}"); return { notes: d.notes || {}, rate: d.rate || {}, tab: d.tab || "bank", cat: d.cat || "intro", set: d.set || "screen" }; }
    catch { return { notes: {}, rate: {}, tab: "bank", cat: "intro", set: "screen" }; }
  }
  function save(d) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* storage unavailable */ } }
  function say(t) { try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = "en-GB"; u.rate = 0.98; speechSynthesis.speak(u); } catch { /* no speech */ } }
  const fmt = (s) => { const a = Math.abs(s); return (s < 0 ? "+" : "") + Math.floor(a / 60) + ":" + String(a % 60).padStart(2, "0"); };

  let root = null;
  let run = null; // { list, i, res, left, total, tick, phase }

  function mount(el) {
    root = el;
    if (run) clearInterval(run.tick);
    run = null;
    render();
  }

  function render() {
    if (!root) return;
    const d = load();
    const practised = Object.keys(d.rate).length, nailed = Object.values(d.rate).filter((r) => r === 2).length;
    const written = Object.values(d.notes).filter((n) => n && n.trim()).length;
    root.innerHTML = `
      <div class="iv-top">
        <div class="pager iv-tabs">${[["bank", "Question bank"], ["mock", "Mock interview"], ["tips", "How to answer"]].map(([k, l]) =>
          `<button class="btn btn-sm ${d.tab === k ? "sel" : ""}" data-ivtab="${k}">${l}</button>`).join("")}</div>
        <p class="muted small iv-progress">${practised} of ${Q.length} practised · ${nailed} nailed · ${written} answers written</p>
      </div>
      <div class="iv-body">${d.tab === "mock" ? mockView(d) : d.tab === "tips" ? tipsView() : bankView(d)}</div>`;
    wire();
  }

  function bankView(d) {
    const list = Q.filter((x) => x.c === d.cat);
    return `<div class="pager iv-cats">${CATS.map(([k, l]) => `<button class="btn btn-sm ${d.cat === k ? "sel" : ""}" data-ivcat="${k}">${l} <span class="muted small">${Q.filter((x) => x.c === k).length}</span></button>`).join("")}</div>
      <ul class="iv-list">${list.map((x) => {
        const r = d.rate[x.id];
        return `<li class="card iv-q"><details>
          <summary><span class="iv-qt">${esc(x.q)}</span>${r != null ? `<span class="pill ${r === 2 ? "ok" : r === 0 ? "ph" : ""}">${["Redo", "Okay", "Nailed"][r]}</span>` : ""}</summary>
          <p class="iv-why"><strong>What they're testing:</strong> ${esc(x.why)}</p>
          <p><strong>How to answer:</strong> ${esc(x.how)}</p>
          <p class="iv-sub">A strong answer covers</p><ul class="iv-hits">${x.hit.map((h) => `<li>${esc(h)}</li>`).join("")}</ul>
          <p class="iv-avoid"><strong>Avoid:</strong> ${esc(x.avoid)}</p>
          <label class="iv-sub" for="n-${x.id}">My answer (saved on this device only)</label>
          <textarea id="n-${x.id}" data-note="${x.id}" rows="4" placeholder="Write your answer in your own words, then say it out loud.">${esc(d.notes[x.id] || "")}</textarea>
          <div class="btn-row"><button class="btn btn-sm" data-solo="${x.id}">Practise this one</button><span class="muted small">Aim for about ${x.t >= 60 ? x.t / 60 + " min" : x.t + " sec"}</span></div>
        </details></li>`;
      }).join("")}</ul>`;
  }

  function tipsView() {
    return `<div class="iv-tips">${TIPS.map(([h, p]) => `<div class="card"><h3>${esc(h)}</h3><p>${esc(p)}</p></div>`).join("")}</div>`;
  }

  function mockView(d) {
    if (!run) {
      return `<div class="card iv-call">
        <p class="iv-sub">Pick a set</p>
        <div class="pager">${SETS.map(([k, l]) => `<button class="btn btn-sm ${d.set === k ? "sel" : ""}" data-ivset="${k}">${l}</button>`).join("")}</div>
        <h3 class="iv-big">Treat it like the real thing.</h3>
        <p class="muted">Each question is read aloud, then a timer runs while you answer out loud. Afterwards, tick what you covered and rate yourself.</p>
        <button class="btn primary" id="iv-start">Start</button></div>`;
    }
    const x = run.list[run.i];
    if (run.phase === "done") {
      const good = run.res.filter((r) => r.r === 2).length;
      return `<div class="card iv-call"><h3 class="iv-big">${good} of ${run.res.length} nailed.</h3>
        <ul class="iv-sum">${run.res.map((r) => `<li>${esc(r.q)} <span class="pill ${r.r === 2 ? "ok" : r.r === 0 ? "ph" : ""}">${["Redo", "Okay", "Nailed"][r.r]}</span> <span class="muted small">${r.ticks}/${r.of} points</span></li>`).join("")}</ul>
        <div class="btn-row"><button class="btn primary" id="iv-again">Run again</button><button class="btn" id="iv-end">Back to sets</button></div></div>`;
    }
    const head = `<p class="muted small">Question ${run.i + 1} of ${run.list.length}</p><h3 class="iv-big">${esc(x.q)}</h3>`;
    if (run.phase === "ask") {
      return `<div class="card iv-call">${head}
        <div class="iv-row"><button class="btn primary" id="iv-done">I've answered</button><button class="btn" id="iv-hear">Hear it again</button>
        <div class="iv-ring" id="iv-ring"><svg viewBox="0 0 74 74"><circle cx="37" cy="37" r="32"/><circle class="p" id="iv-rp" cx="37" cy="37" r="32"/></svg><span id="iv-rt"></span></div></div>
        <p class="muted small">Aim for about ${x.t >= 60 ? x.t / 60 + " min" : x.t + " sec"}. The ring turns orange if you run long.</p>
        <details class="iv-hint"><summary>Stuck? See how to answer</summary><p>${esc(x.how)}</p></details></div>`;
    }
    const used = run.total - run.left;
    const note = d.notes[x.id];
    return `<div class="card iv-call">${head}
      <p>You spoke for <strong>${fmt(used)}</strong>${used > run.total + 15 ? ", a bit long, tighten it" : used < run.total * 0.35 ? ", quite short, add an example" : ""}.</p>
      <p class="iv-sub">Did you cover these?</p>
      ${x.hit.map((h, k) => `<label class="iv-check"><input type="checkbox" data-k="${k}"> ${esc(h)}</label>`).join("")}
      <p class="iv-tip"><strong>How to answer:</strong> ${esc(x.how)} <br><strong>Avoid:</strong> ${esc(x.avoid)}</p>
      ${note ? `<details class="iv-hint"><summary>Your written answer</summary><p>${esc(note)}</p></details>` : ""}
      <div class="btn-row"><span class="muted small">How did it feel?</span><button class="btn btn-sm" data-ivr="2">Nailed it</button><button class="btn btn-sm" data-ivr="1">Okay</button><button class="btn btn-sm" data-ivr="0">Redo later</button></div></div>`;
  }

  function startRun(list) {
    if (!list.length) { alert0(); return; }
    run = { list, i: 0, res: [], phase: "ask" };
    ask();
  }
  function alert0() { const d = load(); d.tab = "mock"; save(d); render(); const b = root.querySelector(".iv-call .muted"); if (b) b.textContent = "Nothing in that set yet. Rate some answers as Okay or Redo first."; }
  function ask() {
    const x = run.list[run.i];
    run.phase = "ask"; run.left = run.total = x.t;
    clearInterval(run.tick);
    render(); say(x.q); paint();
    run.tick = setInterval(() => { run.left--; paint(); }, 1000);
  }
  function paint() {
    const t = root && root.querySelector("#iv-rt"); if (!t || !run) return;
    t.textContent = fmt(run.left);
    root.querySelector("#iv-rp").style.strokeDashoffset = run.left < 0 ? 0 : (201 * (1 - run.left / run.total)).toFixed(1);
    root.querySelector("#iv-ring").classList.toggle("over", run.left < 0);
  }

  function wire() {
    root.querySelectorAll("[data-ivtab]").forEach((b) => b.onclick = () => { const d = load(); d.tab = b.dataset.ivtab; save(d); if (run) clearInterval(run.tick); run = null; render(); });
    root.querySelectorAll("[data-ivcat]").forEach((b) => b.onclick = () => { const d = load(); d.cat = b.dataset.ivcat; save(d); render(); });
    root.querySelectorAll("[data-ivset]").forEach((b) => b.onclick = () => { const d = load(); d.set = b.dataset.ivset; save(d); render(); });
    root.querySelectorAll("[data-note]").forEach((t) => t.oninput = () => { const d = load(); d.notes[t.dataset.note] = t.value; save(d); });
    root.querySelectorAll("[data-solo]").forEach((b) => b.onclick = () => { const d = load(); d.tab = "mock"; save(d); startRun(Q.filter((x) => x.id === b.dataset.solo)); });
    const on = (id, f) => { const b = root.querySelector(id); if (b) b.onclick = f; };
    on("#iv-start", () => { const d = load(); const s = SETS.find((x) => x[0] === d.set) || SETS[0]; startRun(s[2]()); });
    on("#iv-hear", () => say(run.list[run.i].q));
    on("#iv-done", () => { clearInterval(run.tick); try { speechSynthesis.cancel(); } catch { /* no speech */ } run.phase = "review"; render(); });
    on("#iv-again", () => startRun(run.list));
    on("#iv-end", () => { run = null; render(); });
    root.querySelectorAll("[data-ivr]").forEach((b) => b.onclick = () => {
      const x = run.list[run.i], r = Number(b.dataset.ivr);
      const ticks = root.querySelectorAll(".iv-check input:checked").length;
      const d = load(); d.rate[x.id] = r; save(d);
      run.res.push({ q: x.q, r, ticks, of: x.hit.length });
      run.i++;
      if (run.i < run.list.length) ask(); else { run.phase = "done"; render(); }
    });
  }

  window.InterviewTrainer = { mount };
})();

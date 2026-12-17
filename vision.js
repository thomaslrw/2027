// A photo strip above the Jobs page. Self-contained; it only
// reads the URL hash and keeps its own state in localStorage.

const U = (id, w = 900) => `https://images.unsplash.com/photo-${id}?w=${w}&q=72&auto=format&fit=crop`;

const BOARD = {
  jobs: [
    { id: "1513635269975-59663e0ac1ad", cap: "London is the next chapter", big: true },
    { id: "1449824913935-59a10b8d2000", cap: "Big-city energy" },
    { id: "1502005229762-cf1b2da7c5d6", cap: "A flat with a staircase" },
    { id: "1506905925346-21bda4d32df4", cap: "Whistler, one day" },
    { id: "1520250497591-112f2f40a3f4", cap: "Trips you can afford" },
  ],
};

const LS = {
  get(k, d) { try { const v = localStorage.getItem("studio-" + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem("studio-" + k, JSON.stringify(v)); } catch {} },
};

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const today = () => new Date().toISOString().slice(0, 10);
const dayOfYear = () => Math.floor((Date.now() - new Date(new Date().getFullYear(), 0, 0)) / 864e5);

let mode = null;

function currentMode() {
  const h = location.hash.replace("#", "");
  if (h.startsWith("inbox")) return null;
  return "jobs";
}

function render() {
  const el = document.getElementById("studio");
  if (!el) return;
  const m = currentMode();
  if (!m) { el.hidden = true; return; }
  el.hidden = false;
  mode = m;
  el.className = "studio " + m;
  el.innerHTML = strip(m);
}

function strip(m) {
  return `<div class="strip">${BOARD[m].map((t, i) => `
    <figure class="tile" style="--r:${((i * 37) % 5) - 2}deg"><img loading="lazy" src="${U(t.id, 600)}" alt=""></figure>`).join("")}</div>`;
}

function init() {
  render();
  window.addEventListener("hashchange", () => { if (currentMode() !== mode) render(); });
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
else init();

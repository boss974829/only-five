const ext = globalThis.browser ?? globalThis.chrome;
if (window.top === window) {

const CSS = `
  :host { all: initial; }
  * { box-sizing: border-box; }
  button, input { font: inherit; color: inherit; }
  button { cursor: pointer; }
  .shell, .chip {
    font-family: "Segoe UI", system-ui, sans-serif;
    color: #f3efe6;
    background: #12110e;
  }
  .shell {
    position: fixed;
    z-index: 1;
    overflow: auto;
    pointer-events: auto;
    border-color: #3a342c;
  }
  .shell[data-mode="home"] { top: 56px; left: 0; right: 0; bottom: 0; }
  .shell[data-mode="watch"] {
    top: 56px; right: 0; bottom: 0; width: min(402px, 100vw);
    border-left: 1px solid #3a342c;
  }
  .bar, .slots, .finder, .status { padding: 14px 16px 0; }
  .bar { display: flex; align-items: center; gap: 10px; }
  .mark { width: 28px; height: 28px; flex: none; }
  .brand { font-family: Georgia, "Times New Roman", serif; font-size: 22px; line-height: 1; }
  .sub { margin-top: 3px; color: #8a8175; font-size: 12px; }
  .grow { flex: 1; }
  .ghost, .add, .chip {
    border: 1px solid #3a342c;
    background: transparent;
    border-radius: 999px;
    min-height: 36px;
  }
  .ghost { padding: 0 12px; color: #c4bbae; }
  .slots { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 8px; }
  .slot, .slot-btn {
    height: 72px; border-radius: 14px; border: 1px solid #3a342c; background: #1c1a16;
    display: flex; flex-direction: column; align-items: center; justify-content: center; position: relative;
  }
  .slot-btn { border-style: dashed; color: #8a8175; width: 100%; }
  .slot-btn strong { font-family: Georgia, serif; font-size: 18px; font-weight: 500; }
  .slot p { margin: 4px 0 0; width: 100%; padding: 0 4px; text-align: center; font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .x {
    position: absolute; top: 4px; right: 4px; width: 22px; height: 22px; border: 0; border-radius: 999px;
    background: #26231d; color: #c4bbae;
  }
  .avatar { width: 28px; height: 28px; border-radius: 999px; overflow: hidden; background: #26231d; display: inline-grid; place-items: center; flex: none; }
  .avatar img { width: 100%; height: 100%; object-fit: cover; }
  .avatar .letter { display: none; color: #e8a04a; font-family: Georgia, serif; }
  .avatar img.dead { display: none; }
  .avatar img.dead + .letter, .avatar .letter:only-child { display: grid; }
  .finder label { display: block; position: relative; }
  .finder input {
    width: 100%; height: 42px; border-radius: 14px; border: 1px solid #3a342c; background: #1c1a16;
    padding: 0 12px; outline: none;
  }
  .finder input:focus { border-color: #e8a04a; }
  .locked { color: #c4bbae; font-size: 13px; background: #1c1a16; border: 1px solid #3a342c; border-radius: 14px; padding: 12px; }
  .results { margin-top: 8px; border: 1px solid #3a342c; border-radius: 14px; overflow: hidden; background: #1c1a16; }
  .row { display: flex; gap: 10px; align-items: center; padding: 8px; border-bottom: 1px solid #3a342c; }
  .row:last-child { border-bottom: 0; }
  .row .meta { min-width: 0; flex: 1; }
  .row strong, .card strong { display: block; font-weight: 600; }
  .row span, .card em { color: #8a8175; font-style: normal; font-size: 12px; }
  .add { background: #e8a04a; color: #1a140c; border: 0; padding: 0 12px; font-weight: 600; }
  .add:disabled { opacity: 0.45; }
  .status { color: #8a8175; font-size: 13px; }
  .grid { display: grid; gap: 12px; padding: 14px 16px 40px; }
  .shell[data-mode="home"] .grid { grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); }
  .card { display: block; text-decoration: none; color: inherit; background: #1c1a16; border: 1px solid #3a342c; border-radius: 16px; overflow: hidden; }
  .thumb { position: relative; aspect-ratio: 16/9; background: #26231d; }
  .thumb img { width: 100%; height: 100%; object-fit: cover; }
  .time { position: absolute; right: 8px; bottom: 8px; background: rgb(18 17 14 / 90%); border-radius: 6px; padding: 2px 6px; font-size: 12px; }
  .card .body { display: flex; gap: 8px; padding: 10px; }
  .card strong { line-height: 1.35; }
  .card em { display: block; margin-top: 4px; }
  .chip {
    position: fixed; right: 16px; bottom: 16px; z-index: 2; pointer-events: auto;
    padding: 0 14px; background: #e8a04a; color: #1a140c; border: 0; font-weight: 600;
  }
  @media (max-width: 800px) {
    .shell[data-mode="watch"] { top: auto; left: 0; width: 100%; height: 48vh; border-left: 0; border-top: 1px solid #3a342c; }
  }
`;

const host = document.createElement("div");
host.id = "onlyfive-host";
host.style.cssText = "position:fixed;inset:0;z-index:1900;pointer-events:none;";
const shadow = host.attachShadow({ mode: "open" });
shadow.innerHTML = `<style>${CSS}</style><div id="app"></div>`;
document.documentElement.appendChild(host);
shadow.addEventListener("keydown", (event) => event.stopPropagation());

const app = shadow.getElementById("app");
let state = { channels: [], paused: false };
let videos = [];
let missed = [];
let results = [];
let query = "";
let searching = false;
let searchError = "";
let feedError = "";
let loading = false;
let built = "";
let loadedKey = "";
let searchTimer = 0;

function esc(value) {
  return String(value)
    .replaceAll("&", "\u0026amp;")
    .replaceAll("<", "\u0026lt;")
    .replaceAll(">", "\u0026gt;")
    .replaceAll('"', "\u0026quot;")
    .replaceAll("'", "\u0026#39;");
}

function detectMode() {
  const path = location.pathname;
  if (path === "/watch") return "watch";
  if (path === "/" || path === "/feed/subscriptions") return "home";
  return "off";
}

function avatar(src, name, size) {
  const letter = esc((name || "?").trim().charAt(0).toUpperCase() || "?");
  const style = size ? ` style="width:${size}px;height:${size}px"` : "";
  if (!src || !src.startsWith("https://")) return `<span class="avatar"${style}><span class="letter">${letter}</span></span>`;
  return `<span class="avatar"${style}><img src="${esc(src)}" alt="" onerror="this.classList.add('dead')"><span class="letter">${letter}</span></span>`;
}

function mark() {
  return `<svg class="mark" viewBox="0 0 16 16" aria-hidden="true"><rect width="16" height="16" rx="3" fill="#26231d"/><g fill="#e8a04a"><rect x="1" y="5" width="2" height="6" rx="0.4"/><rect x="4" y="5" width="2" height="6" rx="0.4"/><rect x="7" y="5" width="2" height="6" rx="0.4"/><rect x="10" y="5" width="2" height="6" rx="0.4"/><rect x="13" y="5" width="2" height="6" rx="0.4"/></g></svg>`;
}

function paint() {
  const mode = detectMode();
  if (mode === "off") {
    host.hidden = true;
    built = "";
    return;
  }
  host.hidden = false;
  if (state.paused) {
    if (built !== "paused") {
      built = "paused";
      app.innerHTML = `<button class="chip" data-action="resume" type="button">Only Five</button>`;
    }
    return;
  }
  if (built !== mode) {
    built = mode;
    app.innerHTML = `<section class="shell" data-mode="${mode}">
      <div class="bar">${mark()}<div class="grow"><div class="brand">Only Five</div><div class="sub" id="count"></div></div><button class="ghost" type="button" data-action="pause">Show YouTube</button></div>
      <div class="slots" id="slots"></div>
      <div class="finder" id="finder"></div>
      <div class="status" id="status"></div>
      <div class="grid" id="feed"></div>
    </section>`;
  }
  const count = shadow.getElementById("count");
  if (count) count.textContent = `${state.channels.length} of 5 · long videos only`;
  paintSlots();
  paintFinder();
  paintStatus();
  paintFeed();
}

function paintSlots() {
  const root = shadow.getElementById("slots");
  if (!root) return;
  root.innerHTML = Array.from({ length: 5 }, (_, index) => {
    const channel = state.channels[index];
    if (!channel) return `<button class="slot-btn" type="button" data-action="focus-search"><strong>${index + 1}</strong></button>`;
    return `<div class="slot">${avatar(channel.avatar, channel.title)}<p>${esc(channel.title)}</p><button class="x" type="button" data-action="remove" data-id="${esc(channel.id)}" aria-label="Remove ${esc(channel.title)}">×</button></div>`;
  }).join("");
}

function paintFinder() {
  const root = shadow.getElementById("finder");
  if (!root) return;
  if (state.channels.length >= 5) {
    root.innerHTML = `<p class="locked">Five locked. Remove a channel to swap one.</p>`;
    return;
  }
  const input = shadow.getElementById("q");
  const focused = input && shadow.activeElement === input;
  const caret = focused ? input.selectionStart : null;
  if (!input) {
    root.innerHTML = `<label><input id="q" type="search" placeholder="Search a name, @handle, or channel link" autocomplete="off"></label><div id="results"></div>`;
  }
  const box = shadow.getElementById("results");
  if (!box) return;
  if (searching) box.innerHTML = `<p class="status">Looking on YouTube</p>`;
  else if (searchError) box.innerHTML = `<p class="status">${esc(searchError)}</p>`;
  else if (results.length) {
    box.innerHTML = `<div class="results">${results
      .map((channel) => {
        const owned = state.channels.some((item) => item.id === channel.id);
        return `<div class="row">${avatar(channel.avatar, channel.title, 36)}<div class="meta"><strong>${esc(channel.title)}</strong><span>${esc([channel.handle, channel.subscribers].filter(Boolean).join(" · "))}</span></div><button class="add" type="button" data-action="add" data-id="${esc(channel.id)}" ${owned ? "disabled" : ""}>${owned ? "Added" : "Add"}</button></div>`;
      })
      .join("")}</div>`;
  } else box.innerHTML = "";
  const next = shadow.getElementById("q");
  if (next && query !== next.value) next.value = query;
  if (focused && next) {
    next.focus();
    if (caret !== null) next.setSelectionRange(caret, caret);
  }
}

function paintStatus() {
  const root = shadow.getElementById("status");
  if (!root) return;
  if (!state.channels.length) {
    root.textContent = "Pick five channels. Home and Up next will ignore everything else.";
    return;
  }
  if (feedError) {
    root.textContent = feedError;
    return;
  }
  if (loading && !videos.length) {
    root.textContent = "Gathering the latest uploads.";
    return;
  }
  root.textContent = missed.length ? `Could not load ${missed.join(", ")}.` : "";
}

function paintFeed() {
  const root = shadow.getElementById("feed");
  if (!root) return;
  const current = new URLSearchParams(location.search).get("v");
  const list = videos.filter((video) => video.id !== current);
  root.innerHTML = list
    .map((video) => {
      const meta = [video.channelTitle, video.views, video.published].filter(Boolean).join(" · ");
      return `<a class="card" href="/watch?v=${esc(video.id)}"><div class="thumb"><img src="${esc(video.thumbnail)}" alt="">${video.duration ? `<span class="time">${esc(video.duration)}</span>` : ""}</div><div class="body">${avatar(video.avatar, video.channelTitle)}<div><strong>${esc(video.title)}</strong><em>${esc(meta)}</em></div></div></a>`;
    })
    .join("");
}

async function loadState() {
  const next = await ext.runtime.sendMessage({ type: "getState" });
  if (next && !next.error) state = { channels: next.channels || [], paused: Boolean(next.paused) };
}

async function ensureFeed() {
  const key = state.channels.map((channel) => channel.id).join(",");
  if (!key) {
    videos = [];
    missed = [];
    loadedKey = "";
    return;
  }
  if (key === loadedKey) return;
  loading = true;
  feedError = "";
  paint();
  const result = await ext.runtime.sendMessage({ type: "feed" });
  loading = false;
  if (!result || result.error) {
    feedError = result?.error || "Could not load videos.";
    videos = [];
  } else {
    videos = result.videos || [];
    missed = result.missed || [];
    loadedKey = key;
  }
}

async function cycle() {
  if (detectMode() === "off") {
    paint();
    return;
  }
  await ensureFeed();
  paint();
}

shadow.addEventListener("input", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLInputElement) || target.id !== "q") return;
  query = target.value;
  window.clearTimeout(searchTimer);
  const trimmed = query.trim();
  if (trimmed.length < 2) {
    results = [];
    searchError = "";
    searching = false;
    paintFinder();
    return;
  }
  searching = true;
  paintFinder();
  searchTimer = window.setTimeout(async () => {
    const result = await ext.runtime.sendMessage({ type: "search", query: trimmed });
    if (query.trim() !== trimmed) return;
    searching = false;
    if (!result || result.error) {
      results = [];
      searchError = result?.error || "Search failed.";
    } else {
      results = result.channels || [];
      searchError = results.length ? "" : "No channels found.";
    }
    paintFinder();
  }, 280);
});

shadow.addEventListener("click", async (event) => {
  const origin = event.target instanceof Element ? event.target : event.target?.parentElement;
  const target = origin instanceof Element ? origin.closest("[data-action]") : null;
  if (!target) return;
  const action = target.getAttribute("data-action");
  if (action === "pause") {
    state.paused = true;
    built = "";
    await ext.runtime.sendMessage({ type: "setPaused", paused: true });
    paint();
    return;
  }
  if (action === "resume") {
    state.paused = false;
    built = "";
    await ext.runtime.sendMessage({ type: "setPaused", paused: false });
    await cycle();
    return;
  }
  if (action === "focus-search") {
    shadow.getElementById("q")?.focus();
    return;
  }
  if (action === "remove") {
    const id = target.getAttribute("data-id");
    const channels = state.channels.filter((channel) => channel.id !== id);
    const saved = await ext.runtime.sendMessage({ type: "setChannels", channels });
    if (saved?.channels) state.channels = saved.channels;
    loadedKey = "";
    results = [];
    await cycle();
    return;
  }
  if (action === "add") {
    const id = target.getAttribute("data-id");
    const channel = results.find((item) => item.id === id);
    if (!channel || state.channels.some((item) => item.id === channel.id) || state.channels.length >= 5) return;
    const saved = await ext.runtime.sendMessage({ type: "setChannels", channels: [...state.channels, channel] });
    if (saved?.channels) state.channels = saved.channels;
    query = "";
    results = [];
    loadedKey = "";
    await cycle();
  }
});

document.addEventListener("yt-navigate-finish", () => void cycle());
window.addEventListener("popstate", () => void cycle());
ext.storage?.onChanged.addListener((changes, area) => {
  if (area !== "local" || !changes.channels || !Array.isArray(changes.channels.newValue)) return;
  const next = changes.channels.newValue;
  const nextKey = next.map((channel) => channel.id).join(",");
  const currentKey = state.channels.map((channel) => channel.id).join(",");
  if (nextKey === currentKey) return;
  state.channels = next;
  loadedKey = "";
  void cycle();
});

loadState().then(cycle);
}

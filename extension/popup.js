const ext = globalThis.browser ?? globalThis.chrome;
const slots = document.querySelector("#slots");
const count = document.querySelector("#count");
const results = document.querySelector("#results");
const note = document.querySelector("#note");
const query = document.querySelector("#q");
const search = document.querySelector("#search");
let channels = [];
let found = [];
let timer = 0;

function esc(value) {
  return String(value)
    .replaceAll("&", "\u0026amp;")
    .replaceAll("<", "\u0026lt;")
    .replaceAll(">", "\u0026gt;")
    .replaceAll('"', "\u0026quot;")
    .replaceAll("'", "\u0026#39;");
}

function avatar(src, name) {
  const letter = esc((name || "?").trim().charAt(0).toUpperCase() || "?");
  if (!src || !src.startsWith("https://")) return `<span class="letter">${letter}</span>`;
  return `<img class="avatar" src="${esc(src)}" alt="">`;
}

function paintSlots() {
  count.textContent = `${channels.length} of 5`;
  slots.innerHTML = Array.from({ length: 5 }, (_, index) => {
    const channel = channels[index];
    if (!channel) return `<li><div class="empty">${index + 1}</div></li>`;
    return `<li><div class="slot">${avatar(channel.avatar, channel.title)}<p>${esc(channel.title)}</p><button class="x" type="button" data-id="${esc(channel.id)}" aria-label="Remove ${esc(channel.title)}">×</button></div></li>`;
  }).join("");
  query.disabled = channels.length >= 5;
  query.placeholder = channels.length >= 5 ? "Five locked" : "Search a name, @handle, or link";
}

function paintResults() {
  results.innerHTML = found
    .map((channel) => {
      const owned = channels.some((item) => item.id === channel.id);
      return `<li>${avatar(channel.avatar, channel.title)}<div class="who"><strong>${esc(channel.title)}</strong><div class="meta">${esc([channel.handle, channel.subscribers].filter(Boolean).join(" · "))}</div></div><button type="button" data-add="${esc(channel.id)}" ${owned || channels.length >= 5 ? "disabled" : ""}>${owned ? "Added" : "Add"}</button></li>`;
    })
    .join("");
}

async function reload() {
  const state = await ext.runtime.sendMessage({ type: "getState" });
  channels = state?.channels || [];
  paintSlots();
}

search.addEventListener("submit", (event) => event.preventDefault());

query.addEventListener("input", () => {
  window.clearTimeout(timer);
  const value = query.value.trim();
  if (value.length < 2 || channels.length >= 5) {
    found = [];
    note.textContent = "";
    paintResults();
    return;
  }
  note.textContent = "Looking on YouTube";
  timer = window.setTimeout(async () => {
    const response = await ext.runtime.sendMessage({ type: "search", query: value });
    if (query.value.trim() !== value) return;
    if (response?.error) {
      found = [];
      note.textContent = response.error;
    } else {
      found = response.channels || [];
      note.textContent = found.length ? "" : "No channels found.";
    }
    paintResults();
  }, 280);
});

results.addEventListener("click", async (event) => {
  const origin = event.target instanceof Element ? event.target : event.target?.parentElement;
  const button = origin instanceof Element ? origin.closest("[data-add]") : null;
  if (!button) return;
  const channel = found.find((item) => item.id === button.getAttribute("data-add"));
  if (!channel) return;
  const saved = await ext.runtime.sendMessage({ type: "setChannels", channels: [...channels, channel] });
  if (saved?.error) {
    note.textContent = saved.error;
    return;
  }
  channels = saved.channels || channels;
  query.value = "";
  found = [];
  note.textContent = channels.length === 5 ? "Five locked." : "";
  paintSlots();
  paintResults();
});

slots.addEventListener("click", async (event) => {
  const origin = event.target instanceof Element ? event.target : event.target?.parentElement;
  const button = origin instanceof Element ? origin.closest("[data-id]") : null;
  if (!button) return;
  const next = channels.filter((channel) => channel.id !== button.getAttribute("data-id"));
  const saved = await ext.runtime.sendMessage({ type: "setChannels", channels: next });
  channels = saved?.channels || next;
  paintSlots();
  paintResults();
});

async function importPayload(payload) {
  const saved = await ext.runtime.sendMessage({ type: "import", payload });
  if (saved?.error) {
    note.textContent = saved.error;
    return;
  }
  channels = saved.channels || [];
  found = [];
  note.textContent = `Imported ${channels.length}.`;
  paintSlots();
  paintResults();
}

document.querySelector("#import-paste").addEventListener("click", () => {
  const raw = document.querySelector("#paste").value.trim();
  if (!raw) {
    note.textContent = "Paste a setup first.";
    return;
  }
  try {
    void importPayload(JSON.parse(raw));
  } catch {
    note.textContent = "That paste is not valid JSON.";
  }
});

document.querySelector("#file").addEventListener("change", async (event) => {
  const file = event.target.files?.[0];
  event.target.value = "";
  if (!file) return;
  try {
    await importPayload(JSON.parse(await file.text()));
  } catch {
    note.textContent = "That file is not an Only Five setup.";
  }
});

reload();

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const CLIENT = { clientName: "WEB", clientVersion: "2.20241219.01.00", hl: "en", gl: "US" };
const searchCache = new Map();
const feedCache = new Map();

function isRecord(value) {
  return typeof value === "object" && value !== null;
}

function walk(value, visit) {
  if (Array.isArray(value)) {
    for (const item of value) walk(item, visit);
    return;
  }
  if (!isRecord(value)) return;
  visit(value);
  for (const key of Object.keys(value)) walk(value[key], visit);
}

function textOf(value) {
  if (!isRecord(value)) return "";
  if (typeof value.simpleText === "string") return value.simpleText;
  if (typeof value.content === "string") return value.content;
  if (!Array.isArray(value.runs)) return "";
  return value.runs.map((run) => (isRecord(run) && typeof run.text === "string" ? run.text : "")).join("");
}

function absUrl(value) {
  if (!value) return "";
  if (value.startsWith("//")) return `https:${value}`;
  if (value.startsWith("http://")) return `https://${value.slice(7)}`;
  return value.startsWith("https://") ? value : "";
}

function decodeXml(value) {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/\u0026amp;/g, "&")
    .replace(/\u0026lt;/g, "<")
    .replace(/\u0026gt;/g, ">")
    .replace(/\u0026quot;/g, '"')
    .replace(/\u0026#39;/g, "'");
}

function ageHours(text) {
  const lowered = String(text || "").toLowerCase();
  if (!lowered) return 1e7;
  if (lowered.includes("just now")) return 0.05;
  const match = lowered.match(/(\d+)\s*(minute|hour|day|week|month|year)/);
  if (!match) return 1e7;
  const amount = Number(match[1]);
  const hours = { minute: 1 / 60, hour: 1, day: 24, week: 168, month: 720, year: 8760 };
  return amount * (hours[match[2]] ?? 1);
}

function safeHttps(value) {
  if (typeof value !== "string" || !value.startsWith("https://")) return "";
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : "";
  } catch {
    return "";
  }
}

function asChannel(value) {
  if (!isRecord(value) || typeof value.id !== "string" || !/^UC[\w-]{22}$/.test(value.id)) return null;
  if (typeof value.title !== "string" || !value.title.trim()) return null;
  return {
    id: value.id,
    title: value.title.trim().slice(0, 120),
    handle: typeof value.handle === "string" ? value.handle.trim().slice(0, 80) : "",
    subscribers: typeof value.subscribers === "string" ? value.subscribers.trim().slice(0, 40) : "",
    avatar: safeHttps(value.avatar),
    description: typeof value.description === "string" ? value.description.trim().slice(0, 220) : "",
  };
}

function normalizeChannels(value) {
  const list = Array.isArray(value) ? value : isRecord(value) && Array.isArray(value.channels) ? value.channels : [];
  const out = [];
  const seen = new Set();
  for (const item of list) {
    const channel = asChannel(item);
    if (!channel || seen.has(channel.id)) continue;
    seen.add(channel.id);
    out.push(channel);
    if (out.length === 5) break;
  }
  return out;
}

function pickHandleAndSubs(a, b) {
  const values = [a, b].map((item) => item.trim()).filter(Boolean);
  return {
    handle: values.find((item) => item.startsWith("@")) ?? "",
    subscribers: values.find((item) => /subscriber/i.test(item)) ?? "",
  };
}

async function yt(path, body) {
  const response = await fetch(`https://www.youtube.com/youtubei/v1/${path}?prettyPrint=false`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: "https://www.youtube.com",
      "user-agent": UA,
      "accept-language": "en",
    },
    body: JSON.stringify({ context: { client: CLIENT }, ...body }),
    signal: AbortSignal.timeout(14000),
  });
  if (!response.ok) throw new Error("YouTube refused the request. Try again in a moment.");
  return response.json();
}

function channelsFromSearch(data) {
  const found = [];
  const seen = new Set();
  walk(data, (record) => {
    const renderer = record.channelRenderer;
    if (!isRecord(renderer) || typeof renderer.channelId !== "string" || seen.has(renderer.channelId)) return;
    if (!/^UC[\w-]{22}$/.test(renderer.channelId)) return;
    seen.add(renderer.channelId);
    const thumbs = isRecord(renderer.thumbnail) ? renderer.thumbnail.thumbnails : null;
    const last = Array.isArray(thumbs) ? thumbs.at(-1) : null;
    const named = pickHandleAndSubs(textOf(renderer.subscriberCountText), textOf(renderer.videoCountText));
    const browse = isRecord(renderer.navigationEndpoint) ? renderer.navigationEndpoint.browseEndpoint : null;
    const canon = isRecord(browse) && typeof browse.canonicalBaseUrl === "string" ? browse.canonicalBaseUrl : "";
    found.push({
      id: renderer.channelId,
      title: textOf(renderer.title) || "Channel",
      handle: named.handle || (canon.startsWith("/@") ? canon.slice(1) : ""),
      subscribers: named.subscribers,
      avatar: isRecord(last) && typeof last.url === "string" ? absUrl(last.url) : "",
      description: textOf(renderer.descriptionSnippet).replace(/\s+/g, " ").trim().slice(0, 220),
    });
  });
  return found.slice(0, 6);
}

function classifyQuery(input) {
  const query = input.trim();
  if (/^UC[\w-]{22}$/.test(query)) return { kind: "page", url: `https://www.youtube.com/channel/${query}` };
  if (/^@[\w.-]{2,}$/.test(query)) return { kind: "page", url: `https://www.youtube.com/${query}` };
  let url = null;
  try {
    url = new URL(query.startsWith("http") ? query : `https://${query}`);
  } catch {
    url = null;
  }
  if (!url || !/(^|\.)youtube\.com$|(^|\.)youtu\.be$/.test(url.hostname)) return { kind: "search" };
  const path = url.pathname;
  if (url.hostname.endsWith("youtu.be") || path === "/watch" || path.startsWith("/shorts/") || path.startsWith("/live/")) {
    return { kind: "video" };
  }
  if (path.startsWith("/channel/") || path.startsWith("/@") || path.startsWith("/c/") || path.startsWith("/user/")) {
    return { kind: "page", url: `https://www.youtube.com${path}` };
  }
  return { kind: "search" };
}

function channelFromHtml(html, pageUrl) {
  const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1] ?? "";
  const id = canonical.match(/\/channel\/(UC[\w-]{22})/)?.[1];
  if (!id) throw new Error("That page is not a YouTube channel.");
  const title = decodeXml(html.match(/<meta property="og:title" content="([^"]*)"/)?.[1] ?? "Channel");
  const avatar = absUrl(html.match(/<meta property="og:image" content="([^"]+)"/)?.[1] ?? "");
  const description = decodeXml(html.match(/<meta property="og:description" content="([^"]*)"/)?.[1] ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 220);
  const vanity = html.match(/"vanityChannelUrl":"https?:\/\/(?:www\.)?youtube\.com\/(@[\w.-]+)"/)?.[1] ?? "";
  let handle = vanity;
  if (!handle && pageUrl.includes("/@")) handle = pageUrl.slice(pageUrl.indexOf("/@") + 1).split(/[/?#]/)[0];
  const subscribers = html.match(/(\d[\d.]*[KMB]?)\s+subscribers/i)?.[0] ?? "";
  return {
    id,
    title,
    handle: handle.startsWith("@") ? handle : handle ? `@${handle}` : "",
    subscribers,
    avatar,
    description,
  };
}

async function resolvePage(url) {
  const response = await fetch(url, {
    headers: { "user-agent": UA, "accept-language": "en" },
    signal: AbortSignal.timeout(14000),
    redirect: "follow",
  });
  if (!response.ok) throw new Error("Could not open that channel.");
  return channelFromHtml(await response.text(), url);
}

async function findChannelsOnYouTube(query) {
  const key = query.trim().toLowerCase();
  const cached = searchCache.get(key);
  if (cached && Date.now() - cached.at < 5 * 60 * 1000) return cached.channels;
  const classified = classifyQuery(query);
  if (classified.kind === "video") throw new Error("That link is a video. Paste a channel link or an @handle.");
  const channels =
    classified.kind === "page" && classified.url
      ? [await resolvePage(classified.url)]
      : channelsFromSearch(await yt("search", { query: query.trim(), params: "EgIQAg%3D%3D" }));
  searchCache.set(key, { at: Date.now(), channels });
  return channels;
}

function videosFromBrowse(data, channel) {
  const videos = [];
  const seen = new Set();
  walk(data, (record) => {
    const lockup = record.lockupViewModel;
    if (!isRecord(lockup) || lockup.contentType !== "LOCKUP_CONTENT_TYPE_VIDEO") return;
    if (typeof lockup.contentId !== "string" || seen.has(lockup.contentId)) return;
    const meta = isRecord(lockup.metadata) ? lockup.metadata.lockupMetadataViewModel : null;
    const title = isRecord(meta) && isRecord(meta.title) && typeof meta.title.content === "string" ? meta.title.content : "";
    if (!title) return;
    const parts = [];
    const contentMeta = isRecord(meta) && isRecord(meta.metadata) ? meta.metadata.contentMetadataViewModel : null;
    const rows = isRecord(contentMeta) && Array.isArray(contentMeta.metadataRows) ? contentMeta.metadataRows : [];
    for (const row of rows) {
      if (!isRecord(row) || !Array.isArray(row.metadataParts)) continue;
      for (const part of row.metadataParts) {
        if (isRecord(part) && isRecord(part.text) && typeof part.text.content === "string") parts.push(part.text.content);
      }
    }
    const imageDump = JSON.stringify(lockup.contentImage ?? {});
    seen.add(lockup.contentId);
    videos.push({
      id: lockup.contentId,
      title,
      channelId: channel.id,
      channelTitle: channel.title,
      handle: channel.handle,
      avatar: channel.avatar,
      thumbnail: `https://i.ytimg.com/vi/${lockup.contentId}/hqdefault.jpg`,
      duration: imageDump.match(/"text":"(\d+:\d+(?::\d+)?|LIVE|PREMIERE)"/)?.[1] ?? "",
      views: parts.find((part) => /view/i.test(part)) ?? "",
      published: parts.find((part) => /ago|just now|stream|premier/i.test(part) && !/view/i.test(part)) ?? "",
      ageHours: ageHours(parts.find((part) => /ago|just now|stream|premier/i.test(part) && !/view/i.test(part)) ?? ""),
    });
  });
  return videos.sort((a, b) => a.ageHours - b.ageHours).slice(0, 12);
}

function videosFromRss(xml, channel) {
  const videos = [];
  for (const entry of xml.split("<entry>").slice(1)) {
    const href = entry.match(/rel="alternate" href="([^"]+)"/)?.[1] ?? "";
    if (href.includes("/shorts/")) continue;
    const id = entry.match(/<yt:videoId>([^<]+)<\/yt:videoId>/)?.[1];
    const title = decodeXml(entry.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? "").trim();
    if (!id || !title) continue;
    const publishedAt = entry.match(/<published>([^<]+)<\/published>/)?.[1] ?? "";
    const viewsRaw = entry.match(/<media:statistics views="(\d+)"/)?.[1];
    const stamp = Date.parse(publishedAt);
    videos.push({
      id,
      title,
      channelId: channel.id,
      channelTitle: channel.title,
      handle: channel.handle,
      avatar: channel.avatar,
      thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      duration: "",
      views: viewsRaw ? `${Number(viewsRaw).toLocaleString("en")} views` : "",
      published: publishedAt ? new Date(stamp).toLocaleDateString("en", { month: "short", day: "numeric" }) : "",
      ageHours: Number.isFinite(stamp) ? Math.max(0, (Date.now() - stamp) / 36e5) : 1e7,
    });
  }
  return videos.slice(0, 12);
}

async function loadChannelVideos(channel) {
  try {
    const videos = videosFromBrowse(await yt("browse", { browseId: channel.id, params: "EgZ2aWRlb3PyBgQKAjoA" }), channel);
    if (videos.length) return videos;
  } catch {
    // RSS covers a browse-shape change.
  }
  const response = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${channel.id}`, {
    headers: { "user-agent": UA },
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error("feed");
  return videosFromRss(await response.text(), channel);
}

async function loadFeedForChannels(channels, fresh = false) {
  const key = channels.map((channel) => channel.id).sort().join(",");
  const cached = feedCache.get(key);
  if (!fresh && cached && Date.now() - cached.at < 10 * 60 * 1000) return cached.result;
  const settled = await Promise.allSettled(channels.map((channel) => loadChannelVideos(channel)));
  const videos = [];
  const missed = [];
  settled.forEach((item, index) => {
    if (item.status === "fulfilled") videos.push(...item.value);
    else missed.push(channels[index].title);
  });
  const result = { videos, missed };
  if (videos.length) feedCache.set(key, { at: Date.now(), result });
  return result;
}

globalThis.OnlyFiveCore = { findChannelsOnYouTube, loadFeedForChannels, normalizeChannels };

const ext = globalThis.browser;
if (ext?.runtime?.onMessage && ext.storage?.local) {
  async function readState() {
    const stored = await ext.storage.local.get({ channels: [], paused: false });
    return { channels: normalizeChannels(stored.channels), paused: Boolean(stored.paused) };
  }

  ext.runtime.onMessage.addListener((message) => {
    const run = async () => {
      if (!isRecord(message) || typeof message.type !== "string") return { error: "Bad request" };
      if (message.type === "getState") return readState();
      if (message.type === "search") {
        const query = typeof message.query === "string" ? message.query.trim() : "";
        if (query.length < 2) return { error: "Type a channel name, @handle, or link." };
        return { channels: await findChannelsOnYouTube(query) };
      }
      if (message.type === "feed") {
        const state = await readState();
        if (!state.channels.length) return { videos: [], missed: [] };
        return loadFeedForChannels(state.channels, Boolean(message.fresh));
      }
      if (message.type === "setChannels") {
        const channels = normalizeChannels(message.channels);
        feedCache.clear();
        await ext.storage.local.set({ channels });
        return { channels };
      }
      if (message.type === "import") {
        const channels = normalizeChannels(message.payload);
        if (!channels.length) return { error: "No channels in that setup." };
        feedCache.clear();
        await ext.storage.local.set({ channels });
        return { channels };
      }
      if (message.type === "setPaused") {
        const paused = Boolean(message.paused);
        await ext.storage.local.set({ paused });
        return { paused };
      }
      return { error: "Unknown request" };
    };
    return run().catch((error) => ({ error: error instanceof Error ? error.message : "Something went wrong." }));
  });
}

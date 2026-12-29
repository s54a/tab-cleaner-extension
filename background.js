const DEFAULTS = {
  patterns: "*://*.youtube.com/watch*\n*://*.youtube.com/shorts/*",
  excludePatterns: "*://music.youtube.com/*",
  intervalMinutes: 30,
  cleanOnStartup: true,
  skipPlaying: true,
  skipActive: true,
};
const ALARM = "tab-cleaner";
const MAX_SAVED_TABS = 500;
const MAX_SESSIONS = 100;

function sanitizeMalformedPatterns(patternsText = "") {
  const lines = String(patternsText).split("\n");
  const cleaned = lines.filter((line) => !/^\*:\/\/https?:\/\//i.test(line.trim()));
  return {
    text: cleaned.join("\n"),
    changed: cleaned.length !== lines.length,
  };
}

async function getSettings() {
  const merged = { ...DEFAULTS, ...(await chrome.storage.sync.get(DEFAULTS)) };
  const cleaned = sanitizeMalformedPatterns(merged.patterns);
  if (cleaned.changed) {
    merged.patterns = cleaned.text;
    await chrome.storage.sync.set({ patterns: cleaned.text });
  }
  return merged;
}

// "*" matches anything. A pattern without "*" matches as a plain substring.
function toMatcher(pattern) {
  if (!pattern.includes("*")) return (url) => url.includes(pattern);
  const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
  const re = new RegExp("^" + escaped + "$", "i");
  return (url) => re.test(url);
}

function compileRules(patternsText = "", excludePatternsText = "") {
  const include = [];
  const exclude = [];

  for (const raw of String(patternsText).split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    if (line.startsWith("!")) {
      const rule = line.slice(1).trim();
      if (rule) exclude.push(toMatcher(rule));
    } else {
      include.push(toMatcher(line));
    }
  }

  for (const raw of String(excludePatternsText).split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    exclude.push(toMatcher(line));
  }

  return { include, exclude };
}

function makeId(ts) {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${ts}-${Math.random().toString(36).slice(2, 10)}`;
}

function trimSessions(sessions) {
  const sorted = [...sessions]
    .filter((s) => s && Array.isArray(s.tabs) && s.tabs.length > 0)
    .sort((a, b) => (b.closedAt || 0) - (a.closedAt || 0));

  const kept = [];
  let totalTabs = 0;

  for (const session of sorted) {
    if (kept.length >= MAX_SESSIONS) break;
    const remaining = MAX_SAVED_TABS - totalTabs;
    if (remaining <= 0) break;

    if (session.tabs.length <= remaining) {
      kept.push(session);
      totalTabs += session.tabs.length;
    } else if (kept.length === 0) {
      kept.push({ ...session, tabs: session.tabs.slice(0, remaining) });
      totalTabs += remaining;
      break;
    } else {
      break;
    }
  }

  return kept;
}

// One-time migration from the legacy flat `saved` array to grouped `sessions`.
async function migrateLegacySaved() {
  const { saved, sessions = [] } = await chrome.storage.local.get(["saved", "sessions"]);
  if (!Array.isArray(saved) || saved.length === 0) {
    if (saved !== undefined) await chrome.storage.local.remove("saved");
    return Array.isArray(sessions) ? sessions : [];
  }

  const groups = new Map();
  for (const item of saved) {
    if (!item || !item.url) continue;
    const closedAt = Number(item.closedAt) || Date.now();
    const reason = item.reason || "manual";
    const key = `${closedAt}|${reason}`;
    if (!groups.has(key)) {
      groups.set(key, {
        id: makeId(closedAt),
        closedAt,
        reason,
        tabs: [],
      });
    }
    groups.get(key).tabs.push({
      url: item.url,
      title: item.title || item.url,
      favIconUrl: item.favIconUrl || "",
    });
  }

  const merged = trimSessions([...(Array.isArray(sessions) ? sessions : []), ...groups.values()]);
  await chrome.storage.local.set({ sessions: merged });
  await chrome.storage.local.remove("saved");
  return merged;
}

async function clean(reason = "manual") {
  const s = await getSettings();
  const { include, exclude } = compileRules(s.patterns, s.excludePatterns);
  if (!include.length) return { closed: 0, sessionId: null };

  const tabs = await chrome.tabs.query({});
  let activeIds = new Set();
  if (s.skipActive) {
    const active = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    activeIds = new Set(active.map((t) => t.id));
  }

  const toClose = tabs.filter((t) => {
    const url = t.url || t.pendingUrl || "";
    if (!url || t.pinned) return false;
    if (s.skipPlaying && t.audible) return false;
    if (activeIds.has(t.id)) return false;
    if (exclude.some((m) => m(url))) return false;
    return include.some((m) => m(url));
  });
  if (!toClose.length) return { closed: 0, sessionId: null };

  const now = Date.now();
  const sessions = await migrateLegacySaved();
  const session = {
    id: makeId(now),
    closedAt: now,
    reason,
    tabs: toClose.map((t) => ({
      url: t.url || t.pendingUrl,
      title: t.title || t.url || t.pendingUrl,
      favIconUrl: t.favIconUrl || "",
    })),
  };

  await chrome.storage.local.set({ sessions: trimSessions([session, ...sessions]) });
  await chrome.tabs.remove(toClose.map((t) => t.id));
  return { closed: toClose.length, sessionId: session.id };
}

async function openDashboardTab() {
  const url = chrome.runtime.getURL("popup.html");
  const existing = await chrome.tabs.query({ url });
  if (existing.length > 0) {
    const tab = existing[0];
    await chrome.tabs.update(tab.id, { active: true });
    if (tab.windowId !== undefined) {
      await chrome.windows.update(tab.windowId, { focused: true });
    }
    return;
  }
  await chrome.tabs.create({ url });
}

async function scheduleAlarm() {
  const { intervalMinutes } = await getSettings();
  await chrome.alarms.clear(ALARM);
  const mins = Number(intervalMinutes);
  if (mins > 0) chrome.alarms.create(ALARM, { periodInMinutes: Math.max(1, mins) });
}

chrome.action.onClicked.addListener(openDashboardTab);

chrome.runtime.onInstalled.addListener(async () => {
  await scheduleAlarm();
  await migrateLegacySaved();
});

chrome.runtime.onStartup.addListener(async () => {
  await scheduleAlarm();
  await migrateLegacySaved();
  const { cleanOnStartup } = await getSettings();
  // Give session restore a few seconds to reopen tabs before cleaning.
  if (cleanOnStartup) setTimeout(() => clean("startup"), 5000);
});

chrome.alarms.onAlarm.addListener((a) => {
  if (a.name === ALARM) clean("timer");
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "sync" && changes.intervalMinutes) scheduleAlarm();
});

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg?.type === "clean-now") {
    clean("manual").then(reply);
    return true;
  }
  if (msg?.type === "migrate-sessions") {
    migrateLegacySaved().then((sessions) => reply({ sessions }));
    return true;
  }
});

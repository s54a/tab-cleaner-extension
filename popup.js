const DEFAULTS = {
  patterns: "*://*.youtube.com/watch*\n*://*.youtube.com/shorts/*",
  excludePatterns: "*://music.youtube.com/*",
  intervalMinutes: 30,
  cleanOnStartup: true,
  skipPlaying: true,
  skipActive: true,
};

const $ = (id) => document.getElementById(id);

const SVG_NS = "http://www.w3.org/2000/svg";
const expandedIds = new Set();
let hasInitializedExpand = false;
let currentSessions = [];
let toastTimer = null;
let savedSnapshot = "";

const MONOGRAM_COLORS = [
  "#c4302b", "#2f6f4e", "#3b5998", "#8b5a2b",
  "#5a4b81", "#2c6e7a", "#b3472d", "#4e5d6c",
];

function makeSvg(paths, viewBox = "0 0 16 16") {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", viewBox);
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.6");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  for (const d of paths) {
    const p = document.createElementNS(SVG_NS, "path");
    p.setAttribute("d", d);
    svg.append(p);
  }
  return svg;
}

function showToast(msg) {
  const el = $("toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2400);
}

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

function getFormSettings() {
  return {
    patterns: $("patterns").value,
    excludePatterns: $("excludePatterns").value,
    intervalMinutes: Math.max(0, parseInt($("interval").value, 10) || 0),
    cleanOnStartup: $("startup").checked,
    skipPlaying: $("playing").checked,
    skipActive: $("active").checked,
  };
}

function updateRuleMeta() {
  const s = getFormSettings();
  const { include, exclude } = compileRules(s.patterns, s.excludePatterns);
  $("patternCount").textContent = `${include.length}`;
  $("excludeCount").textContent = `${exclude.length}`;

  // Warn immediately if a sample YouTube Music watch URL would be closed.
  const ytmUrl = "https://music.youtube.com/watch?v=example";
  const wouldCloseYtm = include.some((m) => m(ytmUrl)) && !exclude.some((m) => m(ytmUrl));
  $("ytmWarning").hidden = !wouldCloseYtm;
}

function updateTimerStat() {
  const mins = Math.max(0, parseInt($("interval").value, 10) || 0);
  $("statTimer").textContent = mins > 0 ? `${mins}m cycle` : "timer off";
}

async function previewOpenMatches() {
  const el = $("matchPreview");
  const s = getFormSettings();
  const { include, exclude } = compileRules(s.patterns, s.excludePatterns);
  if (!include.length) {
    el.textContent = "No active close rules";
    el.classList.remove("has-matches");
    return;
  }
  try {
    const tabs = await chrome.tabs.query({});
    let activeIds = new Set();
    if (s.skipActive) {
      const active = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      activeIds = new Set(active.map((t) => t.id));
    }
    const matched = tabs.filter((t) => {
      const url = t.url || t.pendingUrl || "";
      if (!url || t.pinned) return false;
      if (s.skipPlaying && t.audible) return false;
      if (activeIds.has(t.id)) return false;
      if (exclude.some((m) => m(url))) return false;
      return include.some((m) => m(url));
    });
    if (matched.length === 0) {
      el.textContent = "0 open tabs match right now";
      el.classList.remove("has-matches");
    } else {
      el.textContent = `${matched.length} open ${matched.length === 1 ? "tab matches" : "tabs match"} right now`;
      el.classList.add("has-matches");
    }
  } catch {
    el.textContent = "";
  }
}

function updateDirtyState() {
  updateRuleMeta();
  updateTimerStat();
  const isDirty = savedSnapshot !== "" && JSON.stringify(getFormSettings()) !== savedSnapshot;
  $("dirtyBadge").hidden = !isDirty;
  previewOpenMatches();
}

const faviconMemoryCache = new Map();

function sanitizeMalformedPatterns(patternsText = "") {
  const lines = String(patternsText).split("\n");
  const cleaned = lines.filter((line) => !/^\*:\/\/https?:\/\//i.test(line.trim()));
  return {
    text: cleaned.join("\n"),
    changed: cleaned.length !== lines.length,
  };
}

async function loadSettings() {
  const s = { ...DEFAULTS, ...(await chrome.storage.sync.get(DEFAULTS)) };
  const cleaned = sanitizeMalformedPatterns(s.patterns);
  if (cleaned.changed) {
    s.patterns = cleaned.text;
    await chrome.storage.sync.set({ patterns: cleaned.text });
  }
  $("patterns").value = s.patterns;
  $("excludePatterns").value = s.excludePatterns;
  $("interval").value = s.intervalMinutes;
  $("startup").checked = Boolean(s.cleanOnStartup);
  $("playing").checked = Boolean(s.skipPlaying);
  $("active").checked = Boolean(s.skipActive);
  savedSnapshot = JSON.stringify(getFormSettings());
  $("dirtyBadge").hidden = true;
  updateRuleMeta();
  updateTimerStat();
  previewOpenMatches();
}

async function saveSettings(silent = false) {
  const settings = getFormSettings();
  await chrome.storage.sync.set(settings);
  savedSnapshot = JSON.stringify(settings);
  $("dirtyBadge").hidden = true;
  updateRuleMeta();
  updateTimerStat();
  previewOpenMatches();
  if (!silent) showToast("Rules saved");
}

function fmtDate(ts) {
  const d = new Date(ts);
  const now = new Date();
  const sameYear = d.getFullYear() === now.getFullYear();
  return d.toLocaleDateString([], {
    month: "short",
    day: "numeric",
    ...(sameYear ? {} : { year: "numeric" }),
  }) + ", " + d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function fmtRelative(ts) {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return "just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  return `${Math.floor(diffDay / 30)}mo ago`;
}

function formatDisplayUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    const host = u.hostname.replace(/^www\./, "");
    const path = u.pathname + u.search;
    return host + (path === "/" ? "" : path);
  } catch {
    return rawUrl;
  }
}

function getDomain(rawUrl) {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./i, "");
  } catch {
    return "";
  }
}

function makeMonogram(rawUrl) {
  const domain = getDomain(rawUrl);
  let hash = 0;
  for (let i = 0; i < domain.length; i++) hash = (hash * 31 + domain.charCodeAt(i)) | 0;
  const span = document.createElement("span");
  span.className = "monogram";
  span.style.background = MONOGRAM_COLORS[Math.abs(hash) % MONOGRAM_COLORS.length];
  span.textContent = (domain[0] || "?").toUpperCase();
  return span;
}

function isSafeFaviconUrl(url) {
  return typeof url === "string" && (
    url.startsWith("https://") ||
    url.startsWith("http://") ||
    url.startsWith("data:image/")
  );
}

// Same domain-based favicon strategy as MultiSearch's EngineIcon:
// saved favIconUrl -> Google S2 -> DuckDuckGo ip3 -> colored monogram fallback.
function buildFavicon(tab) {
  const wrap = document.createElement("span");
  wrap.className = "fav";

  const domain = getDomain(tab.url);
  const sources = [];
  if (isSafeFaviconUrl(tab.favIconUrl)) sources.push(tab.favIconUrl);
  if (domain) {
    sources.push(`https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`);
    sources.push(`https://icons.duckduckgo.com/ip3/${encodeURIComponent(domain)}.ico`);
  }

  if (!sources.length) {
    wrap.append(makeMonogram(tab.url));
    return wrap;
  }

  const cached = domain ? faviconMemoryCache.get(domain) : "";
  if (cached) {
    const img = document.createElement("img");
    img.alt = "";
    img.loading = "lazy";
    img.decoding = "async";
    img.src = cached;
    img.addEventListener("error", () => {
      faviconMemoryCache.delete(domain);
      wrap.replaceChildren(makeMonogram(tab.url));
    });
    wrap.append(img);
    return wrap;
  }

  let idx = 0;
  const img = document.createElement("img");
  img.alt = "";
  img.loading = "lazy";
  img.decoding = "async";
  img.src = sources[idx];
  img.addEventListener("load", () => {
    if (domain) faviconMemoryCache.set(domain, img.currentSrc || img.src);
  });
  img.addEventListener("error", () => {
    idx += 1;
    if (idx < sources.length) {
      img.src = sources[idx];
    } else {
      wrap.replaceChildren(makeMonogram(tab.url));
    }
  });
  wrap.append(img);
  return wrap;
}

async function fetchSessions() {
  const { saved, sessions = [] } = await chrome.storage.local.get(["saved", "sessions"]);
  if (Array.isArray(saved) && saved.length > 0) {
    try {
      const res = await chrome.runtime.sendMessage({ type: "migrate-sessions" });
      if (Array.isArray(res?.sessions)) return res.sessions;
    } catch {
      // Fallback migration below.
    }
    const groups = new Map();
    for (const item of saved) {
      if (!item || !item.url) continue;
      const closedAt = Number(item.closedAt) || Date.now();
      const reason = item.reason || "manual";
      const key = `${closedAt}|${reason}`;
      if (!groups.has(key)) {
        groups.set(key, {
          id: `${closedAt}-${Math.random().toString(36).slice(2, 10)}`,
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
    const merged = [...(Array.isArray(sessions) ? sessions : []), ...groups.values()]
      .sort((a, b) => (b.closedAt || 0) - (a.closedAt || 0));
    await chrome.storage.local.set({ sessions: merged });
    await chrome.storage.local.remove("saved");
    return merged;
  }

  return Array.isArray(sessions)
    ? [...sessions]
        .filter((s) => s && Array.isArray(s.tabs) && s.tabs.length > 0)
        .sort((a, b) => (b.closedAt || 0) - (a.closedAt || 0))
    : [];
}

async function restoreTabs(tabs, label) {
  let count = 0;
  for (const item of tabs) {
    if (!item?.url) continue;
    await chrome.tabs.create({ url: item.url, active: false });
    count += 1;
  }
  showToast(`Restored ${count} ${count === 1 ? "tab" : "tabs"}${label ? ` · ${label}` : ""}`);
}

async function removeSession(sessionId) {
  const next = currentSessions.filter((s) => s.id !== sessionId);
  expandedIds.delete(sessionId);
  await chrome.storage.local.set({ sessions: next });
  showToast("Session removed");
}

async function removeTabFromSession(sessionId, tabIndex) {
  const next = [];
  for (const s of currentSessions) {
    if (s.id !== sessionId) {
      next.push(s);
      continue;
    }
    const tabs = s.tabs.filter((_, idx) => idx !== tabIndex);
    if (tabs.length > 0) {
      next.push({ ...s, tabs });
    } else {
      expandedIds.delete(sessionId);
    }
  }
  await chrome.storage.local.set({ sessions: next });
}

function updateStats(sessions) {
  const totalTabs = sessions.reduce((sum, s) => sum + s.tabs.length, 0);
  $("statSessions").textContent = String(sessions.length);
  $("statTabs").textContent = String(totalTabs);
  const hasData = sessions.length > 0;
  $("restoreAll").disabled = !hasData;
  $("export").disabled = !hasData;
  $("clear").disabled = !hasData;
}

function updateToggleAllButton(visibleSessions) {
  const btn = $("toggleAll");
  if (!visibleSessions.length) {
    btn.hidden = true;
    return;
  }
  btn.hidden = false;
  const allExpanded = visibleSessions.every((s) => expandedIds.has(s.id));
  btn.textContent = allExpanded ? "Collapse all" : "Expand all";
}

function getVisibleSessions() {
  const q = $("search").value.trim().toLowerCase();
  const visible = [];
  for (const session of currentSessions) {
    const indexedTabs = session.tabs.map((tab, originalIndex) => ({ tab, originalIndex }));
    if (!q) {
      visible.push({ session, tabs: indexedTabs });
      continue;
    }
    const matched = indexedTabs.filter(({ tab }) =>
      (tab.title || "").toLowerCase().includes(q) ||
      (tab.url || "").toLowerCase().includes(q)
    );
    if (matched.length > 0) visible.push({ session, tabs: matched });
  }
  return visible;
}

function buildEmptyState(title, message, actionLabel, onAction) {
  const box = document.createElement("div");
  box.className = "empty";
  const h3 = document.createElement("h3");
  h3.textContent = title;
  const p = document.createElement("p");
  p.textContent = message;
  box.append(h3, p);
  if (actionLabel && onAction) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn btn-restore";
    btn.textContent = actionLabel;
    btn.addEventListener("click", onAction);
    box.append(btn);
  }
  return box;
}

function buildSessionBlock(session, filteredTabs, isSearching) {
  const isOpen = isSearching || expandedIds.has(session.id);

  const block = document.createElement("section");
  block.className = "session" + (isOpen ? " open" : "");
  block.dataset.sessionId = session.id;

  const head = document.createElement("div");
  head.className = "session-head";

  const toggleBtn = document.createElement("button");
  toggleBtn.type = "button";
  toggleBtn.className = "session-toggle";
  toggleBtn.setAttribute("aria-expanded", String(isOpen));

  const caret = makeSvg(["M6 3.5l4.5 4.5L6 12.5"]);
  caret.classList.add("caret");

  const date = document.createElement("span");
  date.className = "session-date";
  date.textContent = fmtDate(session.closedAt);

  const age = document.createElement("span");
  age.className = "session-age";
  age.textContent = fmtRelative(session.closedAt);

  const tag = document.createElement("span");
  const r = session.reason === "startup" ? "startup" : session.reason === "timer" ? "timer" : "manual";
  tag.className = `tag tag-${r}`;
  tag.textContent = r;

  const count = document.createElement("span");
  count.className = "session-count";
  count.textContent = isSearching && filteredTabs.length !== session.tabs.length
    ? `${filteredTabs.length}/${session.tabs.length}`
    : `${session.tabs.length} ${session.tabs.length === 1 ? "tab" : "tabs"}`;

  toggleBtn.append(caret, date, age, tag, count);

  toggleBtn.addEventListener("click", () => {
    if (isSearching) return;
    const nowOpen = !expandedIds.has(session.id);
    if (nowOpen) expandedIds.add(session.id);
    else expandedIds.delete(session.id);
    block.classList.toggle("open", nowOpen);
    toggleBtn.setAttribute("aria-expanded", String(nowOpen));
    updateToggleAllButton(getVisibleSessions().map((v) => v.session));
  });

  const ops = document.createElement("div");
  ops.className = "session-ops";

  const restoreBtn = document.createElement("button");
  restoreBtn.type = "button";
  restoreBtn.className = "btn btn-restore";
  restoreBtn.textContent = isSearching && filteredTabs.length !== session.tabs.length
    ? `Restore ${filteredTabs.length}`
    : "Restore";
  restoreBtn.title = "Reopen all tabs in this session in the background";
  restoreBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    restoreTabs(filteredTabs.map((entry) => entry.tab), fmtDate(session.closedAt));
  });

  const delBtn = document.createElement("button");
  delBtn.type = "button";
  delBtn.className = "icon-action";
  delBtn.title = "Remove session";
  delBtn.setAttribute("aria-label", "Remove session");
  delBtn.append(makeSvg(["M2.5 4h11", "M6 4V2.5h4V4", "M12.5 4l-.6 9.5H4.1L3.5 4"]));
  delBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    if (!confirm(`Remove this session (${session.tabs.length} ${session.tabs.length === 1 ? "tab" : "tabs"})?`)) return;
    removeSession(session.id);
  });

  ops.append(restoreBtn, delBtn);
  head.append(toggleBtn, ops);

  const ul = document.createElement("ul");
  ul.className = "session-rows";

  for (const { tab, originalIndex } of filteredTabs) {
    const li = document.createElement("li");
    li.className = "tab-item";

    const a = document.createElement("a");
    a.className = "tab-link";
    a.href = tab.url;
    a.title = tab.url;
    a.addEventListener("click", (e) => {
      e.preventDefault();
      chrome.tabs.create({ url: tab.url });
    });

    const title = document.createElement("span");
    title.className = "tab-title";
    title.textContent = tab.title || tab.url;

    const url = document.createElement("span");
    url.className = "tab-url";
    url.textContent = formatDisplayUrl(tab.url);

    a.append(buildFavicon(tab), title, url);

    const removeTabBtn = document.createElement("button");
    removeTabBtn.type = "button";
    removeTabBtn.className = "icon-action";
    removeTabBtn.title = "Remove tab";
    removeTabBtn.setAttribute("aria-label", `Remove ${tab.title || tab.url}`);
    removeTabBtn.append(makeSvg(["M4 4l8 8", "M12 4l-8 8"]));
    removeTabBtn.addEventListener("click", () => removeTabFromSession(session.id, originalIndex));

    li.append(a, removeTabBtn);
    ul.append(li);
  }

  block.append(head, ul);
  return block;
}

function renderSessions() {
  const container = $("sessions");
  container.replaceChildren();
  updateStats(currentSessions);

  if (!currentSessions.length) {
    updateToggleAllButton([]);
    container.append(
      buildEmptyState(
        "Archive is empty",
        "Tabs closed by your rules will appear here grouped by session."
      )
    );
    return;
  }

  const query = $("search").value.trim();
  const visible = getVisibleSessions();
  updateToggleAllButton(query ? [] : visible.map((v) => v.session));

  if (!visible.length) {
    container.append(
      buildEmptyState(
        "No matching tabs",
        `Nothing matched "${query}".`,
        "Clear filter",
        () => {
          $("search").value = "";
          renderSessions();
        }
      )
    );
    return;
  }

  const frag = document.createDocumentFragment();
  for (const { session, tabs } of visible) {
    frag.append(buildSessionBlock(session, tabs, Boolean(query)));
  }
  container.append(frag);
}

async function refreshSessions(expandNewest = false) {
  const prevIds = new Set(currentSessions.map((s) => s.id));
  currentSessions = await fetchSessions();

  if (!hasInitializedExpand && currentSessions.length > 0) {
    expandedIds.add(currentSessions[0].id);
    hasInitializedExpand = true;
  } else if (expandNewest) {
    for (const s of currentSessions) {
      if (!prevIds.has(s.id)) expandedIds.add(s.id);
    }
  }

  const validIds = new Set(currentSessions.map((s) => s.id));
  for (const id of [...expandedIds]) {
    if (!validIds.has(id)) expandedIds.delete(id);
  }

  renderSessions();
}

// Bindings
["patterns", "excludePatterns", "interval"].forEach((id) => $(id).addEventListener("input", updateDirtyState));
["startup", "playing", "active"].forEach((id) => $(id).addEventListener("change", updateDirtyState));

$("save").addEventListener("click", () => saveSettings(false));

$("cleanNow").addEventListener("click", async () => {
  const btn = $("cleanNow");
  btn.disabled = true;
  try {
    await saveSettings(true);
    const res = await chrome.runtime.sendMessage({ type: "clean-now" });
    const closed = res?.closed ?? 0;
    if (res?.sessionId) expandedIds.add(res.sessionId);
    showToast(closed > 0 ? `Closed ${closed} ${closed === 1 ? "tab" : "tabs"}` : "No matching tabs to close");
    await refreshSessions(true);
    previewOpenMatches();
  } finally {
    btn.disabled = false;
  }
});

$("search").addEventListener("input", renderSessions);

$("toggleAll").addEventListener("click", () => {
  const visible = getVisibleSessions().map((v) => v.session);
  const allExpanded = visible.every((s) => expandedIds.has(s.id));
  if (allExpanded) visible.forEach((s) => expandedIds.delete(s.id));
  else visible.forEach((s) => expandedIds.add(s.id));
  renderSessions();
});

$("restoreAll").addEventListener("click", async () => {
  const allTabs = currentSessions.flatMap((s) => s.tabs);
  if (!allTabs.length) return;
  if (allTabs.length >= 15 && !confirm(`Open all ${allTabs.length} tabs across ${currentSessions.length} sessions?`)) {
    return;
  }
  await restoreTabs(allTabs, "");
});

$("export").addEventListener("click", () => {
  const data = currentSessions.map((s) => ({
    ...s,
    closedAt: new Date(s.closedAt).toISOString(),
  }));
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `tab-cleaner-sessions-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast(`Exported ${data.length} ${data.length === 1 ? "session" : "sessions"}`);
});

$("clear").addEventListener("click", async () => {
  if (!confirm("Clear all saved sessions?")) return;
  expandedIds.clear();
  await chrome.storage.local.set({ sessions: [] });
  showToast("Cleared archive");
});

document.addEventListener("keydown", (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
    e.preventDefault();
    saveSettings(false);
    return;
  }
  const tag = document.activeElement?.tagName;
  const typing = tag === "INPUT" || tag === "TEXTAREA";
  if (e.key === "/" && !typing) {
    e.preventDefault();
    $("search").focus();
  } else if (e.key === "Escape" && document.activeElement === $("search")) {
    $("search").value = "";
    $("search").blur();
    renderSessions();
  }
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && (changes.sessions || changes.saved)) {
    refreshSessions(true);
  }
  if (area === "sync") {
    loadSettings();
  }
});

if (chrome?.tabs?.onCreated) chrome.tabs.onCreated.addListener(previewOpenMatches);
if (chrome?.tabs?.onRemoved) chrome.tabs.onRemoved.addListener(previewOpenMatches);
if (chrome?.tabs?.onUpdated) chrome.tabs.onUpdated.addListener(previewOpenMatches);

loadSettings();
refreshSessions();

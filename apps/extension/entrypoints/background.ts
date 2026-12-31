import {
  type CleanReason,
  type CleanSession,
  findDuplicateTabs,
  isPaused,
  makeId,
  PAUSED_INDEFINITELY,
  trimSessions,
} from "@tab-cleaner/core";
import { compileRules, isUrlProtected, matchUrl } from "@tab-cleaner/rules";

import { storage } from "@/lib/browser-storage";

const ALARM_NAME = "tab-cleaner";
const PAUSE_ALARM = "tab-cleaner-unpause";
const DASHBOARD_PATH = "/dashboard.html";

interface RestoreMessage {
  type: "restore-tabs";
  tabs: Array<{ url: string }>;
  asGroup?: boolean;
  groupTitle?: string;
}

interface BackgroundMessage {
  type: "clean-now" | "close-duplicates" | "migrate-sessions" | "update-badge" | "open-dashboard";
}

function getDashboardUrl(): string {
  return browser.runtime.getURL(DASHBOARD_PATH);
}

async function getMatchingTabs() {
  const settings = await storage.getSettings();
  const rules = compileRules(settings.patterns, settings.excludePatterns);
  if (rules.include.length === 0) {
    return { settings, matched: [] as Browser.tabs.Tab[] };
  }

  const tabs = await browser.tabs.query({});
  let activeIds = new Set<number>();
  if (settings.skipActive) {
    const active = await browser.tabs.query({ active: true, lastFocusedWindow: true });
    activeIds = new Set(active.map((t) => t.id).filter((id): id is number => id !== undefined));
  }

  const matched = tabs.filter((tab) => {
    const url = tab.url || tab.pendingUrl || "";
    if (!url || tab.id === undefined || tab.pinned) return false;
    if (settings.skipPlaying && tab.audible) return false;
    if (activeIds.has(tab.id)) return false;
    if (isUrlProtected(url, settings.protectedUrls)) return false;
    return matchUrl(url, rules).action === "close";
  });

  return { settings, matched };
}

function getActionApi() {
  const api = browser as unknown as {
    action?: typeof browser.action;
    browserAction?: typeof browser.action;
  };
  return api.action ?? api.browserAction;
}

async function updateBadge(): Promise<void> {
  try {
    const actionApi = getActionApi();
    if (!actionApi) return;
    const { settings, matched } = await getMatchingTabs();
    if (isPaused(settings.pausedUntil)) {
      await actionApi.setBadgeText({ text: "II" });
      await actionApi.setBadgeBackgroundColor({ color: "#78736a" });
      return;
    }

    if (matched.length > 0) {
      await actionApi.setBadgeText({
        text: matched.length > 99 ? "99+" : String(matched.length),
      });
      await actionApi.setBadgeBackgroundColor({ color: "#d44a24" });
    } else {
      await actionApi.setBadgeText({ text: "" });
    }
  } catch {
    // Ignore badge errors on restricted browser states.
  }
}

async function clean(reason: CleanReason = "manual", ignorePause = false) {
  const { settings, matched } = await getMatchingTabs();
  if (!ignorePause && isPaused(settings.pausedUntil)) {
    await updateBadge();
    return { closed: 0, sessionId: null as string | null, paused: true };
  }

  if (matched.length === 0) {
    await updateBadge();
    return { closed: 0, sessionId: null as string | null, paused: false };
  }

  const now = Date.now();
  const existing = await storage.getSessions();
  const session: CleanSession = {
    id: makeId("session", now),
    closedAt: now,
    reason,
    tabs: matched.map((tab) => {
      const url = tab.url || tab.pendingUrl || "";
      return {
        id: makeId("tab", now),
        url,
        title: tab.title || url,
        ...(tab.favIconUrl ? { favIconUrl: tab.favIconUrl } : {}),
      };
    }),
  };

  const trimmed = trimSessions([session, ...existing], {
    maxSavedTabs: settings.maxSavedTabs,
    maxSessions: settings.maxSessions,
    maxAgeDays: settings.maxAgeDays,
  });
  await browser.storage.local.set({ sessions: trimmed });

  const tabIds = matched.map((t) => t.id).filter((id): id is number => id !== undefined);
  if (tabIds.length > 0) {
    await browser.tabs.remove(tabIds);
  }

  await updateBadge();
  return { closed: tabIds.length, sessionId: session.id, paused: false };
}

async function closeDuplicates() {
  const settings = await storage.getSettings();
  const tabs = await browser.tabs.query({});
  let activeIds = new Set<number>();
  if (settings.skipActive) {
    const active = await browser.tabs.query({ active: true, lastFocusedWindow: true });
    activeIds = new Set(active.map((t) => t.id).filter((id): id is number => id !== undefined));
  }

  const candidates = tabs
    .filter((t): t is Browser.tabs.Tab & { id: number } => {
      const url = t.url || t.pendingUrl || "";
      return t.id !== undefined && Boolean(url);
    })
    .map((t) => ({
      ...t,
      url: t.url || t.pendingUrl || "",
    }));

  const duplicates = findDuplicateTabs(candidates, activeIds).filter(
    (tab) => !(settings.skipPlaying && tab.audible),
  );
  if (duplicates.length === 0) {
    return { closed: 0, sessionId: null as string | null };
  }

  const now = Date.now();
  const existing = await storage.getSessions();
  const session: CleanSession = {
    id: makeId("session", now),
    closedAt: now,
    reason: "manual",
    tabs: duplicates.map((tab) => ({
      id: makeId("tab", now),
      url: tab.url,
      title: tab.title || tab.url,
      ...(tab.favIconUrl ? { favIconUrl: tab.favIconUrl } : {}),
    })),
  };

  const trimmed = trimSessions([session, ...existing], {
    maxSavedTabs: settings.maxSavedTabs,
    maxSessions: settings.maxSessions,
    maxAgeDays: settings.maxAgeDays,
  });
  await browser.storage.local.set({ sessions: trimmed });
  await browser.tabs.remove(duplicates.map((d) => d.id));
  await updateBadge();
  return { closed: duplicates.length, sessionId: session.id };
}

async function openDashboardTab(): Promise<void> {
  const url = getDashboardUrl();
  const existing = await browser.tabs.query({ url });
  const first = existing[0];
  if (first?.id !== undefined) {
    await browser.tabs.update(first.id, { active: true });
    if (first.windowId !== undefined) {
      await browser.windows.update(first.windowId, { focused: true });
    }
    return;
  }
  await browser.tabs.create({ url });
}

async function restoreTabs(msg: RestoreMessage): Promise<{ restored: number; grouped: boolean }> {
  const createdIds: number[] = [];
  for (const item of msg.tabs) {
    if (!item?.url) continue;
    const tab = await browser.tabs.create({ url: item.url, active: false });
    if (tab.id !== undefined) createdIds.push(tab.id);
  }

  let grouped = false;
  const tabGroupsApi = (
    browser as unknown as {
      tabGroups?: {
        update: (
          groupId: number,
          props: { title?: string; collapsed?: boolean },
        ) => Promise<unknown>;
      };
    }
  ).tabGroups;
  const tabsWithGroup = browser.tabs as unknown as {
    group?: (opts: { tabIds: number[] }) => Promise<number>;
  };

  if (msg.asGroup && createdIds.length > 0 && typeof tabsWithGroup.group === "function") {
    try {
      const groupId = await tabsWithGroup.group({ tabIds: createdIds });
      if (tabGroupsApi && msg.groupTitle) {
        await tabGroupsApi.update(groupId, { title: msg.groupTitle, collapsed: false });
      }
      grouped = true;
    } catch {
      grouped = false;
    }
  }

  await updateBadge();
  return { restored: createdIds.length, grouped };
}

async function scheduleAlarms(): Promise<void> {
  const settings = await storage.getSettings();
  await browser.alarms.clear(ALARM_NAME);
  await browser.alarms.clear(PAUSE_ALARM);

  const mins = Number(settings.intervalMinutes);
  if (mins > 0) {
    browser.alarms.create(ALARM_NAME, { periodInMinutes: Math.max(1, mins) });
  }

  if (
    typeof settings.pausedUntil === "number" &&
    settings.pausedUntil !== PAUSED_INDEFINITELY &&
    settings.pausedUntil > Date.now()
  ) {
    browser.alarms.create(PAUSE_ALARM, { when: settings.pausedUntil });
  }
}

export default defineBackground(() => {
  const actionApi = getActionApi();
  actionApi?.onClicked.addListener(() => {
    void openDashboardTab();
  });

  browser.runtime.onInstalled.addListener(() => {
    void (async () => {
      await scheduleAlarms();
      await storage.getSessions();
      await updateBadge();
    })();
  });

  browser.runtime.onStartup.addListener(() => {
    void (async () => {
      await scheduleAlarms();
      await storage.getSessions();
      const settings = await storage.getSettings();
      if (settings.cleanOnStartup && !isPaused(settings.pausedUntil)) {
        // Give browser session restore a moment to finish reopening tabs.
        setTimeout(() => {
          void clean("startup");
        }, 5000);
      } else {
        await updateBadge();
      }
    })();
  });

  browser.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === ALARM_NAME) {
      void clean("timer");
    } else if (alarm.name === PAUSE_ALARM) {
      void storage.saveSettings({ pausedUntil: null }).then(updateBadge);
    }
  });

  browser.commands.onCommand.addListener((command) => {
    if (command === "clean-now") {
      void clean("manual", true);
    } else if (command === "open-dashboard") {
      void openDashboardTab();
    }
  });

  browser.storage.onChanged.addListener((changes, area) => {
    if (area === "sync") {
      if (changes.intervalMinutes || changes.pausedUntil) {
        void scheduleAlarms();
      }
      void updateBadge();
    }
  });

  browser.tabs.onCreated.addListener(() => {
    void updateBadge();
  });
  browser.tabs.onRemoved.addListener(() => {
    void updateBadge();
  });
  browser.tabs.onUpdated.addListener((_id, info) => {
    if (info.url || info.audible !== undefined || info.pinned !== undefined) {
      void updateBadge();
    }
  });
  browser.tabs.onActivated.addListener(() => {
    void updateBadge();
  });

  browser.runtime.onMessage.addListener((rawMsg: unknown) => {
    const msg = rawMsg as BackgroundMessage | RestoreMessage | null;
    if (!msg || typeof msg !== "object") return undefined;

    if (msg.type === "clean-now") {
      return clean("manual", true);
    }
    if (msg.type === "close-duplicates") {
      return closeDuplicates();
    }
    if (msg.type === "migrate-sessions") {
      return storage.getSessions().then((sessions) => ({ sessions }));
    }
    if (msg.type === "update-badge") {
      return updateBadge().then(() => ({ ok: true }));
    }
    if (msg.type === "open-dashboard") {
      return openDashboardTab().then(() => ({ ok: true }));
    }
    if (msg.type === "restore-tabs") {
      return restoreTabs(msg);
    }
    return undefined;
  });
});

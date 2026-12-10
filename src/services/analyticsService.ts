import {
  collection,
  doc,
  getDocs,
  increment,
  limit,
  query,
  setDoc,
} from "firebase/firestore";
import { db } from "../lib/firebase";
import { firestoreCache } from "./firestoreCache";
import { handleFirestoreError, OperationType } from "./firebaseService";
import {
  NavTabId,
  SiteAnalyticsSnapshot,
  SiteDailyStats,
  SiteGlobalStats,
} from "../types";

const VISITOR_UID_KEY = "hg_visitor_uid_v1";
const VISITOR_GLOBAL_COUNTED_KEY = "hg_visitor_counted_global_v1";
const VISITOR_DAY_COUNTED_PREFIX = "hg_visitor_counted_day_";
const SESSION_VISIT_COUNTED_KEY = "hg_session_visit_counted_v1";
const SESSION_TABS_VIEWED_KEY = "hg_session_tabs_viewed_v1";
const ANALYTICS_CACHE_KEY = "hg_site_analytics_cache_v1";
const ANALYTICS_LOCAL_MIRROR_KEY = "hg_site_analytics_local_mirror_v1";
const ANALYTICS_CACHE_TTL = 90 * 1000;

const PUBLIC_TRACKABLE_TABS = new Set([
  "home",
  "about",
  "shop",
  "activities",
  "events",
  "campus",
  "service",
  "esport",
  "blog",
]);

export function getLocalDateKey(dateObj = new Date()): string {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, "0");
  const d = String(dateObj.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function normalizeTrackedTabKey(tabId: NavTabId): string | null {
  const normalized = tabId === "repair" ? "service" : String(tabId || "home").trim();
  if (normalized === "stats" || normalized === "ai-center") {
    return null;
  }
  if (PUBLIC_TRACKABLE_TABS.has(normalized)) {
    return normalized;
  }
  return "custom";
}

function ensureVisitorFlags(todayKey: string): {
  isNewSession: boolean;
  isNewGlobalUnique: boolean;
  isNewDailyUnique: boolean;
} {
  let isNewSession = false;
  let isNewGlobalUnique = false;
  let isNewDailyUnique = false;

  try {
    if (!localStorage.getItem(VISITOR_UID_KEY)) {
      const uid = `v_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
      localStorage.setItem(VISITOR_UID_KEY, uid);
    }
    if (localStorage.getItem(VISITOR_GLOBAL_COUNTED_KEY) !== "true") {
      localStorage.setItem(VISITOR_GLOBAL_COUNTED_KEY, "true");
      isNewGlobalUnique = true;
    }
    const dayFlagKey = `${VISITOR_DAY_COUNTED_PREFIX}${todayKey}`;
    if (localStorage.getItem(dayFlagKey) !== "true") {
      localStorage.setItem(dayFlagKey, "true");
      isNewDailyUnique = true;
    }
    if (sessionStorage.getItem(SESSION_VISIT_COUNTED_KEY) !== "true") {
      sessionStorage.setItem(SESSION_VISIT_COUNTED_KEY, "true");
      isNewSession = true;
    }
  } catch {
    // Storage restricted fallback
  }

  return { isNewSession, isNewGlobalUnique, isNewDailyUnique };
}

function claimTabViewForSession(tabKey: string): boolean {
  try {
    const raw = sessionStorage.getItem(SESSION_TABS_VIEWED_KEY);
    const parsed: string[] = raw ? JSON.parse(raw) : [];
    const list = Array.isArray(parsed) ? parsed : [];
    if (list.includes(tabKey)) {
      return false;
    }
    const updated = [...list, tabKey].slice(-25);
    sessionStorage.setItem(SESSION_TABS_VIEWED_KEY, JSON.stringify(updated));
    return true;
  } catch {
    return false;
  }
}

function createEmptyGlobalStats(): SiteGlobalStats {
  return {
    id: "global",
    type: "global",
    totalVisits: 0,
    uniqueVisitors: 0,
    pageViews: 0,
    tabViews: {},
    lastVisitAt: 0,
    updatedAt: Date.now(),
  };
}

function loadLocalMirror(): SiteAnalyticsSnapshot {
  try {
    const raw = localStorage.getItem(ANALYTICS_LOCAL_MIRROR_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SiteAnalyticsSnapshot;
      if (parsed && parsed.global && Array.isArray(parsed.daily)) {
        return parsed;
      }
    }
  } catch {
    // ignore
  }
  return {
    global: createEmptyGlobalStats(),
    daily: [],
    fetchedAt: Date.now(),
    fromFallback: true,
  };
}

function updateLocalMirror(params: {
  todayKey: string;
  now: number;
  visitInc: number;
  globalUniqueInc: number;
  dailyUniqueInc: number;
  pageViewInc: number;
  tabKey: string | null;
}) {
  try {
    const current = loadLocalMirror();
    const nextGlobal: SiteGlobalStats = {
      ...current.global,
      totalVisits: (current.global.totalVisits || 0) + params.visitInc,
      uniqueVisitors: (current.global.uniqueVisitors || 0) + params.globalUniqueInc,
      pageViews: (current.global.pageViews || 0) + params.pageViewInc,
      lastVisitAt: params.visitInc > 0 ? params.now : current.global.lastVisitAt,
      updatedAt: params.now,
      tabViews: { ...(current.global.tabViews || {}) },
    };
    if (params.tabKey && params.pageViewInc > 0) {
      nextGlobal.tabViews[params.tabKey] = (nextGlobal.tabViews[params.tabKey] || 0) + params.pageViewInc;
    }

    const dailyId = `daily_${params.todayKey}`;
    const existingDay = current.daily.find((d) => d.id === dailyId);
    const nextDay: SiteDailyStats = existingDay
      ? {
          ...existingDay,
          visits: (existingDay.visits || 0) + params.visitInc,
          uniqueVisitors: (existingDay.uniqueVisitors || 0) + params.dailyUniqueInc,
          pageViews: (existingDay.pageViews || 0) + params.pageViewInc,
          updatedAt: params.now,
          tabViews: { ...(existingDay.tabViews || {}) },
        }
      : {
          id: dailyId,
          type: "daily",
          date: params.todayKey,
          visits: params.visitInc,
          uniqueVisitors: params.dailyUniqueInc,
          pageViews: params.pageViewInc,
          tabViews: {},
          updatedAt: params.now,
        };

    if (params.tabKey && params.pageViewInc > 0) {
      nextDay.tabViews[params.tabKey] = (nextDay.tabViews[params.tabKey] || 0) + params.pageViewInc;
    }

    const nextDaily = [nextDay, ...current.daily.filter((d) => d.id !== dailyId)]
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-45);

    localStorage.setItem(
      ANALYTICS_LOCAL_MIRROR_KEY,
      JSON.stringify({
        global: nextGlobal,
        daily: nextDaily,
        fetchedAt: params.now,
      })
    );
  } catch {
    // ignore storage errors
  }
}

let lastTrackedTabInMemory: string | null = null;

/**
 * Tracks a site visit (once per browser session) and section/tab view (once per tab per session)
 * with atomic Firestore increment(1) writes, keeping Firestore write quota minimal.
 */
export async function trackSiteVisitAndTab(tabId: NavTabId): Promise<void> {
  if (typeof window === "undefined") return;
  const tabKey = normalizeTrackedTabKey(tabId);
  if (!tabKey) return;

  if (lastTrackedTabInMemory === tabKey) return;
  lastTrackedTabInMemory = tabKey;

  const todayKey = getLocalDateKey();
  const { isNewSession, isNewGlobalUnique, isNewDailyUnique } = ensureVisitorFlags(todayKey);
  const isNewTabView = claimTabViewForSession(tabKey);

  if (!isNewSession && !isNewTabView) {
    return;
  }

  const now = Date.now();
  const visitInc = isNewSession ? 1 : 0;
  const globalUniqueInc = isNewGlobalUnique ? 1 : 0;
  const dailyUniqueInc = isNewDailyUnique ? 1 : 0;
  const pageViewInc = isNewTabView ? 1 : 0;

  updateLocalMirror({
    todayKey,
    now,
    visitInc,
    globalUniqueInc,
    dailyUniqueInc,
    pageViewInc,
    tabKey: isNewTabView ? tabKey : null,
  });

  if (typeof navigator !== "undefined" && navigator.onLine === false) return;
  if (firestoreCache.isWriteQuotaCoolingDown()) return;

  const dailyDocId = `daily_${todayKey}`;

  const globalPayload: Record<string, any> = {
    id: "global",
    type: "global",
    updatedAt: now,
  };
  if (visitInc > 0) {
    globalPayload.totalVisits = increment(visitInc);
    globalPayload.lastVisitAt = now;
  }
  if (globalUniqueInc > 0) {
    globalPayload.uniqueVisitors = increment(globalUniqueInc);
  }
  if (pageViewInc > 0) {
    globalPayload.pageViews = increment(pageViewInc);
    globalPayload.tabViews = { [tabKey]: increment(pageViewInc) };
  }

  const dailyPayload: Record<string, any> = {
    id: dailyDocId,
    type: "daily",
    date: todayKey,
    updatedAt: now,
  };
  if (visitInc > 0) {
    dailyPayload.visits = increment(visitInc);
  }
  if (dailyUniqueInc > 0) {
    dailyPayload.uniqueVisitors = increment(dailyUniqueInc);
  }
  if (pageViewInc > 0) {
    dailyPayload.pageViews = increment(pageViewInc);
    dailyPayload.tabViews = { [tabKey]: increment(pageViewInc) };
  }

  try {
    await Promise.all([
      setDoc(doc(db, "site_analytics", "global"), globalPayload, { merge: true }),
      setDoc(doc(db, "site_analytics", dailyDocId), dailyPayload, { merge: true }),
    ]);
  } catch (err) {
    firestoreCache.isQuotaError(err, "write");
    handleFirestoreError(err, OperationType.WRITE, `site_analytics/${dailyDocId}`);
  }
}

export async function fetchSiteAnalyticsSnapshot(forceRefresh = false): Promise<SiteAnalyticsSnapshot> {
  if (!forceRefresh) {
    const cached = firestoreCache.get<SiteAnalyticsSnapshot>(
      "site_analytics_snapshot",
      ANALYTICS_CACHE_KEY,
      ANALYTICS_CACHE_TTL
    );
    if (cached?.isFresh && cached.data) {
      return cached.data;
    }
  }

  if (firestoreCache.isQuotaCoolingDown() || (typeof navigator !== "undefined" && navigator.onLine === false)) {
    return loadLocalMirror();
  }

  try {
    const snapshotData = await firestoreCache.dedupe("fetch_site_analytics", async () => {
      const snap = await getDocs(query(collection(db, "site_analytics"), limit(60)));
      let globalStats = createEmptyGlobalStats();
      const dailyList: SiteDailyStats[] = [];

      snap.forEach((docSnap) => {
        const raw = docSnap.data() as Record<string, any>;
        if (docSnap.id === "global") {
          globalStats = {
            id: "global",
            type: "global",
            totalVisits: Number(raw.totalVisits) || 0,
            uniqueVisitors: Number(raw.uniqueVisitors) || 0,
            pageViews: Number(raw.pageViews) || 0,
            tabViews: (raw.tabViews && typeof raw.tabViews === "object" ? raw.tabViews : {}) as Record<
              string,
              number
            >,
            lastVisitAt: Number(raw.lastVisitAt) || 0,
            updatedAt: Number(raw.updatedAt) || Date.now(),
          };
        } else if (docSnap.id.startsWith("daily_")) {
          const date = String(raw.date || docSnap.id.replace("daily_", ""));
          dailyList.push({
            id: docSnap.id,
            type: "daily",
            date,
            visits: Number(raw.visits) || 0,
            uniqueVisitors: Number(raw.uniqueVisitors) || 0,
            pageViews: Number(raw.pageViews) || 0,
            tabViews: (raw.tabViews && typeof raw.tabViews === "object" ? raw.tabViews : {}) as Record<
              string,
              number
            >,
            updatedAt: Number(raw.updatedAt) || Date.now(),
          });
        }
      });

      dailyList.sort((a, b) => a.date.localeCompare(b.date));

      const result: SiteAnalyticsSnapshot = {
        global: globalStats,
        daily: dailyList,
        fetchedAt: Date.now(),
        fromFallback: false,
      };
      return result;
    });

    firestoreCache.set(
      "site_analytics_snapshot",
      snapshotData,
      ANALYTICS_CACHE_TTL,
      ANALYTICS_CACHE_KEY
    );
    try {
      localStorage.setItem(ANALYTICS_LOCAL_MIRROR_KEY, JSON.stringify(snapshotData));
    } catch {
      // ignore
    }
    return snapshotData;
  } catch (err) {
    firestoreCache.isQuotaError(err, "read");
    handleFirestoreError(err, OperationType.LIST, "site_analytics");
    const cached = firestoreCache.get<SiteAnalyticsSnapshot>(
      "site_analytics_snapshot",
      ANALYTICS_CACHE_KEY,
      ANALYTICS_CACHE_TTL
    );
    return cached?.data || loadLocalMirror();
  }
}

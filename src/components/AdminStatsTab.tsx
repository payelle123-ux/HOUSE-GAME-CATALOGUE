import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  BarChart3,
  Bot,
  Eye,
  Gamepad2,
  MousePointerClick,
  RefreshCw,
  ShoppingBag,
  Swords,
  TrendingUp,
  UserCheck,
  Users,
  Wrench,
} from "lucide-react";
import {
  AiConversation,
  EsportRegistration,
  GamingEvent,
  Product,
  RepairService,
  SiteAnalyticsSnapshot,
  Tournament,
} from "../types";
import {
  fetchSiteAnalyticsSnapshot,
  getLocalDateKey,
} from "../services/analyticsService";
import { loadEsportLicenses } from "../services/esportService";

interface AdminStatsTabProps {
  isAdmin: boolean;
  products: Product[];
  tournaments: Tournament[];
  registrations: EsportRegistration[];
  repairServices: RepairService[];
  events: GamingEvent[];
  aiConversations: AiConversation[];
}

const SECTION_LABELS: Record<string, { label: string; color: string }> = {
  home: { label: "Accueil", color: "bg-[#3E9BFF]" },
  shop: { label: "Boutique Gaming", color: "bg-[#FF4438]" },
  esport: { label: "Arène E-Sport", color: "bg-[#00FF88]" },
  activities: { label: "Nos Activités", color: "bg-amber-400" },
  service: { label: "HG Service & Atelier", color: "bg-cyan-400" },
  events: { label: "HG Event", color: "bg-purple-400" },
  campus: { label: "HG Campus", color: "bg-emerald-400" },
  about: { label: "Qui sommes-nous", color: "bg-sky-400" },
  blog: { label: "Actualités", color: "bg-orange-400" },
  custom: { label: "Onglets personnalisés", color: "bg-indigo-400" },
};

function formatShortDate(dateStr: string): string {
  const parts = dateStr.split("-");
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}`;
}

export const AdminStatsTab: React.FC<AdminStatsTabProps> = ({
  isAdmin,
  products,
  tournaments,
  registrations,
  repairServices,
  events,
  aiConversations,
}) => {
  const [snapshot, setSnapshot] = useState<SiteAnalyticsSnapshot | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [licensesCount, setLicensesCount] = useState<number>(() => loadEsportLicenses().length);

  const loadStats = useCallback(async (force = false) => {
    if (force) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }
    try {
      const data = await fetchSiteAnalyticsSnapshot(force);
      setSnapshot(data);
      setLicensesCount(loadEsportLicenses().length);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (isAdmin) {
      void loadStats(false);
    }
  }, [isAdmin, loadStats]);

  const todayKey = useMemo(() => getLocalDateKey(), []);

  const metrics = useMemo(() => {
    const global = snapshot?.global;
    const daily = snapshot?.daily || [];

    const todayDoc = daily.find((d) => d.date === todayKey);

    // Last 14 calendar days series (always complete timeline with 0s for quiet days)
    const last14Days: Array<{
      date: string;
      label: string;
      visits: number;
      uniqueVisitors: number;
      pageViews: number;
    }> = [];
    for (let offset = 13; offset >= 0; offset--) {
      const dt = new Date();
      dt.setDate(dt.getDate() - offset);
      const key = getLocalDateKey(dt);
      const found = daily.find((d) => d.date === key);
      last14Days.push({
        date: key,
        label: formatShortDate(key),
        visits: found?.visits || 0,
        uniqueVisitors: found?.uniqueVisitors || 0,
        pageViews: found?.pageViews || 0,
      });
    }

    const last7DaysVisits = last14Days.slice(-7).reduce((acc, d) => acc + d.visits, 0);
    const last7DaysUnique = last14Days.slice(-7).reduce((acc, d) => acc + d.uniqueVisitors, 0);
    const last30DaysVisits = daily.slice(-30).reduce((acc, d) => acc + d.visits, 0);

    const maxDailyVisits = Math.max(1, ...last14Days.map((d) => d.visits));

    const tabEntries = Object.entries(global?.tabViews || {})
      .map(([key, count]) => ({
        key,
        label: SECTION_LABELS[key]?.label || key.toUpperCase(),
        color: SECTION_LABELS[key]?.color || "bg-slate-400",
        count: Number(count) || 0,
      }))
      .sort((a, b) => b.count - a.count);

    const totalTabClicks = tabEntries.reduce((sum, item) => sum + item.count, 0);

    const totalVisits = global?.totalVisits || 0;
    const uniqueVisitors = global?.uniqueVisitors || 0;
    const totalPageViews = global?.pageViews || 0;
    const avgPagesPerVisit =
      totalVisits > 0 ? (totalPageViews / totalVisits).toFixed(1) : "0.0";

    return {
      totalVisits,
      uniqueVisitors,
      totalPageViews,
      avgPagesPerVisit,
      todayVisits: todayDoc?.visits || 0,
      todayUnique: todayDoc?.uniqueVisitors || 0,
      todayPageViews: todayDoc?.pageViews || 0,
      last7DaysVisits,
      last7DaysUnique,
      last30DaysVisits,
      last14Days,
      maxDailyVisits,
      tabEntries,
      totalTabClicks,
      lastVisitAt: global?.lastVisitAt || 0,
    };
  }, [snapshot, todayKey]);

  const platformSummary = useMemo(() => {
    const inStockCount = products.filter((p) => p.inStock !== false).length;
    const activeTournaments = tournaments.filter((t) => !t.isArchived).length;
    const archivedTournaments = tournaments.filter((t) => Boolean(t.isArchived)).length;
    const validatedRegs = registrations.filter((r) => r.status === "validée").length;
    const pendingRegs = registrations.filter((r) => r.status === "en attente").length;

    return {
      inStockCount,
      totalProducts: products.length,
      activeTournaments,
      archivedTournaments,
      validatedRegs,
      pendingRegs,
      totalRegs: registrations.length,
      licensesCount,
      repairServicesCount: repairServices.length,
      eventsCount: events.length,
      aiConversationsCount: aiConversations.length,
    };
  }, [
    products,
    tournaments,
    registrations,
    licensesCount,
    repairServices,
    events,
    aiConversations,
  ]);

  if (!isAdmin) {
    return null;
  }

  return (
    <section className="space-y-6 animate-fadeIn">
      {/* Header Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-emerald-500/30 bg-gradient-to-br from-[#0D1322] via-[#10182C] to-[#0A0E18] p-6 shadow-[0_12px_40px_rgba(0,0,0,0.45)]">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 font-['JetBrains_Mono'] text-[11px] font-bold text-emerald-400">
              <BarChart3 size={14} />
              <span>ESPACE ADMINISTRATEUR • ANALYTIQUE EN DIRECT</span>
            </div>
            <h1 className="font-['Orbitron'] text-2xl font-black tracking-wide text-white sm:text-3xl">
              VISITEURS &amp; STATISTIQUES DU SITE
            </h1>
            <p className="font-['Chakra_Petch'] text-sm text-[#94A3B8]">
              Suivi de l&apos;audience réelle, des visiteurs uniques, de l&apos;activité quotidienne et des rubriques les plus consultées sur HOUSE GAME.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {metrics.lastVisitAt > 0 && (
              <div className="rounded-xl border border-white/10 bg-black/30 px-3 py-2 font-['JetBrains_Mono'] text-[11px] text-[#94A3B8]">
                Dernière visite :{" "}
                <strong className="text-white">
                  {new Date(metrics.lastVisitAt).toLocaleString("fr-FR", {
                    day: "2-digit",
                    month: "2-digit",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </strong>
              </div>
            )}
            <button
              onClick={() => void loadStats(true)}
              disabled={isRefreshing}
              className="inline-flex items-center gap-2 rounded-xl border border-[#3E9BFF]/50 bg-[#3E9BFF]/15 px-4 py-2.5 font-['JetBrains_Mono'] text-xs font-bold text-[#3E9BFF] transition hover:bg-[#3E9BFF] hover:text-white disabled:opacity-50"
            >
              <RefreshCw size={14} className={isRefreshing ? "animate-spin" : ""} />
              <span>{isRefreshing ? "Actualisation..." : "Actualiser"}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Primary Visitor KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#3E9BFF]/30 bg-[#0E1320] p-5 shadow-lg">
          <div className="flex items-center justify-between">
            <span className="font-['JetBrains_Mono'] text-xs font-bold text-[#7C8798]">
              VISITES TOTALES
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#3E9BFF]/15 text-[#3E9BFF]">
              <Users size={18} />
            </div>
          </div>
          <div className="mt-3 font-['Orbitron'] text-3xl font-black text-white">
            {isLoading ? "..." : metrics.totalVisits.toLocaleString("fr-FR")}
          </div>
          <p className="mt-1 font-['Chakra_Petch'] text-xs text-[#94A3B8]">
            Sessions cumulées • {metrics.last30DaysVisits.toLocaleString("fr-FR")} sur 30 jours
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-500/30 bg-[#0E1320] p-5 shadow-lg">
          <div className="flex items-center justify-between">
            <span className="font-['JetBrains_Mono'] text-xs font-bold text-[#7C8798]">
              VISITEURS UNIQUES
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
              <UserCheck size={18} />
            </div>
          </div>
          <div className="mt-3 font-['Orbitron'] text-3xl font-black text-white">
            {isLoading ? "..." : metrics.uniqueVisitors.toLocaleString("fr-FR")}
          </div>
          <p className="mt-1 font-['Chakra_Petch'] text-xs text-[#94A3B8]">
            Navigateurs distincts • {metrics.last7DaysUnique.toLocaleString("fr-FR")} sur 7 jours
          </p>
        </div>

        <div className="rounded-2xl border border-[#FF4438]/30 bg-[#0E1320] p-5 shadow-lg">
          <div className="flex items-center justify-between">
            <span className="font-['JetBrains_Mono'] text-xs font-bold text-[#7C8798]">
              AUJOURD&apos;HUI
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FF4438]/15 text-[#FF4438]">
              <TrendingUp size={18} />
            </div>
          </div>
          <div className="mt-3 font-['Orbitron'] text-3xl font-black text-white">
            {isLoading ? "..." : metrics.todayVisits.toLocaleString("fr-FR")}
          </div>
          <p className="mt-1 font-['Chakra_Petch'] text-xs text-[#94A3B8]">
            {metrics.todayUnique} visiteur(s) unique(s) • {metrics.todayPageViews} vue(s)
          </p>
        </div>

        <div className="rounded-2xl border border-purple-500/30 bg-[#0E1320] p-5 shadow-lg">
          <div className="flex items-center justify-between">
            <span className="font-['JetBrains_Mono'] text-xs font-bold text-[#7C8798]">
              RUBRIQUES CONSULTÉES
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-purple-500/15 text-purple-400">
              <Eye size={18} />
            </div>
          </div>
          <div className="mt-3 font-['Orbitron'] text-3xl font-black text-white">
            {isLoading ? "..." : metrics.totalPageViews.toLocaleString("fr-FR")}
          </div>
          <p className="mt-1 font-['Chakra_Petch'] text-xs text-[#94A3B8]">
            Moyenne de {metrics.avgPagesPerVisit} rubrique(s) par visite
          </p>
        </div>
      </div>

      {/* Charts & Section Popularity Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* 14-Day Traffic Bar Chart */}
        <div className="rounded-2xl border border-white/10 bg-[#0E1320] p-5 lg:col-span-7">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-['Orbitron'] text-base font-bold text-white flex items-center gap-2">
                <Activity size={16} className="text-[#3E9BFF]" />
                <span>FRÉQUENTATION DES 14 DERNIERS JOURS</span>
              </h2>
              <p className="font-['Chakra_Petch'] text-xs text-[#7C8798]">
                7 derniers jours : <strong className="text-white">{metrics.last7DaysVisits}</strong> visites
              </p>
            </div>
            <div className="flex items-center gap-3 font-['JetBrains_Mono'] text-[11px] text-[#94A3B8]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#3E9BFF]" />
                Visites
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-emerald-400" />
                Uniques
              </span>
            </div>
          </div>

          <div className="flex h-52 items-end gap-1.5 sm:gap-2.5 border-b border-white/10 pb-2">
            {metrics.last14Days.map((day) => {
              const visitHeight = Math.max(
                day.visits > 0 ? 10 : 4,
                Math.round((day.visits / metrics.maxDailyVisits) * 100)
              );
              const uniqueHeight = Math.max(
                day.uniqueVisitors > 0 ? 8 : 2,
                Math.round((day.uniqueVisitors / metrics.maxDailyVisits) * 100)
              );
              const isToday = day.date === todayKey;

              return (
                <div
                  key={day.date}
                  title={`${day.label} (${day.date}) : ${day.visits} visite(s), ${day.uniqueVisitors} unique(s), ${day.pageViews} vue(s)`}
                  className="group flex flex-1 flex-col items-center justify-end h-full gap-1"
                >
                  <div className="opacity-0 group-hover:opacity-100 transition font-['JetBrains_Mono'] text-[10px] text-white font-bold">
                    {day.visits}
                  </div>
                  <div className="flex w-full items-end justify-center gap-0.5 h-36">
                    <div
                      style={{ height: `${visitHeight}%` }}
                      className={`w-2.5 sm:w-3.5 rounded-t-md transition-all ${
                        isToday
                          ? "bg-gradient-to-t from-[#3E9BFF] to-cyan-300 shadow-[0_0_12px_rgba(62,155,255,0.5)]"
                          : "bg-[#3E9BFF]/75 group-hover:bg-[#3E9BFF]"
                      }`}
                    />
                    <div
                      style={{ height: `${uniqueHeight}%` }}
                      className="w-1.5 sm:w-2 rounded-t-md bg-emerald-400/75 group-hover:bg-emerald-400 transition-all"
                    />
                  </div>
                  <span
                    className={`font-['JetBrains_Mono'] text-[9px] sm:text-[10px] ${
                      isToday ? "font-bold text-cyan-300" : "text-[#7C8798]"
                    }`}
                  >
                    {day.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Popular Tabs Breakdown */}
        <div className="rounded-2xl border border-white/10 bg-[#0E1320] p-5 lg:col-span-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-['Orbitron'] text-base font-bold text-white flex items-center gap-2">
              <MousePointerClick size={16} className="text-emerald-400" />
              <span>AUDIENCE PAR RUBRIQUE</span>
            </h2>
            <span className="font-['JetBrains_Mono'] text-[11px] text-[#7C8798]">
              {metrics.totalTabClicks} vues
            </span>
          </div>

          {metrics.tabEntries.length === 0 ? (
            <div className="flex h-44 items-center justify-center rounded-xl border border-dashed border-white/10 text-center font-['Chakra_Petch'] text-xs text-[#7C8798] px-4">
              Les statistiques par rubrique apparaîtront dès les prochaines navigations des visiteurs sur le site.
            </div>
          ) : (
            <div className="space-y-3">
              {metrics.tabEntries.map((item) => {
                const pct =
                  metrics.totalTabClicks > 0
                    ? Math.round((item.count / metrics.totalTabClicks) * 100)
                    : 0;
                return (
                  <div key={item.key} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-['Chakra_Petch'] font-semibold text-white">
                        {item.label}
                      </span>
                      <span className="font-['JetBrains_Mono'] text-[11px] text-[#94A3B8]">
                        <strong className="text-white">{item.count}</strong> ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-white/5">
                      <div
                        style={{ width: `${Math.max(4, pct)}%` }}
                        className={`h-full rounded-full ${item.color} transition-all duration-300`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Live Platform Activity & Inventory Summary */}
      <div className="rounded-2xl border border-white/10 bg-[#0E1320] p-5">
        <h2 className="mb-4 font-['Orbitron'] text-base font-bold text-white flex items-center gap-2">
          <Gamepad2 size={16} className="text-amber-400" />
          <span>ACTIVITÉ GLOBALE DE LA PLATEFORME HOUSE GAME</span>
        </h2>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-xl border border-white/10 bg-[#080B13] p-4">
            <div className="flex items-center gap-2 font-['JetBrains_Mono'] text-[11px] text-[#7C8798]">
              <ShoppingBag size={14} className="text-[#FF4438]" />
              <span>BOUTIQUE</span>
            </div>
            <div className="mt-2 font-['Orbitron'] text-2xl font-bold text-white">
              {platformSummary.totalProducts}
            </div>
            <div className="font-['Chakra_Petch'] text-xs text-[#94A3B8]">
              {platformSummary.inStockCount} article(s) en stock
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#080B13] p-4">
            <div className="flex items-center gap-2 font-['JetBrains_Mono'] text-[11px] text-[#7C8798]">
              <Swords size={14} className="text-[#00FF88]" />
              <span>TOURNOIS E-SPORT</span>
            </div>
            <div className="mt-2 font-['Orbitron'] text-2xl font-bold text-white">
              {platformSummary.activeTournaments}
            </div>
            <div className="font-['Chakra_Petch'] text-xs text-[#94A3B8]">
              {platformSummary.archivedTournaments} archivé(s)
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#080B13] p-4">
            <div className="flex items-center gap-2 font-['JetBrains_Mono'] text-[11px] text-[#7C8798]">
              <Users size={14} className="text-[#3E9BFF]" />
              <span>JOUEURS &amp; LICENCES</span>
            </div>
            <div className="mt-2 font-['Orbitron'] text-2xl font-bold text-white">
              {platformSummary.licensesCount}
            </div>
            <div className="font-['Chakra_Petch'] text-xs text-[#94A3B8]">
              {platformSummary.validatedRegs} validée(s) / {platformSummary.pendingRegs} en attente
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#080B13] p-4">
            <div className="flex items-center gap-2 font-['JetBrains_Mono'] text-[11px] text-[#7C8798]">
              <Wrench size={14} className="text-cyan-400" />
              <span>ATELIER &amp; EVENTS</span>
            </div>
            <div className="mt-2 font-['Orbitron'] text-2xl font-bold text-white">
              {platformSummary.repairServicesCount + platformSummary.eventsCount}
            </div>
            <div className="font-['Chakra_Petch'] text-xs text-[#94A3B8]">
              {platformSummary.repairServicesCount} services • {platformSummary.eventsCount} events
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#080B13] p-4">
            <div className="flex items-center gap-2 font-['JetBrains_Mono'] text-[11px] text-[#7C8798]">
              <Bot size={14} className="text-purple-400" />
              <span>DISCUSSIONS IA</span>
            </div>
            <div className="mt-2 font-['Orbitron'] text-2xl font-bold text-white">
              {platformSummary.aiConversationsCount}
            </div>
            <div className="font-['Chakra_Petch'] text-xs text-[#94A3B8]">
              Historique assistant HOUSE GAME
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

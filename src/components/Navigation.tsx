import React, { useEffect, useRef, useState, useCallback } from "react";
import {
  Home,
  ShoppingBag,
  Activity,
  Calendar,
  GraduationCap,
  Wrench,
  Plus,
  Sparkles,
  Flame,
  Radio,
  Gamepad2,
  Tv,
  Star,
  Users,
  Swords,
  BookOpen,
  Bot,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Trash2,
  RotateCcw,
} from "lucide-react";
import { CustomTab, NavTabId } from "../types";
import { sfx } from "../services/soundEffects";
import { getCanonicalPath } from "../services/seoService";

interface NavigationProps {
  activeTab: NavTabId;
  onSelectTab: (tabId: NavTabId) => void;
  customTabs: CustomTab[];
  hiddenTabs?: string[];
  isAdmin: boolean;
  onOpenCreateTabModal: () => void;
  onDeleteCustomTab?: (tab: CustomTab) => void;
  onDeleteOfficialTab?: (tabId: string, label: string) => void;
  onRestoreHiddenTabs?: () => void;
  cartCount: number;
  pendingEsportCount?: number;
}

export const Navigation: React.FC<NavigationProps> = ({
  activeTab,
  onSelectTab,
  customTabs,
  hiddenTabs = [],
  isAdmin,
  onOpenCreateTabModal,
  onDeleteCustomTab,
  onDeleteOfficialTab,
  onRestoreHiddenTabs,
  cartCount,
  pendingEsportCount,
}) => {
  const officialTabs = [
    {
      id: "home",
      label: "ACCUEIL",
      icon: Home,
      color: "text-[#3E9BFF]",
    },
    {
      id: "about",
      label: "QUI SOMMES-NOUS",
      icon: Users,
      color: "text-[#3E9BFF]",
    },
    {
      id: "shop",
      label: "BOUTIQUE",
      icon: ShoppingBag,
      badge: cartCount > 0 ? cartCount : undefined,
      color: "text-[#FF4438]",
    },
    {
      id: "activities",
      label: "NOS ACTIVITES",
      icon: Activity,
      color: "text-amber-400",
    },
    {
      id: "events",
      label: "HG EVENT",
      icon: Calendar,
      color: "text-purple-400",
    },
    {
      id: "campus",
      label: "HG CAMPUS",
      icon: GraduationCap,
      color: "text-emerald-400",
    },
    {
      id: "service",
      label: "HG SERVICE",
      icon: Wrench,
      color: "text-cyan-400",
    },
    {
      id: "esport",
      label: "ESPORT",
      icon: Swords,
      badge: pendingEsportCount && pendingEsportCount > 0 ? pendingEsportCount : undefined,
      color: "text-[#00FF88]",
    },
    {
      id: "blog",
      label: "ACTUALITÉS",
      icon: BookOpen,
      color: "text-amber-300",
    },
    ...(isAdmin
      ? [
          {
            id: "ai-center",
            label: "AI CENTER",
            icon: Bot,
            color: "text-cyan-400",
          },
          {
            id: "stats",
            label: "STATISTIQUES",
            icon: BarChart3,
            color: "text-emerald-400",
          },
        ]
      : []),
  ];

  const protectedTabIds = new Set(["home", "ai-center", "stats"]);
  const visibleOfficialTabs = officialTabs.filter(
    (tab) => protectedTabIds.has(tab.id) || !hiddenTabs.includes(tab.id)
  );

  const getCustomIcon = (iconName?: string) => {
    switch (iconName) {
      case "Flame":
        return Flame;
      case "Radio":
        return Radio;
      case "Gamepad2":
        return Gamepad2;
      case "Tv":
        return Tv;
      case "Star":
        return Star;
      case "Users":
        return Users;
      default:
        return Sparkles;
    }
  };

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollButtons = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    updateScrollButtons();
    const handleResize = () => updateScrollButtons();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [updateScrollButtons, customTabs.length, visibleOfficialTabs.length, isAdmin, cartCount, pendingEsportCount]);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const activeEl = el.querySelector('[aria-current="page"]') as HTMLElement | null;
    if (activeEl) {
      activeEl.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
      const timer = window.setTimeout(updateScrollButtons, 280);
      return () => window.clearTimeout(timer);
    }
  }, [activeTab, updateScrollButtons]);

  const scrollTabsBy = (delta: number) => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollBy({ left: delta, behavior: "smooth" });
  };

  const handleWheelScroll = (e: React.WheelEvent<HTMLDivElement>) => {
    const el = scrollContainerRef.current;
    if (!el) return;
    if (el.scrollWidth > el.clientWidth && Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      el.scrollLeft += e.deltaY;
      updateScrollButtons();
    }
  };

  return (
    <nav
      id="main-navigation-bar"
      aria-label="Navigation principale"
      className="sticky top-[69px] z-30 border-b border-white/10 bg-[#0A0C14]/95 backdrop-blur-md"
    >
      <div className="mx-auto flex max-w-7xl items-center gap-1.5 px-2 sm:px-6">
        {canScrollLeft && (
          <button
            type="button"
            onClick={() => {
              sfx.playClick();
              scrollTabsBy(-240);
            }}
            aria-label="Faire défiler les onglets vers la gauche"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-[#121624] text-slate-300 hover:border-[#3E9BFF]/60 hover:text-white transition shadow-md cursor-pointer"
          >
            <ChevronLeft size={16} />
          </button>
        )}

        {/* Scrollable Tab Container with Visible Horizontal Scrollbar */}
        <div
          ref={scrollContainerRef}
          onScroll={updateScrollButtons}
          onWheel={handleWheelScroll}
          className="nav-tabs-scrollbar flex items-center gap-1.5 sm:gap-2 overflow-x-auto pt-2.5 pb-3 w-full"
        >
          {/* Official Tabs */}
          {visibleOfficialTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            const href = getCanonicalPath(tab.id);
            const canDeleteOfficial = isAdmin && !protectedTabIds.has(tab.id) && Boolean(onDeleteOfficialTab);

            return (
              <div
                key={tab.id}
                className={`group relative flex flex-shrink-0 items-center rounded-xl transition-all duration-200 ${
                  isActive
                    ? "border border-[#FF4438]/60 bg-gradient-to-r from-[#FF4438]/25 to-[#3E9BFF]/15 text-white shadow-[0_0_20px_rgba(255,68,56,0.3)] scale-[1.02]"
                    : "border border-white/5 bg-white/[0.02] text-[#7C8798] hover:border-[#3E9BFF]/30 hover:bg-white/[0.06] hover:text-white"
                }`}
              >
                <a
                  id={`nav-tab-${tab.id}`}
                  href={href}
                  aria-current={isActive ? "page" : undefined}
                  onMouseEnter={() => sfx.playHover()}
                  onClick={(e) => {
                    e.preventDefault();
                    sfx.playTabSwitch();
                    onSelectTab(tab.id);
                  }}
                  className={`flex items-center gap-2 py-2.5 font-['JetBrains_Mono'] text-xs font-bold btn-tap cursor-pointer ${
                    canDeleteOfficial ? "pl-3.5 pr-2" : "px-3.5"
                  }`}
                >
                  <Icon
                    size={16}
                    className={`transition-all duration-200 group-hover:scale-110 ${
                      isActive ? `${tab.color} drop-shadow-[0_0_8px_currentColor]` : "text-[#7C8798] group-hover:text-white"
                    }`}
                  />
                  <div className="flex flex-col text-left">
                    <span className="leading-tight whitespace-nowrap">{tab.label}</span>
                  </div>

                  {tab.badge !== undefined && (
                    <span
                      className={`flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 text-[10px] font-black text-white ${
                        tab.id === "esport"
                          ? "bg-emerald-500 shadow-[0_0_12px_rgba(16,185,129,0.9)] animate-bounce"
                          : "bg-[#FF4438] shadow-[0_0_10px_rgba(255,68,56,0.8)] animate-pulse"
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </a>

                {canDeleteOfficial && (
                  <button
                    type="button"
                    id={`admin-delete-tab-${tab.id}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      sfx.playClick();
                      onDeleteOfficialTab?.(tab.id, tab.label);
                    }}
                    title={`Supprimer le bouton "${tab.label}"`}
                    aria-label={`Supprimer le bouton ${tab.label}`}
                    className="mr-1.5 flex h-6 w-6 items-center justify-center rounded-lg border border-red-500/30 bg-red-500/15 text-red-400 hover:bg-red-500 hover:text-white transition cursor-pointer shrink-0"
                  >
                    <Trash2 size={12} />
                  </button>
                )}

                {isActive && (
                  <span className="pointer-events-none absolute -bottom-2.5 left-1/2 h-[3.5px] w-12 -translate-x-1/2 rounded-t-full bg-gradient-to-r from-[#FF4438] via-purple-500 to-[#3E9BFF] shadow-[0_0_14px_#FF4438] animate-pulse" />
                )}
              </div>
            );
          })}

          {/* Dynamic Custom Tabs */}
          {customTabs.map((tab) => {
            const Icon = getCustomIcon(tab.icon);
            const isActive = activeTab === tab.id;
            const canDeleteCustom = isAdmin && Boolean(onDeleteCustomTab);

            return (
              <div
                key={tab.id}
                className={`group relative flex flex-shrink-0 items-center rounded-xl transition-all duration-200 ${
                  isActive
                    ? "border border-[#3E9BFF]/70 bg-gradient-to-r from-[#3E9BFF]/25 to-purple-600/25 text-white shadow-[0_0_20px_rgba(62,155,255,0.35)] scale-[1.02]"
                    : "border border-white/5 bg-white/[0.02] text-[#7C8798] hover:border-[#3E9BFF]/30 hover:bg-white/[0.06] hover:text-white"
                }`}
              >
                <button
                  type="button"
                  id={`nav-tab-custom-${tab.id}`}
                  onMouseEnter={() => sfx.playHover()}
                  onClick={() => {
                    sfx.playTabSwitch();
                    onSelectTab(tab.id);
                  }}
                  className={`flex items-center gap-2 py-2.5 font-['JetBrains_Mono'] text-xs font-bold btn-tap cursor-pointer ${
                    canDeleteCustom ? "pl-3.5 pr-2" : "px-3.5"
                  }`}
                >
                  <Icon
                    size={15}
                    className={`transition-all duration-200 group-hover:scale-110 ${
                      isActive ? "text-[#3E9BFF] drop-shadow-[0_0_8px_#3E9BFF]" : "text-[#7C8798] group-hover:text-white"
                    }`}
                  />
                  <span className="whitespace-nowrap">{tab.title}</span>

                  {tab.items && tab.items.length > 0 && (
                    <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] text-[#A0AEC0]">
                      {tab.items.length}
                    </span>
                  )}
                </button>

                {canDeleteCustom && (
                  <button
                    type="button"
                    id={`admin-delete-custom-tab-${tab.id}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      sfx.playClick();
                      onDeleteCustomTab?.(tab);
                    }}
                    title={`Supprimer l'onglet "${tab.title}"`}
                    aria-label={`Supprimer l'onglet ${tab.title}`}
                    className="mr-1.5 flex h-6 w-6 items-center justify-center rounded-lg border border-red-500/30 bg-red-500/15 text-red-400 hover:bg-red-500 hover:text-white transition cursor-pointer shrink-0"
                  >
                    <Trash2 size={12} />
                  </button>
                )}

                {isActive && (
                  <span className="pointer-events-none absolute -bottom-2.5 left-1/2 h-[3.5px] w-10 -translate-x-1/2 rounded-t-full bg-[#3E9BFF] shadow-[0_0_12px_#3E9BFF] animate-pulse" />
                )}
              </div>
            );
          })}

          {/* Admin Add Tab & Restore Hidden Tabs Buttons */}
          {isAdmin && (
            <div className="flex flex-shrink-0 items-center gap-1.5">
              <button
                type="button"
                id="admin-btn-add-custom-tab"
                onClick={onOpenCreateTabModal}
                title="Ajouter un nouvel onglet personnalisé sur le site"
                className="flex flex-shrink-0 items-center gap-1.5 rounded-xl border border-dashed border-[#3E9BFF]/40 bg-[#3E9BFF]/10 px-3 py-2 font-['JetBrains_Mono'] text-xs font-bold text-[#3E9BFF] transition hover:border-[#3E9BFF] hover:bg-[#3E9BFF]/20 active:scale-95 whitespace-nowrap cursor-pointer"
              >
                <Plus size={14} />
                <span>+ Nouvel Onglet</span>
              </button>

              {hiddenTabs.length > 0 && onRestoreHiddenTabs && (
                <button
                  type="button"
                  id="admin-btn-restore-hidden-tabs"
                  onClick={() => {
                    sfx.playClick();
                    onRestoreHiddenTabs();
                  }}
                  title="Réafficher tous les boutons principaux supprimés"
                  className="flex flex-shrink-0 items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/10 px-3 py-2 font-['JetBrains_Mono'] text-xs font-bold text-amber-300 transition hover:bg-amber-500 hover:text-black active:scale-95 whitespace-nowrap cursor-pointer"
                >
                  <RotateCcw size={13} />
                  <span>Restaurer ({hiddenTabs.length})</span>
                </button>
              )}
            </div>
          )}
        </div>

        {canScrollRight && (
          <button
            type="button"
            onClick={() => {
              sfx.playClick();
              scrollTabsBy(240);
            }}
            aria-label="Faire défiler les onglets vers la droite"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-[#121624] text-slate-300 hover:border-[#3E9BFF]/60 hover:text-white transition shadow-md cursor-pointer"
          >
            <ChevronRight size={16} />
          </button>
        )}
      </div>
    </nav>
  );
};

import React, { Suspense, lazy, useState, useEffect, useMemo, useRef, useCallback } from "react";
import {
  Plus,
  ArrowUpDown,
  ShoppingBag,
  Package,
  Swords,
  BellRing,
  X,
} from "lucide-react";
import {
  Product,
  ShopInfo,
  CartItem,
  SortOption,
  NavTabId,
  RepairService,
  GamingEvent,
  Tournament,
  CustomTab,
  CustomTabItem,
  HomeContent,
  ActivityItem,
  ActivitiesBannerInfo,
  HgEventItem,
  EsportRegistration,
  VenuePhoto,
  TeamMember,
  AiConfig,
  AiKnowledgeItem,
  AiConversation,
  AiMarketingCampaign,
  AiAdminRoleAssignment,
} from "./types";
import {
  DEFAULT_AI_CONFIG,
  subscribeToAiCampaigns,
  subscribeToAiConfig,
  subscribeToAiConversations,
  subscribeToAiKnowledge,
  subscribeToAiRoles,
} from "./services/aiService";
import {
  loadEsportRegistrations,
  saveEsportRegistrations,
  subscribeToEsportRegistrations,
} from "./services/esportService";
import { sfx } from "./services/soundEffects";
import {
  loadProducts,
  saveProducts,
  loadShopInfo,
  saveShopInfo,
  loadCart,
  saveCart,
  loadRepairServices,
  saveRepairServices,
  loadEvents,
  saveEvents,
  loadTournaments,
  saveTournaments,
  loadCustomTabs,
  saveCustomTabs,
  loadHomeContent,
  saveHomeContent,
  loadHgEvents,
  saveHgEvents,
  loadTickerItems,
  saveTickerItems,
  loadActivities,
  saveActivities,
  loadActivitiesBanner,
  saveActivitiesBanner,
  loadVenuePhotos,
  saveVenuePhotos,
  loadTeamMembers,
  saveTeamMembers,
} from "./services/storage";
import {
  subscribeToProducts,
  subscribeToShopInfo,
  saveProductCloud,
  deleteProductCloud,
  saveShopInfoCloud,
  restoreCatalogCloud,
  mergeProductsCloud,
  subscribeToRepairServices,
  saveRepairServiceCloud,
  deleteRepairServiceCloud,
  subscribeToEvents,
  saveEventCloud,
  deleteEventCloud,
  subscribeToTournaments,
  saveTournamentCloud,
  deleteTournamentCloud,
  subscribeToCustomTabs,
  saveCustomTabCloud,
  deleteCustomTabCloud,
  subscribeToHomeContent,
  saveHomeContentCloud,
  updateBannerImageCloud,
  updateBannerVideoCloud,
  subscribeToActivities,
  saveActivitiesCloud,
  subscribeToActivitiesBanner,
  saveActivitiesBannerCloud,
  subscribeToHgEvents,
  saveHgEventsCloud,
  subscribeToVenuePhotos,
  saveVenuePhotoCloud,
  deleteVenuePhotoCloud,
  subscribeToTeamMembers,
  saveTeamMemberCloud,
  deleteTeamMemberCloud,
} from "./services/firebaseService";

// Critical UI Components (loaded immediately)
import { Header } from "./components/Header";
import { TickerBanner } from "./components/TickerBanner";
import { Navigation } from "./components/Navigation";
import { Hero } from "./components/Hero";
import { ProductCard } from "./components/ProductCard";
import { Footer } from "./components/Footer";
import { ScrollToTop } from "./components/ScrollToTop";
import { ScrollReveal } from "./components/ScrollReveal";
import { HomeTab } from "./components/HomeTab";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { trackSiteVisitAndTab } from "./services/analyticsService";
import {
  applyPageSeo,
  findArticleBySlug,
  getCanonicalPath,
  initGoogleAnalytics,
  parseRouteFromLocation,
  trackPageView,
} from "./services/seoService";

// Code-split Secondary Tabs, Widget & Admin Modals (loaded on demand)
const AboutTab = lazy(() => import("./components/AboutTab").then((m) => ({ default: m.AboutTab })));
const ActivitiesTab = lazy(() => import("./components/ActivitiesTab").then((m) => ({ default: m.ActivitiesTab })));
const HgEventTab = lazy(() => import("./components/HgEventTab").then((m) => ({ default: m.HgEventTab })));
const CampusTab = lazy(() => import("./components/CampusTab").then((m) => ({ default: m.CampusTab })));
const ServiceTab = lazy(() => import("./components/ServiceTab").then((m) => ({ default: m.ServiceTab })));
const EsportTab = lazy(() => import("./components/EsportTab").then((m) => ({ default: m.EsportTab })));
const BlogTab = lazy(() => import("./components/BlogTab").then((m) => ({ default: m.BlogTab })));
const CustomTabContent = lazy(() => import("./components/CustomTabContent").then((m) => ({ default: m.CustomTabContent })));
const AiCenterTab = lazy(() => import("./components/AiCenterTab").then((m) => ({ default: m.AiCenterTab })));
const AdminStatsTab = lazy(() => import("./components/AdminStatsTab").then((m) => ({ default: m.AdminStatsTab })));
const BoutiqueLegalSection = lazy(() => import("./components/BoutiqueLegalSection").then((m) => ({ default: m.BoutiqueLegalSection })));
const ProductDetailModal = lazy(() => import("./components/ProductDetailModal").then((m) => ({ default: m.ProductDetailModal })));
const CartDrawer = lazy(() => import("./components/CartDrawer").then((m) => ({ default: m.CartDrawer })));
const HouseGameAiWidget = lazy(() => import("./components/HouseGameAiWidget").then((m) => ({ default: m.HouseGameAiWidget })));
const LoginModal = lazy(() => import("./components/AdminModal").then((m) => ({ default: m.LoginModal })));
const ProductFormModal = lazy(() => import("./components/AdminModal").then((m) => ({ default: m.ProductFormModal })));
const ShopSettingsModal = lazy(() => import("./components/AdminModal").then((m) => ({ default: m.ShopSettingsModal })));
const HomeContentModal = lazy(() => import("./components/AdminModalsExtended").then((m) => ({ default: m.HomeContentModal })));
const RepairServiceModal = lazy(() => import("./components/AdminModalsExtended").then((m) => ({ default: m.RepairServiceModal })));
const GamingEventModal = lazy(() => import("./components/AdminModalsExtended").then((m) => ({ default: m.GamingEventModal })));
const TournamentModal = lazy(() => import("./components/AdminModalsExtended").then((m) => ({ default: m.TournamentModal })));
const CustomTabModal = lazy(() => import("./components/AdminModalsExtended").then((m) => ({ default: m.CustomTabModal })));
const CustomTabItemModal = lazy(() => import("./components/AdminModalsExtended").then((m) => ({ default: m.CustomTabItemModal })));

const TabLoadingFallback: React.FC = () => (
  <div className="flex min-h-[260px] items-center justify-center">
    <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#12151E]/80 px-4 py-2.5 font-['JetBrains_Mono'] text-xs text-slate-300">
      <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[#3E9BFF] border-t-transparent" />
      <span>Chargement de la section...</span>
    </div>
  </div>
);

const ORDERED_CATEGORIES = [
  "Tous",
  "Consoles de jeux",
  "Vente promo",
  "Accessoires",
  "Jeux vidéo",
  "High-Tech",
  "Jouet de Noël",
  "Customisation",
];

export default function App() {
  // Navigation State with Clean URL & Deep-Link Parsing
  const initialRoute = useMemo(() => parseRouteFromLocation(), []);
  const [activeTab, setActiveTab] = useState<NavTabId>(initialRoute.tab);
  const [targetTournamentId, setTargetTournamentId] = useState<string | null>(initialRoute.tournamentId);
  const [selectedArticleSlug, setSelectedArticleSlug] = useState<string | null>(initialRoute.articleSlug);
  const [pendingProductId, setPendingProductId] = useState<string | null>(initialRoute.productId);

  const pushCleanHistory = useCallback(
    (
      tab: NavTabId,
      options?: {
        articleSlug?: string | null;
        product?: Product | null;
        tournamentId?: string | null;
      }
    ) => {
      try {
        const nextPath = getCanonicalPath(tab, options);
        const currentPath = `${window.location.pathname}${window.location.search}`;
        if (currentPath !== nextPath && window.location.protocol.startsWith("http")) {
          window.history.pushState({ tab, ...options }, "", nextPath);
        }
      } catch {
        // Ignore history restrictions in sandboxed frames
      }
    },
    []
  );

  const navigateToTab = useCallback(
    (
      tab: NavTabId,
      options?: {
        articleSlug?: string | null;
        product?: Product | null;
        tournamentId?: string | null;
      }
    ) => {
      const normalized = tab === "repair" ? "service" : tab;
      setActiveTab(normalized);
      if (normalized !== "blog") {
        setSelectedArticleSlug(null);
      } else if (options && "articleSlug" in options) {
        setSelectedArticleSlug(options.articleSlug ?? null);
      }
      if (options?.product) {
        setSelectedProduct(options.product);
      } else if (normalized !== "shop") {
        setSelectedProduct(null);
      }
      pushCleanHistory(normalized, options);
    },
    [pushCleanHistory]
  );

  // Sync state if user clicks browser back/forward or navigates via hash
  useEffect(() => {
    const handleUrlChange = () => {
      const route = parseRouteFromLocation();
      setActiveTab(route.tab);
      setSelectedArticleSlug(route.articleSlug);
      if (route.tournamentId) {
        setTargetTournamentId(route.tournamentId);
      }
      if (route.productId) {
        setPendingProductId(route.productId);
      } else {
        setSelectedProduct(null);
      }
    };

    window.addEventListener("popstate", handleUrlChange);
    window.addEventListener("hashchange", handleUrlChange);
    return () => {
      window.removeEventListener("popstate", handleUrlChange);
      window.removeEventListener("hashchange", handleUrlChange);
    };
  }, []);

  // Initialize optional Google Analytics 4 once
  useEffect(() => {
    initGoogleAnalytics();
  }, []);

  // Smooth scroll to top when switching navigation tabs or opening an article
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [activeTab, selectedArticleSlug]);

  // Core Data States
  const [products, setProducts] = useState<Product[]>(() => loadProducts());
  const [shopInfo, setShopInfo] = useState<ShopInfo>(() => loadShopInfo());
  const [cart, setCart] = useState<CartItem[]>(() => loadCart());
  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const isAdminRef = useRef<boolean>(false);

  useEffect(() => {
    isAdminRef.current = isAdmin;
    if (!isAdmin) {
      setNewRegAlert(null);
      setAdminToken(null);
    }
  }, [isAdmin]);

  // Clear any legacy persisted admin flags so entering the site never auto-activates admin mode
  useEffect(() => {
    try {
      sessionStorage.removeItem("hg_is_admin");
      sessionStorage.removeItem("hg_esport_admin_unlocked");
      localStorage.removeItem("hg_is_admin");
    } catch {}
  }, []);

  const handleSetIsAdmin = useCallback((val: boolean, token?: string | null) => {
    isAdminRef.current = val;
    setIsAdmin(val);
    if (val && token) {
      setAdminToken(token);
    } else if (!val) {
      setAdminToken(null);
      setNewRegAlert(null);
      setActiveTab((prev) => (prev === "ai-center" || prev === "stats" ? "home" : prev));
    }
    try {
      sessionStorage.removeItem("hg_is_admin");
      sessionStorage.removeItem("hg_esport_admin_unlocked");
      localStorage.removeItem("hg_is_admin");
    } catch {}
  }, []);
  const [isCloudConnected, setIsCloudConnected] = useState<boolean>(true);

  // New Tab Data States
  const [homeContent, setHomeContent] = useState<HomeContent>(() => loadHomeContent());
  const [repairServices, setRepairServices] = useState<RepairService[]>(() => loadRepairServices());
  const [events, setEvents] = useState<GamingEvent[]>(() => loadEvents());
  const [tournaments, setTournaments] = useState<Tournament[]>(() => loadTournaments());
  const [customTabs, setCustomTabs] = useState<CustomTab[]>(() => loadCustomTabs());
  const [hgEvents, setHgEvents] = useState(() => loadHgEvents());
  const [tickerItems, setTickerItems] = useState(() => loadTickerItems());
  const [activities, setActivities] = useState<ActivityItem[]>(() => loadActivities());
  const [activitiesBanner, setActivitiesBanner] = useState<ActivitiesBannerInfo>(() => loadActivitiesBanner());
  const [venuePhotos, setVenuePhotos] = useState<VenuePhoto[]>(() => loadVenuePhotos());
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>(() => loadTeamMembers());

  // HOUSE GAME AI States
  const [aiConfig, setAiConfig] = useState<AiConfig>(DEFAULT_AI_CONFIG);
  const [aiKnowledge, setAiKnowledge] = useState<AiKnowledgeItem[]>([]);
  const [aiConversations, setAiConversations] = useState<AiConversation[]>([]);
  const [aiCampaigns, setAiCampaigns] = useState<AiMarketingCampaign[]>([]);
  const [aiRoles, setAiRoles] = useState<AiAdminRoleAssignment[]>([]);

  // Esport Data States & Live Inscriptions Alerts
  const [esportRegistrations, setEsportRegistrations] = useState<EsportRegistration[]>(() => loadEsportRegistrations());
  const [esportInitialSubView, setEsportInitialSubView] = useState<"tournaments" | "admin-dash" | "licenses">("tournaments");
  const [newRegAlert, setNewRegAlert] = useState<EsportRegistration | null>(null);
  const knownRegIdsRef = useRef<Set<string>>(new Set(loadEsportRegistrations().map((r) => r.id)));
  const isInitialMountRef = useRef(true);

  // Stable callback for updating esport registrations
  const handleUpdateRegistrations = useCallback((regs: EsportRegistration[]) => {
    setEsportRegistrations((prev) => {
      if (
        prev.length === regs.length &&
        prev[0]?.id === regs[0]?.id &&
        prev[0]?.status === regs[0]?.status
      ) {
        return prev;
      }
      saveEsportRegistrations(regs);
      return regs;
    });
  }, []);

  // Shop Filters & Search
  const [searchQuery, setSearchQuery] = useState<string>(() => initialRoute.searchQuery || "");
  const [selectedCategory, setSelectedCategory] = useState<string>("Tous");
  const [onlyInStock, setOnlyInStock] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<SortOption>("name-asc");

  // Base Modals
  const [isLoginOpen, setIsLoginOpen] = useState<boolean>(false);
  const [isProductFormOpen, setIsProductFormOpen] = useState<boolean>(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [isCartOpen, setIsCartOpen] = useState<boolean>(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [productToDelete, setProductToDelete] = useState<Product | null>(null);

  // Extended Tab Admin Modals
  const [isEditHomeOpen, setIsEditHomeOpen] = useState<boolean>(false);

  const [isRepairModalOpen, setIsRepairModalOpen] = useState<boolean>(false);
  const [editingRepairService, setEditingRepairService] = useState<RepairService | null>(null);
  const [repairToDelete, setRepairToDelete] = useState<RepairService | null>(null);

  const [isEventModalOpen, setIsEventModalOpen] = useState<boolean>(false);
  const [editingEvent, setEditingEvent] = useState<GamingEvent | null>(null);
  const [eventToDelete, setEventToDelete] = useState<GamingEvent | null>(null);

  const [isTournamentModalOpen, setIsTournamentModalOpen] = useState<boolean>(false);
  const [editingTournament, setEditingTournament] = useState<Tournament | null>(null);
  const [tournamentToDelete, setTournamentToDelete] = useState<Tournament | null>(null);

  const [isCustomTabModalOpen, setIsCustomTabModalOpen] = useState<boolean>(false);
  const [editingCustomTab, setEditingCustomTab] = useState<CustomTab | null>(null);
  const [customTabToDelete, setCustomTabToDelete] = useState<CustomTab | null>(null);
  const [officialTabToDelete, setOfficialTabToDelete] = useState<{ id: string; label: string } | null>(null);

  const [isCustomTabItemModalOpen, setIsCustomTabItemModalOpen] = useState<boolean>(false);
  const [editingCustomTabItem, setEditingCustomTabItem] = useState<CustomTabItem | null>(null);
  const [itemToDelete, setItemToDelete] = useState<{ tabId: string; itemId: string } | null>(null);

  const [isAiWidgetReady, setIsAiWidgetReady] = useState(false);

  // Core Boot Subscriptions: keep initial mount ultra-fast (Home, Shop, Info, Custom Tabs only)
  useEffect(() => {
    let isUnmounted = false;

    const unsubProducts = subscribeToProducts(
      (live) => {
        setProducts(live);
        setIsCloudConnected(true);
      },
      () => setIsCloudConnected(false)
    );

    const unsubInfo = subscribeToShopInfo(
      (live) => {
        setShopInfo(live);
      },
      () => setIsCloudConnected(false)
    );

    const unsubHome = subscribeToHomeContent(
      (live) => {
        setHomeContent(live);
      },
      (err) => console.warn("Home content sync err:", err)
    );

    const unsubCustomTabs = subscribeToCustomTabs(
      (live) => {
        setCustomTabs(live);
      },
      (err) => console.warn("Custom tabs sync err:", err)
    );

    // Defer AI config & widget mounting until after initial paint
    let unsubAiConfig: (() => void) | null = null;
    const aiBootTimer = window.setTimeout(() => {
      if (isUnmounted) return;
      setIsAiWidgetReady(true);
      unsubAiConfig = subscribeToAiConfig((live) => setAiConfig(live));
    }, 900);

    const isValidRegistrationPayload = (val: unknown): val is EsportRegistration => {
      if (!val || typeof val !== "object" || Array.isArray(val)) return false;
      const r = val as Partial<EsportRegistration>;
      return Boolean(r.id && r.tournamentId && r.gamerTag);
    };

    // Instant zero-delay same-browser cross-tab broadcast
    let bc: BroadcastChannel | null = null;
    try {
      if (typeof window !== "undefined" && "BroadcastChannel" in window) {
        bc = new BroadcastChannel("hg_esport_channel_v3");
        bc.onmessage = (event) => {
          if (event.data?.type === "new-registration" && isValidRegistrationPayload(event.data?.payload)) {
            const incoming = event.data.payload;
            if (isAdminRef.current) {
              sfx.playRegistrationAlert();
              setNewRegAlert(incoming);
            }
            setEsportRegistrations((prev) => {
              if (prev.some((r) => r.id === incoming.id)) return prev;
              const updated = [incoming, ...prev];
              saveEsportRegistrations(updated);
              return updated;
            });
          }
          if (event.data?.type === "update-registrations" && Array.isArray(event.data?.payload)) {
            const updated = (event.data.payload as EsportRegistration[]).filter(isValidRegistrationPayload);
            setEsportRegistrations(updated);
            saveEsportRegistrations(updated);
          }
        };
      }
    } catch (e) {
      console.warn("BroadcastChannel error in App:", e);
    }

    const handleCustomReg = (e: Event) => {
      const customEvent = e as CustomEvent<EsportRegistration>;
      if (isValidRegistrationPayload(customEvent.detail)) {
        const incoming = customEvent.detail;
        if (isAdminRef.current) {
          sfx.playRegistrationAlert();
          setNewRegAlert(incoming);
        }
        setEsportRegistrations((prev) => {
          if (prev.some((r) => r.id === incoming.id)) return prev;
          const updated = [incoming, ...prev];
          saveEsportRegistrations(updated);
          return updated;
        });
      }
    };

    const handleEsportEvent = (e: Event) => {
      const customEvent = e as CustomEvent<{ type: string; payload: unknown }>;
      if (customEvent.detail) {
        const { type, payload } = customEvent.detail;
        if (type === "new-registration" && isValidRegistrationPayload(payload)) {
          const incoming = payload;
          if (isAdminRef.current) {
            sfx.playRegistrationAlert();
            setNewRegAlert(incoming);
          }
          setEsportRegistrations((prev) => {
            if (prev.some((r) => r.id === incoming.id)) return prev;
            const updated = [incoming, ...prev];
            saveEsportRegistrations(updated);
            return updated;
          });
        }
        if (type === "update-registrations" && Array.isArray(payload)) {
          const updated = (payload as EsportRegistration[]).filter(isValidRegistrationPayload);
          setEsportRegistrations(updated);
          saveEsportRegistrations(updated);
        }
      }
    };

    window.addEventListener("hg:new-registration", handleCustomReg);
    window.addEventListener("hg:esport-event", handleEsportEvent);

    return () => {
      isUnmounted = true;
      window.clearTimeout(aiBootTimer);
      unsubProducts();
      unsubInfo();
      unsubHome();
      unsubCustomTabs();
      unsubAiConfig?.();
      if (bc) {
        try { bc.close(); } catch { /* ignore */ }
      }
      window.removeEventListener("hg:new-registration", handleCustomReg);
      window.removeEventListener("hg:esport-event", handleEsportEvent);
    };
  }, []);

  // On-demand section sync: E-Sport (tournaments + registrations)
  useEffect(() => {
    if (!isAdmin && activeTab !== "esport" && activeTab !== "stats" && activeTab !== "ai-center") {
      return;
    }
    const unsubTournaments = subscribeToTournaments(
      (live) => setTournaments(live),
      (err) => console.warn("Tournaments sync err:", err)
    );
    const unsubRegs = subscribeToEsportRegistrations(
      (liveRegs) => {
        if (!isInitialMountRef.current) {
          const incoming = liveRegs.find((r) => !knownRegIdsRef.current.has(r.id));
          if (incoming && isAdminRef.current) {
            sfx.playRegistrationAlert();
            setNewRegAlert(incoming);
            if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
              try {
                new Notification("🎮 Nouvelle Inscription HOUSE GAME ESPORT !", {
                  body: `${incoming.gamerTag} (${incoming.fullName}) s'est inscrit au tournoi « ${incoming.tournamentTitle} ».`,
                  icon: "/assets/aistudio/hg_logo__1__a3208585.png",
                });
              } catch (e) {
                console.warn("Notification error:", e);
              }
            }
          }
        } else {
          isInitialMountRef.current = false;
        }

        const cleanRegs = (liveRegs || []).filter(
          (r): r is EsportRegistration =>
            Boolean(r && typeof r === "object" && !Array.isArray(r) && r.id && r.tournamentId && r.gamerTag)
        );
        cleanRegs.forEach((r) => knownRegIdsRef.current.add(r.id));
        setEsportRegistrations(cleanRegs);
        saveEsportRegistrations(cleanRegs);
      },
      (err) => console.warn("Esport registrations sync err:", err)
    );
    return () => {
      unsubTournaments();
      unsubRegs();
    };
  }, [activeTab, isAdmin]);

  // On-demand section sync: Service & Repair
  useEffect(() => {
    if (activeTab !== "service" && activeTab !== "repair" && activeTab !== "stats" && activeTab !== "ai-center") {
      return;
    }
    return subscribeToRepairServices(
      (live) => setRepairServices(live),
      (err) => console.warn("Repairs sync err:", err)
    );
  }, [activeTab]);

  // On-demand section sync: Events & HG Events
  useEffect(() => {
    if (activeTab !== "events" && activeTab !== "stats" && activeTab !== "ai-center") {
      return;
    }
    const unsubEvents = subscribeToEvents(
      (live) => setEvents(live),
      (err) => console.warn("Events sync err:", err)
    );
    const unsubHgEvents = subscribeToHgEvents(
      (live) => {
        if (Array.isArray(live)) {
          setHgEvents(live);
        }
      },
      (err) => console.warn("HG events sync err:", err)
    );
    return () => {
      unsubEvents();
      unsubHgEvents();
    };
  }, [activeTab]);

  // On-demand section sync: Activities
  useEffect(() => {
    if (activeTab !== "activities" && activeTab !== "ai-center") {
      return;
    }
    const unsubActivities = subscribeToActivities(
      (live) => {
        if (live && live.length > 0) {
          setActivities(live);
        }
      },
      (err) => console.warn("Activities sync err:", err)
    );
    const unsubActivitiesBanner = subscribeToActivitiesBanner(
      (live) => {
        if (live && live.title) {
          setActivitiesBanner(live);
        }
      },
      (err) => console.warn("Activities banner sync err:", err)
    );
    return () => {
      unsubActivities();
      unsubActivitiesBanner();
    };
  }, [activeTab]);

  // On-demand section sync: About (Venue photos & team members)
  useEffect(() => {
    if (activeTab !== "about" && activeTab !== "ai-center") {
      return;
    }
    const unsubVenue = subscribeToVenuePhotos(
      (live) => setVenuePhotos(live),
      (err) => console.warn("Venue photos sync err:", err)
    );
    const unsubTeam = subscribeToTeamMembers(
      (live) => setTeamMembers(live),
      (err) => console.warn("Team members sync err:", err)
    );
    return () => {
      unsubVenue();
      unsubTeam();
    };
  }, [activeTab]);

  // On-demand section sync: AI Knowledge base (admin hub only)
  useEffect(() => {
    if (activeTab !== "ai-center") return;
    return subscribeToAiKnowledge((live) => setAiKnowledge(live));
  }, [activeTab]);

  // Admin-only AI Center collections (do not fetch on public storefront boot)
  useEffect(() => {
    if (!isAdmin) return;
    const unsubAiConversations = subscribeToAiConversations((live) => setAiConversations(live));
    const unsubAiCampaigns = subscribeToAiCampaigns((live) => setAiCampaigns(live));
    const unsubAiRoles = subscribeToAiRoles((live) => setAiRoles(live));
    return () => {
      unsubAiConversations();
      unsubAiCampaigns();
      unsubAiRoles();
    };
  }, [isAdmin]);

  // Lightweight session-deduplicated site visitor & section tracking
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void trackSiteVisitAndTab(activeTab);
    }, 600);
    return () => window.clearTimeout(timer);
  }, [activeTab]);

  // Cart operations
  const handleAddToCart = (product: Product, quantity: number = 1) => {
    setCart((prevCart) => {
      const existing = prevCart.find((item) => item.product.id === product.id);
      let updated: CartItem[];
      if (existing) {
        updated = prevCart.map((item) =>
          item.product.id === product.id
            ? { ...item, quantity: item.quantity + quantity }
            : item
        );
      } else {
        updated = [...prevCart, { product, quantity }];
      }
      saveCart(updated);
      return updated;
    });
    setIsCartOpen(true);
  };

  const handleUpdateCartQuantity = (productId: string, newQuantity: number) => {
    if (newQuantity <= 0) {
      handleRemoveCartItem(productId);
      return;
    }
    setCart((prevCart) => {
      const updated = prevCart.map((item) =>
        item.product.id === productId ? { ...item, quantity: newQuantity } : item
      );
      saveCart(updated);
      return updated;
    });
  };

  const handleRemoveCartItem = (productId: string) => {
    setCart((prevCart) => {
      const updated = prevCart.filter((item) => item.product.id !== productId);
      saveCart(updated);
      return updated;
    });
  };

  const handleClearCart = () => {
    setCart([]);
    saveCart([]);
  };

  // Product Admin Operations
  const handleSaveProduct = async (productData: Partial<Product>) => {
    let saved: Product;
    if (editingProduct) {
      saved = {
        ...editingProduct,
        ...productData,
        updatedAt: Date.now(),
      } as Product;
    } else {
      saved = {
        id: "prod_" + Date.now() + "_" + Math.random().toString(36).substr(2, 6),
        name: productData.name || "Nouvel Article",
        category: productData.category || "Consoles",
        price: Number(productData.price) || 0,
        originalPrice: productData.originalPrice ? Number(productData.originalPrice) : undefined,
        description: productData.description || "",
        image: productData.image || "https://images.unsplash.com/photo-1606813907291-d86efa9b94db?w=800&auto=format&fit=crop&q=80",
        badge: productData.badge || "",
        inStock: productData.inStock !== false,
        featured: !!productData.featured,
        specs: productData.specs || [],
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
    }

    setProducts((prev) => {
      const exists = prev.some((p) => p.id === saved.id);
      const updated = exists
        ? prev.map((p) => (p.id === saved.id ? saved : p))
        : [saved, ...prev];
      saveProducts(updated);
      return updated;
    });

    try {
      await saveProductCloud(saved);
    } catch (err) {
      console.error("Cloud save failed, saved locally:", err);
    }

    setIsProductFormOpen(false);
    setEditingProduct(null);
  };

  const handleDeleteProduct = async (product: Product) => {
    setProducts((prev) => {
      const updated = prev.filter((p) => p.id !== product.id);
      saveProducts(updated);
      return updated;
    });

    try {
      await deleteProductCloud(product.id);
    } catch (err) {
      console.error("Cloud delete failed, deleted locally:", err);
    }

    setProductToDelete(null);
  };

  const handleSaveShopInfo = async (newInfo: ShopInfo) => {
    setShopInfo(newInfo);
    saveShopInfo(newInfo);

    try {
      await saveShopInfoCloud(newInfo);
    } catch (err) {
      console.error("Cloud info save failed, saved locally:", err);
    }
  };

  const handleRestoreProducts = async (newProducts: Product[]) => {
    setProducts(newProducts);
    saveProducts(newProducts);

    try {
      await restoreCatalogCloud(newProducts);
    } catch (err) {
      console.error("Cloud restore failed, restored locally:", err);
    }
  };

  const handleMergeProducts = async (productsToAdd: Product[]): Promise<Product[]> => {
    try {
      const merged = await mergeProductsCloud(productsToAdd);
      setProducts(merged);
      saveProducts(merged);
      return merged;
    } catch (err) {
      console.error("Cloud merge failed:", err);
      return products;
    }
  };

  // Home Content Handlers
  const handleSaveHomeContent = async (newContent: HomeContent) => {
    setHomeContent(newContent);
    saveHomeContent(newContent);
    try {
      await saveHomeContentCloud(newContent);
    } catch (err) {
      console.error("Cloud home content save error:", err);
    }
  };

  // Venue Photos & Team Members Handlers (Qui sommes-nous)
  const handleSaveVenuePhoto = async (data: Partial<VenuePhoto> & { id?: string }) => {
    const existing = data.id ? venuePhotos.find((p) => p.id === data.id) : undefined;
    const saved: VenuePhoto = existing
      ? {
          ...existing,
          ...data,
          title: data.title ?? existing.title,
          imageUrl: data.imageUrl ?? existing.imageUrl,
        }
      : {
          id: "vphoto_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7),
          title: data.title || "Notre Salle",
          subtitle: data.subtitle || "",
          imageUrl: data.imageUrl || "",
          createdAt: Date.now(),
        };

    setVenuePhotos((prev) => {
      const updated = existing
        ? prev.map((p) => (p.id === saved.id ? saved : p))
        : [saved, ...prev];
      saveVenuePhotos(updated);
      return updated;
    });

    try {
      await saveVenuePhotoCloud(saved);
    } catch (err) {
      console.error("Cloud venue photo save error:", err);
    }
  };

  const handleDeleteVenuePhoto = async (photoId: string) => {
    setVenuePhotos((prev) => {
      const updated = prev.filter((p) => p.id !== photoId);
      saveVenuePhotos(updated);
      return updated;
    });
    try {
      await deleteVenuePhotoCloud(photoId);
    } catch (err) {
      console.error("Cloud venue photo delete error:", err);
    }
  };

  const handleSaveTeamMember = async (data: Partial<TeamMember> & { id?: string }) => {
    const existing = data.id ? teamMembers.find((m) => m.id === data.id) : undefined;
    const saved: TeamMember = existing
      ? {
          ...existing,
          ...data,
          name: data.name ?? existing.name,
          role: data.role ?? existing.role,
        }
      : {
          id: "team_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7),
          name: data.name || "",
          role: data.role || "",
          department: data.department || "",
          photoUrl: data.photoUrl || "",
          bio: data.bio || "",
          createdAt: Date.now(),
        };

    setTeamMembers((prev) => {
      const updated = existing
        ? prev.map((m) => (m.id === saved.id ? saved : m))
        : [...prev, saved];
      saveTeamMembers(updated);
      return updated;
    });

    try {
      await saveTeamMemberCloud(saved);
    } catch (err) {
      console.error("Cloud team member save error:", err);
    }
  };

  const handleDeleteTeamMember = async (memberId: string) => {
    setTeamMembers((prev) => {
      const updated = prev.filter((m) => m.id !== memberId);
      saveTeamMembers(updated);
      return updated;
    });
    try {
      await deleteTeamMemberCloud(memberId);
    } catch (err) {
      console.error("Cloud team member delete error:", err);
    }
  };

  // Repair Services Handlers
  const handleSaveRepairService = async (data: Partial<RepairService>) => {
    let saved: RepairService;
    if (editingRepairService) {
      saved = {
        ...editingRepairService,
        ...data,
      } as RepairService;
    } else {
      saved = {
        id: "rep_" + Date.now() + "_" + Math.random().toString(36).substr(2, 6),
        title: data.title || "Réparation",
        category: data.category || "Atelier",
        price: data.price || "Sur devis",
        delay: data.delay || "24h - 48h",
        description: data.description || "",
        features: data.features || [],
        icon: data.icon || "Wrench",
        badge: data.badge || "",
        createdAt: Date.now(),
      };
    }

    setRepairServices((prev) => {
      const exists = prev.some((s) => s.id === saved.id);
      const updated = exists
        ? prev.map((s) => (s.id === saved.id ? saved : s))
        : [saved, ...prev];
      saveRepairServices(updated);
      return updated;
    });

    try {
      await saveRepairServiceCloud(saved);
    } catch (err) {
      console.error("Cloud repair save error:", err);
    }

    setIsRepairModalOpen(false);
    setEditingRepairService(null);
  };

  const handleDeleteRepairService = async (service: RepairService) => {
    setRepairServices((prev) => {
      const updated = prev.filter((s) => s.id !== service.id);
      saveRepairServices(updated);
      return updated;
    });

    try {
      await deleteRepairServiceCloud(service.id);
    } catch (err) {
      console.error("Cloud repair delete error:", err);
    }

    setRepairToDelete(null);
  };

  // Events Handlers
  const handleSaveEvent = async (data: Partial<GamingEvent>) => {
    let saved: GamingEvent;
    if (editingEvent) {
      saved = {
        ...editingEvent,
        ...data,
      } as GamingEvent;
    } else {
      saved = {
        id: "evt_" + Date.now() + "_" + Math.random().toString(36).substr(2, 6),
        title: data.title || "Événement Gaming",
        date: data.date || "Prochainement",
        time: data.time || "14h00",
        location: data.location || "House Game",
        description: data.description || "",
        image: data.image || "https://images.unsplash.com/photo-1511512578047-dfb367046420?w=800&auto=format&fit=crop&q=80",
        entry: data.entry || "Gratuit",
        status: data.status || "Inscriptions ouvertes",
        badge: data.badge || "",
        highlights: data.highlights || [],
        createdAt: Date.now(),
      };
    }

    setEvents((prev) => {
      const exists = prev.some((e) => e.id === saved.id);
      const updated = exists
        ? prev.map((e) => (e.id === saved.id ? saved : e))
        : [saved, ...prev];
      saveEvents(updated);
      return updated;
    });

    try {
      await saveEventCloud(saved);
    } catch (err) {
      console.error("Cloud event save error:", err);
    }

    setIsEventModalOpen(false);
    setEditingEvent(null);
  };

  const handleDeleteEvent = async (event: GamingEvent) => {
    setEvents((prev) => {
      const updated = prev.filter((e) => e.id !== event.id);
      saveEvents(updated);
      return updated;
    });

    try {
      await deleteEventCloud(event.id);
    } catch (err) {
      console.error("Cloud event delete error:", err);
    }

    setEventToDelete(null);
  };

  // Tournaments Handlers
  const handleSaveTournament = async (data: Partial<Tournament>) => {
    let saved: Tournament;
    if (editingTournament) {
      saved = {
        ...editingTournament,
        ...data,
      } as Tournament;
    } else {
      saved = {
        id: "tourn_" + Date.now() + "_" + Math.random().toString(36).substr(2, 6),
        title: data.title || "Tournoi Officiel",
        game: data.game || "EA SPORTS FC 27",
        cashPrize: data.cashPrize || "200 000 FCFA",
        entryFee: data.entryFee || "5 000 FCFA",
        date: data.date || "Prochainement",
        time: data.time || "10h00",
        location: data.location || "Arène House Game",
        maxSlots: data.maxSlots || 32,
        currentSlots: data.currentSlots || 0,
        platform: data.platform || "PlayStation 5",
        format: data.format || "1v1",
        rules: data.rules || [],
        image: data.image || "https://images.unsplash.com/photo-1542751371-adc38448a05e?w=800&auto=format&fit=crop&q=80",
        description: data.description || "",
        gameCategory: data.gameCategory || "",
        isOfficialLeague: Boolean(data.isOfficialLeague),
        eligibility: data.eligibility || "",
        organizer: data.organizer || "House Game Esport",
        status: data.status || "Inscriptions ouvertes",
        schedule: Array.isArray(data.schedule) ? data.schedule : undefined,
        createdAt: Date.now(),
      };
    }

    setTournaments((prev) => {
      const exists = prev.some((t) => t.id === saved.id);
      const updated = exists
        ? prev.map((t) => (t.id === saved.id ? saved : t))
        : [saved, ...prev];
      saveTournaments(updated);
      return updated;
    });

    try {
      await saveTournamentCloud(saved);
    } catch (err) {
      console.error("Cloud tournament save error:", err);
    }

    setIsTournamentModalOpen(false);
    setEditingTournament(null);
  };

  const handleDeleteTournament = async (tournament: Tournament) => {
    setTournaments((prev) => {
      const updated = prev.filter((t) => t.id !== tournament.id);
      saveTournaments(updated);
      return updated;
    });

    try {
      await deleteTournamentCloud(tournament.id);
    } catch (err) {
      console.error("Cloud tournament delete error:", err);
    }

    setTournamentToDelete(null);
  };

  // Custom Tab Handlers
  const handleSaveCustomTab = async (data: Partial<CustomTab>) => {
    let saved: CustomTab;
    if (editingCustomTab) {
      saved = {
        ...editingCustomTab,
        ...data,
      } as CustomTab;
    } else {
      const newId = "tab_" + Date.now() + "_" + Math.random().toString(36).substr(2, 6);
      saved = {
        id: newId,
        title: data.title || "Nouvel Onglet",
        slug: data.slug || newId,
        icon: data.icon || "Sparkles",
        description: data.description || "",
        items: [],
        createdAt: Date.now(),
      };
    }

    setCustomTabs((prev) => {
      const exists = prev.some((t) => t.id === saved.id);
      const updated = exists
        ? prev.map((t) => (t.id === saved.id ? saved : t))
        : [...prev, saved];
      saveCustomTabs(updated);
      return updated;
    });

    try {
      await saveCustomTabCloud(saved);
    } catch (err) {
      console.error("Cloud tab save error:", err);
    }

    setActiveTab(saved.id);
    setIsCustomTabModalOpen(false);
    setEditingCustomTab(null);
  };

  const handleDeleteCustomTab = async (tab: CustomTab) => {
    setCustomTabs((prev) => {
      const updated = prev.filter((t) => t.id !== tab.id);
      saveCustomTabs(updated);
      return updated;
    });

    try {
      await deleteCustomTabCloud(tab.id);
    } catch (err) {
      console.error("Cloud tab delete error:", err);
    }

    if (activeTab === tab.id) {
      navigateToTab("home");
    }
    setCustomTabToDelete(null);
  };

  const handleDeleteOfficialTab = async (tabInfo: { id: string; label: string }) => {
    const currentHidden = Array.isArray(homeContent.hiddenTabs) ? homeContent.hiddenTabs : [];
    if (!currentHidden.includes(tabInfo.id)) {
      await handleSaveHomeContent({
        ...homeContent,
        hiddenTabs: [...currentHidden, tabInfo.id],
      });
    }
    if (activeTab === tabInfo.id || (tabInfo.id === "service" && activeTab === "repair")) {
      navigateToTab("home");
    }
    setOfficialTabToDelete(null);
  };

  const handleRestoreHiddenTabs = async () => {
    await handleSaveHomeContent({
      ...homeContent,
      hiddenTabs: [],
    });
  };

  // Custom Tab Item Handlers
  const handleSaveCustomTabItem = async (data: Partial<CustomTabItem>) => {
    const currentCustomTab = customTabs.find((t) => t.id === activeTab);
    if (!currentCustomTab) return;

    let updatedItems: CustomTabItem[];
    if (editingCustomTabItem) {
      const updatedItem: CustomTabItem = {
        ...editingCustomTabItem,
        ...data,
      } as CustomTabItem;
      updatedItems = currentCustomTab.items.map((i) =>
        i.id === updatedItem.id ? updatedItem : i
      );
    } else {
      const newItem: CustomTabItem = {
        id: "item_" + Date.now() + "_" + Math.random().toString(36).substr(2, 6),
        title: data.title || "Nouvel élément",
        subtitle: data.subtitle || "",
        description: data.description || "",
        image: data.image || "",
        priceOrTag: data.priceOrTag || "",
        buttonText: data.buttonText || "Contacter sur WhatsApp",
        buttonWhatsAppMessage: data.buttonWhatsAppMessage || "",
        createdAt: Date.now(),
      };
      updatedItems = [newItem, ...(currentCustomTab.items || [])];
    }

    const updatedTab: CustomTab = {
      ...currentCustomTab,
      items: updatedItems,
    };

    setCustomTabs((prev) => {
      const updated = prev.map((t) => (t.id === updatedTab.id ? updatedTab : t));
      saveCustomTabs(updated);
      return updated;
    });

    try {
      await saveCustomTabCloud(updatedTab);
    } catch (err) {
      console.error("Cloud tab item save error:", err);
    }

    setIsCustomTabItemModalOpen(false);
    setEditingCustomTabItem(null);
  };

  const handleDeleteCustomTabItem = async (tabId: string, itemId: string) => {
    const targetTab = customTabs.find((t) => t.id === tabId);
    if (!targetTab) return;

    const updatedTab: CustomTab = {
      ...targetTab,
      items: targetTab.items.filter((i) => i.id !== itemId),
    };

    setCustomTabs((prev) => {
      const updated = prev.map((t) => (t.id === tabId ? updatedTab : t));
      saveCustomTabs(updated);
      return updated;
    });

    try {
      await saveCustomTabCloud(updatedTab);
    } catch (err) {
      console.error("Cloud tab item delete error:", err);
    }

    setItemToDelete(null);
  };

  const handleUpdateActivities = async (updated: ActivityItem[]) => {
    setActivities(updated);
    saveActivities(updated);
    try {
      await saveActivitiesCloud(updated);
    } catch (err) {
      console.error("Cloud activities save error:", err);
    }
  };

  const handleUpdateActivitiesBanner = async (updated: ActivitiesBannerInfo) => {
    setActivitiesBanner(updated);
    saveActivitiesBanner(updated);
    try {
      await saveActivitiesBannerCloud(updated);
    } catch (err) {
      console.error("Cloud activities banner save error:", err);
    }
  };

  const handleUpdateHgEvents = async (updated: HgEventItem[]) => {
    setHgEvents(updated);
    saveHgEvents(updated);
    try {
      await saveHgEventsCloud(updated);
    } catch (err) {
      console.error("Cloud HG events save error:", err);
    }
  };

  // Categories list for Shop (following requested order)
  const categories = useMemo(() => {
    const fromProducts = Array.from(
      new Set(products.map((p) => p.category).filter(Boolean))
    ) as string[];
    const orderedList = ORDERED_CATEGORIES.filter(
      (cat) => cat === "Tous" || fromProducts.includes(cat)
    );
    const remaining = fromProducts.filter(
      (cat) => !ORDERED_CATEGORIES.includes(cat)
    );
    return [...orderedList, ...remaining];
  }, [products]);

  // Filtered & Sorted Products
  const filteredProducts = useMemo(() => {
    return products
      .filter((p) => {
        const matchCategory =
          selectedCategory === "Tous" || p.category === selectedCategory;
        const matchStock = onlyInStock ? p.inStock : true;
        const q = searchQuery.trim().toLowerCase();
        const matchQuery =
          !q ||
          (p.name || "").toLowerCase().includes(q) ||
          (p.category || "").toLowerCase().includes(q) ||
          (p.description || "").toLowerCase().includes(q) ||
          (p.badge || "").toLowerCase().includes(q);

        return matchCategory && matchStock && matchQuery;
      })
      .sort((a, b) => {
        if (sortBy === "price-asc") {
          return (Number(a.price) || 0) - (Number(b.price) || 0);
        }
        if (sortBy === "price-desc") {
          return (Number(b.price) || 0) - (Number(a.price) || 0);
        }
        if (sortBy === "name-asc") {
          return (a.name || "").localeCompare(b.name || "");
        }
        if (sortBy === "featured") {
          return (b.featured ? 1 : 0) - (a.featured ? 1 : 0);
        }
        return (b.createdAt || 0) - (a.createdAt || 0);
      });
  }, [products, selectedCategory, onlyInStock, searchQuery, sortBy]);

  const totalCartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  // Determine active custom tab if any
  const currentActiveCustomTab = customTabs.find((t) => t.id === activeTab);

  // Resolve deep-linked product modal if URL specified /produit/... or ?produit=...
  useEffect(() => {
    if (!pendingProductId || products.length === 0) return;
    const matched = products.find((p) => p.id === pendingProductId);
    if (matched) {
      setSelectedProduct(matched);
      setPendingProductId(null);
    }
  }, [pendingProductId, products]);

  // Apply Dynamic Page Title, Meta Description, Canonical, OpenGraph, Schema.org JSON-LD & GA4
  useEffect(() => {
    const activeArticle = activeTab === "blog" ? findArticleBySlug(selectedArticleSlug) : null;
    applyPageSeo({
      activeTab,
      shopInfo,
      homeContent,
      products: filteredProducts.length > 0 ? filteredProducts : products,
      repairServices,
      activities,
      events,
      hgEvents,
      tournaments,
      selectedCategory,
      selectedProduct,
      selectedArticle: activeArticle,
      customTabTitle: currentActiveCustomTab?.title,
      customTabDescription: currentActiveCustomTab?.description,
    });
    const path = getCanonicalPath(activeTab, {
      articleSlug: selectedArticleSlug,
      product: activeTab === "shop" ? selectedProduct : null,
      tournamentId: activeTab === "esport" ? targetTournamentId : null,
    });
    trackPageView(path, document.title);
  }, [
    activeTab,
    selectedCategory,
    selectedProduct,
    selectedArticleSlug,
    targetTournamentId,
    shopInfo,
    homeContent,
    products,
    filteredProducts,
    repairServices,
    activities,
    events,
    hgEvents,
    tournaments,
    currentActiveCustomTab,
  ]);

  return (
    <div className="min-h-screen bg-[#07090E] text-[#D6DCE6] flex flex-col font-['Chakra_Petch']">
      {/* Floating Gaming Scroll-to-Top Button */}
      <ScrollToTop />

      {/* Top Header */}
      <Header
        shopInfo={shopInfo}
        isAdmin={isAdmin}
        cartCount={totalCartCount}
        onOpenLogin={() => setIsLoginOpen(true)}
        onLogoutAdmin={() => handleSetIsAdmin(false)}
        onOpenCart={() => setIsCartOpen(true)}
        onOpenSettings={() => setIsSettingsOpen(true)}
      />

      {/* Bannière Défilante Publicités & Infos Flash (Au-dessus de la ligne Accueil) */}
      <TickerBanner
        items={tickerItems}
        onNavigateTab={(tabId) => navigateToTab(tabId as NavTabId)}
        isAdmin={isAdmin}
        onUpdateItems={(newItems) => {
          setTickerItems(newItems);
          saveTickerItems(newItems);
        }}
      />

      {/* Official Navigation Tabs Bar */}
      <Navigation
        activeTab={activeTab}
        onSelectTab={(tabId) => navigateToTab(tabId)}
        customTabs={customTabs}
        hiddenTabs={homeContent.hiddenTabs || []}
        isAdmin={isAdmin}
        pendingEsportCount={isAdmin ? esportRegistrations.filter((r) => r.status === "en attente").length : 0}
        onOpenCreateTabModal={() => {
          setEditingCustomTab(null);
          setIsCustomTabModalOpen(true);
        }}
        onDeleteCustomTab={(tab) => setCustomTabToDelete(tab)}
        onDeleteOfficialTab={(id, label) => setOfficialTabToDelete({ id, label })}
        onRestoreHiddenTabs={handleRestoreHiddenTabs}
        cartCount={totalCartCount}
      />

      {/* Main Dynamic Tab Body with Smooth Tab Switch Transitions */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        <div key={activeTab} className="animate-tab-fade">
          {/* TAB 1: ACCUEIL / OVERVIEW */}
        {activeTab === "home" && (
          <HomeTab
            homeContent={homeContent}
            shopInfo={shopInfo}
            isAdmin={isAdmin}
            adminToken={adminToken}
            onOpenEditHome={() => setIsEditHomeOpen(true)}
            onNavigateTab={(tabId) => navigateToTab(tabId)}
            onSaveHomeContent={handleSaveHomeContent}
            onUpdateBannerImage={async (newUrl) => {
              const updated = { ...homeContent, bannerImage: newUrl };
              setHomeContent(updated);
              saveHomeContent(updated);
              try {
                 await updateBannerImageCloud(newUrl);
              } catch (err) {
                console.error("Erreur lors de la synchronisation Firestore de la bannière:", err);
                throw err;
              }
            }}
            onUpdateBannerVideo={async (newVideoUrl) => {
              const updated = { ...homeContent, bannerVideoUrl: newVideoUrl, bannerImage: "" };
              setHomeContent(updated);
              saveHomeContent(updated);
              try {
                await updateBannerVideoCloud(newVideoUrl);
              } catch (err) {
                console.error("Erreur lors de la synchronisation Firestore de la bannière vidéo:", err);
                throw err;
              }
            }}
          />
        )}

        {/* TAB 1.5: QUI SOMMES-NOUS (Page dédiée avec photos de salle et équipe) */}
        {activeTab === "about" && (
          <Suspense fallback={<TabLoadingFallback />}>
            <AboutTab
              homeContent={homeContent}
              shopInfo={shopInfo}
              isAdmin={isAdmin}
              venuePhotos={venuePhotos}
              teamMembers={teamMembers}
              onNavigateTab={(tabId) => navigateToTab(tabId)}
              onSaveVenuePhoto={handleSaveVenuePhoto}
              onDeleteVenuePhoto={handleDeleteVenuePhoto}
              onSaveTeamMember={handleSaveTeamMember}
              onDeleteTeamMember={handleDeleteTeamMember}
              onUpdateAboutText={async (newAboutText) => {
                await handleSaveHomeContent({ ...homeContent, aboutText: newAboutText });
              }}
            />
          </Suspense>
        )}

        {/* TAB 2: BOUTIQUE & VENTE */}
        {activeTab === "shop" && (
          <div className="space-y-8 animate-fadeIn">
            {/* Hero Search Banner */}
            <Hero
              shopInfo={shopInfo}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              totalProductsCount={products.length}
            />

            {/* Sous-page Légale intégrée (CGV, Remboursement & Retour, Mode de paiement) */}
            <Suspense fallback={null}>
              <BoutiqueLegalSection />
            </Suspense>

            {/* Controls Bar: Categories & Quick Filters */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-white/10 pb-6">
              <div>
                <h2 className="flex items-center gap-2 font-['Orbitron'] text-xl font-bold text-white sm:text-2xl">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#FF4438]" />
                  CATALOGUE DISPONIBLE ({filteredProducts.length})
                </h2>
                <p className="font-['JetBrains_Mono'] text-xs text-[#7C8798] mt-1">
                  Sélectionnez vos articles et passez commande directement sur WhatsApp.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {/* In stock toggle */}
                <button
                  onClick={() => setOnlyInStock(!onlyInStock)}
                  className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-['JetBrains_Mono'] text-xs transition ${
                    onlyInStock
                      ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-400"
                      : "border-white/10 bg-white/5 text-[#7C8798] hover:text-white"
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      onlyInStock ? "bg-emerald-400" : "bg-[#7C8798]"
                    }`}
                  />
                  <span>En stock uniquement</span>
                </button>

                {/* Sort Selector */}
                <div className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 font-['JetBrains_Mono'] text-xs text-[#7C8798]">
                  <ArrowUpDown size={13} className="text-[#3E9BFF]" />
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SortOption)}
                    className="bg-transparent text-xs text-[#D6DCE6] focus:outline-none cursor-pointer"
                  >
                    <option value="recent" className="bg-[#12151E] text-white">Nouveautés</option>
                    <option value="featured" className="bg-[#12151E] text-white">Sélection en vedette</option>
                    <option value="price-asc" className="bg-[#12151E] text-white">Prix croissant</option>
                    <option value="price-desc" className="bg-[#12151E] text-white">Prix décroissant</option>
                    <option value="name-asc" className="bg-[#12151E] text-white">Nom (A-Z)</option>
                  </select>
                </div>

                {/* Admin Add Button */}
                {isAdmin && (
                  <button
                    onClick={() => {
                      setEditingProduct(null);
                      setIsProductFormOpen(true);
                    }}
                    className="flex items-center gap-1.5 rounded-lg border border-[#FF4438]/50 bg-[#FF4438] px-3.5 py-1.5 font-['JetBrains_Mono'] text-xs font-bold text-white shadow-[0_0_15px_rgba(255,68,56,0.3)] transition hover:bg-[#ff6459] active:scale-95"
                  >
                    <Plus size={15} />
                    <span>Ajouter un article</span>
                  </button>
                )}
              </div>
            </div>

            {/* Category Chips Bar */}
            <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-none">
              {categories.map((cat) => {
                const count =
                  cat === "Tous"
                    ? products.length
                    : products.filter((p) => p.category === cat).length;
                const isActive = selectedCategory === cat;

                return (
                  <button
                    key={cat}
                    onClick={() => setSelectedCategory(cat)}
                    className={`flex flex-shrink-0 items-center gap-2 rounded-md border px-4 py-2 font-['JetBrains_Mono'] text-xs font-semibold transition ${
                      isActive
                        ? "border-[#FF4438] bg-[#FF4438]/15 text-[#FF4438] shadow-[0_0_12px_rgba(255,68,56,0.2)]"
                        : "border-white/10 bg-[#12151E] text-[#7C8798] hover:border-[#3E9BFF]/40 hover:text-white"
                    }`}
                  >
                    <span>{cat}</span>
                    <span
                      className={`rounded-full px-1.5 py-0.2 text-[10px] ${
                        isActive
                          ? "bg-[#FF4438]/30 text-white"
                          : "bg-white/5 text-[#7C8798]"
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Products Grid */}
            {filteredProducts.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-white/15 bg-[#12151E]/40 p-12 text-center">
                <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full border border-white/10 bg-white/5 text-[#7C8798]">
                  <Package size={30} />
                </div>
                <h3 className="font-['Orbitron'] text-base font-bold text-white">
                  Aucun article trouvé
                </h3>
                <p className="mt-1 max-w-sm text-xs text-[#7C8798]">
                  {searchQuery
                    ? `Aucun résultat pour "${searchQuery}". Essayez un autre mot-clé.`
                    : "Aucun produit ne correspond aux filtres sélectionnés."}
                </p>
                {(searchQuery || selectedCategory !== "Tous" || onlyInStock) && (
                  <button
                    onClick={() => {
                      setSearchQuery("");
                      setSelectedCategory("Tous");
                      setOnlyInStock(false);
                    }}
                    className="mt-4 rounded-lg border border-[#3E9BFF]/40 bg-[#3E9BFF]/10 px-4 py-2 font-['JetBrains_Mono'] text-xs text-[#3E9BFF] hover:bg-[#3E9BFF]/20"
                  >
                    Réinitialiser les filtres
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {filteredProducts.map((product, idx) => (
                  <ScrollReveal key={product.id} delay={(idx % 6) * 60} direction="up">
                    <ProductCard
                      product={product}
                      shopInfo={shopInfo}
                      isAdmin={isAdmin}
                      onSelect={(p) => {
                        setSelectedProduct(p);
                        pushCleanHistory("shop", { product: p });
                      }}
                      onAddToCart={(p) => handleAddToCart(p, 1)}
                      onEdit={(p) => {
                        setEditingProduct(p);
                        setIsProductFormOpen(true);
                      }}
                      onDelete={(p) => setProductToDelete(p)}
                    />
                  </ScrollReveal>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: NOS ACTIVITES */}
        {activeTab === "activities" && (
          <Suspense fallback={<TabLoadingFallback />}>
            <ActivitiesTab
              homeContent={homeContent}
              shopInfo={shopInfo}
              isAdmin={isAdmin}
              activities={activities}
              onUpdateActivities={handleUpdateActivities}
              activitiesBanner={activitiesBanner}
              onUpdateActivitiesBanner={handleUpdateActivitiesBanner}
              onOpenLogin={() => setIsLoginOpen(true)}
              onNavigateTab={(tabId) => navigateToTab(tabId)}
            />
          </Suspense>
        )}

        {/* TAB 4: HG EVENT (Official 6 Events, Archives & Flyers) */}
        {activeTab === "events" && (
          <Suspense fallback={<TabLoadingFallback />}>
            <HgEventTab
              events={hgEvents}
              shopInfo={shopInfo}
              isAdmin={isAdmin}
              onUpdateEvents={handleUpdateHgEvents}
              onOpenLogin={() => setIsLoginOpen(true)}
            />
          </Suspense>
        )}

        {/* TAB 5: HG CAMPUS */}
        {activeTab === "campus" && (
          <Suspense fallback={<TabLoadingFallback />}>
            <CampusTab
              shopInfo={shopInfo}
              isAdmin={isAdmin}
            />
          </Suspense>
        )}

        {/* TAB 6: HG SERVICE & RÉPARATION */}
        {(activeTab === "service" || activeTab === "repair") && (
          <Suspense fallback={<TabLoadingFallback />}>
            <ServiceTab
              services={repairServices}
              shopInfo={shopInfo}
              isAdmin={isAdmin}
              onOpenAddService={() => {
                setEditingRepairService(null);
                setIsRepairModalOpen(true);
              }}
              onEditService={(srv) => {
                setEditingRepairService(srv);
                setIsRepairModalOpen(true);
              }}
              onDeleteService={(srv) => setRepairToDelete(srv)}
            />
          </Suspense>
        )}

        {/* ESPORT & TOURNOIS (Accès direct) */}
        {activeTab === "esport" && (
          <ErrorBoundary fallbackTitle="Module E-Sport temporairement indisponible">
            <Suspense fallback={<TabLoadingFallback />}>
              <EsportTab
                tournaments={tournaments}
                shopInfo={shopInfo}
                isAdmin={isAdmin}
                onUnlockAdmin={(tok) => handleSetIsAdmin(true, tok)}
                onLogoutAdmin={() => handleSetIsAdmin(false)}
                registrations={esportRegistrations}
                onUpdateRegistrations={handleUpdateRegistrations}
                targetTournamentId={targetTournamentId}
                onClearTargetTournament={() => setTargetTournamentId(null)}
                initialSubView={esportInitialSubView}
                onSubViewChange={(v) => setEsportInitialSubView(v as any)}
                onOpenAddTournament={() => {
                  setEditingTournament(null);
                  setIsTournamentModalOpen(true);
                }}
                onEditTournament={(t) => {
                  setEditingTournament(t);
                  setIsTournamentModalOpen(true);
                }}
                onDeleteTournament={(t) => setTournamentToDelete(t)}
              />
            </Suspense>
          </ErrorBoundary>
        )}

        {/* TAB 6.5: ACTUALITÉS & GUIDES GAMING (SEO Blog & FAQ) */}
        {activeTab === "blog" && (
          <Suspense fallback={<TabLoadingFallback />}>
            <BlogTab
              shopInfo={shopInfo}
              selectedSlug={selectedArticleSlug}
              onSelectArticle={(slug) => navigateToTab("blog", { articleSlug: slug })}
              onNavigateTab={(tabId) => navigateToTab(tabId)}
            />
          </Suspense>
        )}

        {/* TAB 7: HOUSE GAME AI CENTER (Admin Hub) */}
        {activeTab === "ai-center" && (
          <ErrorBoundary fallbackTitle="Module AI Center temporairement indisponible">
            <Suspense fallback={<TabLoadingFallback />}>
              <AiCenterTab
                isAdmin={isAdmin}
                adminToken={adminToken}
                shopInfo={shopInfo}
                aiConfig={aiConfig}
                knowledgeItems={aiKnowledge}
                conversations={aiConversations}
                campaigns={aiCampaigns}
                roles={aiRoles}
                products={products}
                repairServices={repairServices}
                events={events}
                tournaments={tournaments}
                activities={activities}
                venuePhotos={venuePhotos}
                teamMembers={teamMembers}
              />
            </Suspense>
          </ErrorBoundary>
        )}

        {/* TAB 8: STATISTIQUES VISITEURS (Admin Only) */}
        {isAdmin && activeTab === "stats" && (
          <ErrorBoundary fallbackTitle="Module Statistiques temporairement indisponible">
            <Suspense fallback={<TabLoadingFallback />}>
              <AdminStatsTab
                isAdmin={isAdmin}
                products={products}
                tournaments={tournaments}
                registrations={esportRegistrations}
                repairServices={repairServices}
                events={events}
                aiConversations={aiConversations}
              />
            </Suspense>
          </ErrorBoundary>
        )}

        {/* DYNAMIC CUSTOM TABS */}
        {currentActiveCustomTab && (
          <Suspense fallback={<TabLoadingFallback />}>
            <CustomTabContent
              tab={currentActiveCustomTab}
              shopInfo={shopInfo}
              isAdmin={isAdmin}
              onOpenAddItem={() => {
                setEditingCustomTabItem(null);
                setIsCustomTabItemModalOpen(true);
              }}
              onEditItem={(item) => {
                setEditingCustomTabItem(item);
                setIsCustomTabItemModalOpen(true);
              }}
              onDeleteItem={(itemId) =>
                setItemToDelete({ tabId: currentActiveCustomTab.id, itemId })
              }
              onEditTabDetails={() => {
                setEditingCustomTab(currentActiveCustomTab);
                setIsCustomTabModalOpen(true);
              }}
              onDeleteTab={() => setCustomTabToDelete(currentActiveCustomTab)}
            />
          </Suspense>
        )}
        </div>
      </main>

      {/* Footer */}
      <Footer
        shopInfo={shopInfo}
        isAdmin={isAdmin}
        socialLinks={homeContent.socialLinks}
        onOpenLogin={() => setIsLoginOpen(true)}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onNavigateTab={(tabId) => navigateToTab(tabId)}
      />

      {/* ================= MODALS SECTION (mounted & fetched only when opened) ================= */}

      {selectedProduct && (
        <Suspense fallback={null}>
          <ProductDetailModal
            product={selectedProduct}
            shopInfo={shopInfo}
            isAdmin={isAdmin}
            onClose={() => {
              setSelectedProduct(null);
              pushCleanHistory("shop");
            }}
            onAddToCart={handleAddToCart}
            onEdit={(p) => {
              setEditingProduct(p);
              setIsProductFormOpen(true);
            }}
            onDelete={(p) => setProductToDelete(p)}
          />
        </Suspense>
      )}

      {isCartOpen && (
        <Suspense fallback={null}>
          <CartDrawer
            isOpen={isCartOpen}
            onClose={() => setIsCartOpen(false)}
            items={cart}
            shopInfo={shopInfo}
            onUpdateQuantity={handleUpdateCartQuantity}
            onRemoveItem={handleRemoveCartItem}
            onClearCart={handleClearCart}
          />
        </Suspense>
      )}

      {isLoginOpen && (
        <Suspense fallback={null}>
          <LoginModal
            isOpen={isLoginOpen}
            onClose={() => setIsLoginOpen(false)}
            onSuccess={(tok) => handleSetIsAdmin(true, tok)}
            expectedPin={shopInfo.adminPin || "4826"}
          />
        </Suspense>
      )}

      {isProductFormOpen && (
        <Suspense fallback={null}>
          <ProductFormModal
            isOpen={isProductFormOpen}
            onClose={() => setIsProductFormOpen(false)}
            onSave={handleSaveProduct}
            editingProduct={editingProduct}
            existingCategories={categories.filter((c) => c !== "Tous")}
            currency={shopInfo.currency}
          />
        </Suspense>
      )}

      {isSettingsOpen && (
        <Suspense fallback={null}>
          <ShopSettingsModal
            isOpen={isSettingsOpen}
            onClose={() => setIsSettingsOpen(false)}
            shopInfo={shopInfo}
            onSaveShopInfo={handleSaveShopInfo}
            products={products}
            onRestoreProducts={handleRestoreProducts}
            onMergeProducts={handleMergeProducts}
          />
        </Suspense>
      )}

      {isEditHomeOpen && (
        <Suspense fallback={null}>
          <HomeContentModal
            isOpen={isEditHomeOpen}
            onClose={() => setIsEditHomeOpen(false)}
            homeContent={homeContent}
            onSave={handleSaveHomeContent}
          />
        </Suspense>
      )}

      {isRepairModalOpen && (
        <Suspense fallback={null}>
          <RepairServiceModal
            isOpen={isRepairModalOpen}
            onClose={() => {
              setIsRepairModalOpen(false);
              setEditingRepairService(null);
            }}
            onSave={handleSaveRepairService}
            editingService={editingRepairService}
          />
        </Suspense>
      )}

      {isEventModalOpen && (
        <Suspense fallback={null}>
          <GamingEventModal
            isOpen={isEventModalOpen}
            onClose={() => {
              setIsEventModalOpen(false);
              setEditingEvent(null);
            }}
            onSave={handleSaveEvent}
            editingEvent={editingEvent}
          />
        </Suspense>
      )}

      {isTournamentModalOpen && (
        <Suspense fallback={null}>
          <TournamentModal
            isOpen={isTournamentModalOpen}
            onClose={() => {
              setIsTournamentModalOpen(false);
              setEditingTournament(null);
            }}
            onSave={handleSaveTournament}
            editingTournament={editingTournament}
          />
        </Suspense>
      )}

      {isCustomTabModalOpen && (
        <Suspense fallback={null}>
          <CustomTabModal
            isOpen={isCustomTabModalOpen}
            onClose={() => {
              setIsCustomTabModalOpen(false);
              setEditingCustomTab(null);
            }}
            onSave={handleSaveCustomTab}
            editingTab={editingCustomTab}
          />
        </Suspense>
      )}

      {isCustomTabItemModalOpen && (
        <Suspense fallback={null}>
          <CustomTabItemModal
            isOpen={isCustomTabItemModalOpen}
            onClose={() => {
              setIsCustomTabItemModalOpen(false);
              setEditingCustomTabItem(null);
            }}
            onSave={handleSaveCustomTabItem}
            editingItem={editingCustomTabItem}
            tabTitle={currentActiveCustomTab?.title || "Onglet"}
          />
        </Suspense>
      )}

      {/* ================= DELETE CONFIRMATIONS ================= */}

      {/* Delete Product */}
      {productToDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setProductToDelete(null);
          }}
        >
          <div className="w-full max-w-sm rounded-xl border border-red-500/30 bg-[#12151E] p-6 shadow-2xl">
            <h3 className="font-['Orbitron'] text-base font-bold text-white mb-2">
              SUPPRIMER L'ARTICLE ?
            </h3>
            <p className="font-['Chakra_Petch'] text-xs text-[#7C8798] mb-6">
              Êtes-vous sûr de vouloir supprimer définitivement <strong className="text-white">"{productToDelete.name}"</strong> du catalogue ?
            </p>
            <div className="flex justify-end gap-3 font-['JetBrains_Mono'] text-xs font-bold">
              <button
                onClick={() => setProductToDelete(null)}
                className="rounded-lg px-4 py-2 text-[#7C8798] hover:text-white"
              >
                Annuler
              </button>
              <button
                onClick={() => handleDeleteProduct(productToDelete)}
                className="rounded-lg bg-[#FF4438] px-4 py-2 text-white shadow-[0_0_15px_rgba(255,68,56,0.4)] hover:bg-[#ff6459]"
              >
                Confirmer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Repair Service */}
      {repairToDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setRepairToDelete(null);
          }}
        >
          <div className="w-full max-w-sm rounded-xl border border-red-500/30 bg-[#12151E] p-6 shadow-2xl">
            <h3 className="font-['Orbitron'] text-base font-bold text-white mb-2">
              SUPPRIMER LE SERVICE ?
            </h3>
            <p className="font-['Chakra_Petch'] text-xs text-[#7C8798] mb-6">
              Supprimer le forfait de réparation <strong className="text-white">"{repairToDelete.title}"</strong> ?
            </p>
            <div className="flex justify-end gap-3 font-['JetBrains_Mono'] text-xs font-bold">
              <button
                onClick={() => setRepairToDelete(null)}
                className="rounded-lg px-4 py-2 text-[#7C8798] hover:text-white"
              >
                Annuler
              </button>
              <button
                onClick={() => handleDeleteRepairService(repairToDelete)}
                className="rounded-lg bg-red-600 px-4 py-2 text-white shadow-[0_0_15px_rgba(239,68,68,0.4)] hover:bg-red-500"
              >
                Supprimer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Event */}
      {eventToDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setEventToDelete(null);
          }}
        >
          <div className="w-full max-w-sm rounded-xl border border-red-500/30 bg-[#12151E] p-6 shadow-2xl">
            <h3 className="font-['Orbitron'] text-base font-bold text-white mb-2">
              SUPPRIMER L'ÉVÉNEMENT ?
            </h3>
            <p className="font-['Chakra_Petch'] text-xs text-[#7C8798] mb-6">
              Supprimer l'événement <strong className="text-white">"{eventToDelete.title}"</strong> ?
            </p>
            <div className="flex justify-end gap-3 font-['JetBrains_Mono'] text-xs font-bold">
              <button
                onClick={() => setEventToDelete(null)}
                className="rounded-lg px-4 py-2 text-[#7C8798] hover:text-white"
              >
                Annuler
              </button>
              <button
                onClick={() => handleDeleteEvent(eventToDelete)}
                className="rounded-lg bg-red-600 px-4 py-2 text-white shadow-[0_0_15px_rgba(239,68,68,0.4)] hover:bg-red-500"
              >
                Supprimer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Tournament */}
      {tournamentToDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setTournamentToDelete(null);
          }}
        >
          <div className="w-full max-w-sm rounded-xl border border-red-500/30 bg-[#12151E] p-6 shadow-2xl">
            <h3 className="font-['Orbitron'] text-base font-bold text-white mb-2">
              SUPPRIMER LE TOURNOI ?
            </h3>
            <p className="font-['Chakra_Petch'] text-xs text-[#7C8798] mb-6">
              Supprimer la compétition <strong className="text-white">"{tournamentToDelete.title}"</strong> ?
            </p>
            <div className="flex justify-end gap-3 font-['JetBrains_Mono'] text-xs font-bold">
              <button
                onClick={() => setTournamentToDelete(null)}
                className="rounded-lg px-4 py-2 text-[#7C8798] hover:text-white"
              >
                Annuler
              </button>
              <button
                onClick={() => handleDeleteTournament(tournamentToDelete)}
                className="rounded-lg bg-red-600 px-4 py-2 text-white shadow-[0_0_15px_rgba(239,68,68,0.4)] hover:bg-red-500"
              >
                Supprimer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Custom Tab */}
      {customTabToDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setCustomTabToDelete(null);
          }}
        >
          <div className="w-full max-w-sm rounded-xl border border-red-500/30 bg-[#12151E] p-6 shadow-2xl">
            <h3 className="font-['Orbitron'] text-base font-bold text-white mb-2">
              SUPPRIMER L'ONGLET ?
            </h3>
            <p className="font-['Chakra_Petch'] text-xs text-[#7C8798] mb-6">
              Supprimer l'onglet personnalisé <strong className="text-white">"{customTabToDelete.title}"</strong> ainsi que tous ses éléments associés ?
            </p>
            <div className="flex justify-end gap-3 font-['JetBrains_Mono'] text-xs font-bold">
              <button
                onClick={() => setCustomTabToDelete(null)}
                className="rounded-lg px-4 py-2 text-[#7C8798] hover:text-white"
              >
                Annuler
              </button>
              <button
                onClick={() => handleDeleteCustomTab(customTabToDelete)}
                className="rounded-lg bg-red-600 px-4 py-2 text-white shadow-[0_0_15px_rgba(239,68,68,0.4)] hover:bg-red-500"
              >
                Supprimer l'onglet
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete / Hide Official Top Tab */}
      {officialTabToDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setOfficialTabToDelete(null);
          }}
        >
          <div className="w-full max-w-sm rounded-xl border border-red-500/30 bg-[#12151E] p-6 shadow-2xl">
            <h3 className="font-['Orbitron'] text-base font-bold text-white mb-2">
              SUPPRIMER CE BOUTON ?
            </h3>
            <p className="font-['Chakra_Petch'] text-xs text-[#7C8798] mb-6">
              Retirer le bouton <strong className="text-white">"{officialTabToDelete.label}"</strong> de la barre de navigation du haut ? Vous pourrez le restaurer à tout moment en mode administrateur.
            </p>
            <div className="flex justify-end gap-3 font-['JetBrains_Mono'] text-xs font-bold">
              <button
                type="button"
                onClick={() => setOfficialTabToDelete(null)}
                className="rounded-lg px-4 py-2 text-[#7C8798] hover:text-white cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => handleDeleteOfficialTab(officialTabToDelete)}
                className="rounded-lg bg-red-600 px-4 py-2 text-white shadow-[0_0_15px_rgba(239,68,68,0.4)] hover:bg-red-500 cursor-pointer"
              >
                Supprimer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Custom Tab Item */}
      {itemToDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setItemToDelete(null);
          }}
        >
          <div className="w-full max-w-sm rounded-xl border border-red-500/30 bg-[#12151E] p-6 shadow-2xl">
            <h3 className="font-['Orbitron'] text-base font-bold text-white mb-2">
              SUPPRIMER L'ÉLÉMENT ?
            </h3>
            <p className="font-['Chakra_Petch'] text-xs text-[#7C8798] mb-6">
              Êtes-vous sûr de vouloir retirer cet élément de l'onglet ?
            </p>
            <div className="flex justify-end gap-3 font-['JetBrains_Mono'] text-xs font-bold">
              <button
                onClick={() => setItemToDelete(null)}
                className="rounded-lg px-4 py-2 text-[#7C8798] hover:text-white"
              >
                Annuler
              </button>
              <button
                onClick={() => handleDeleteCustomTabItem(itemToDelete.tabId, itemToDelete.itemId)}
                className="rounded-lg bg-red-600 px-4 py-2 text-white shadow-[0_0_15px_rgba(239,68,68,0.4)] hover:bg-red-500"
              >
                Supprimer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Interactive HOUSE GAME AI Virtual Assistant (deferred post-paint) */}
      {isAiWidgetReady && (
        <Suspense fallback={null}>
          <HouseGameAiWidget
            currentTab={activeTab}
            onNavigateTab={(tabId) => {
              navigateToTab(tabId);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            shopInfo={shopInfo}
            aiConfig={aiConfig}
            conversations={aiConversations}
            isAdmin={isAdmin}
          />
        </Suspense>
      )}

      {/* Real-time Notification Alert for New E-Sport Registrations (Admin Only) */}
      {isAdmin && newRegAlert && (
        <div className="fixed bottom-6 right-6 z-50 flex max-w-md items-center gap-3.5 rounded-2xl border-2 border-emerald-400 bg-[#0E1524] p-4 shadow-[0_10px_35px_rgba(0,255,136,0.4)] backdrop-blur-xl animate-fadeIn">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/50 shadow-inner">
            <BellRing size={22} className="animate-pulse" />
          </div>
          <div className="flex-1 space-y-0.5">
            <div className="flex items-center gap-1.5 font-['Orbitron'] text-xs font-bold text-emerald-300">
              <Swords size={12} />
              <span>NOUVELLE INSCRIPTION EN DIRECT !</span>
            </div>
            <p className="font-['Chakra_Petch'] text-xs text-white leading-tight font-semibold">
              <strong className="text-emerald-400 font-['Orbitron']">{newRegAlert.gamerTag}</strong> vient de s'inscrire à « {newRegAlert.tournamentTitle} ».
            </p>
            <p className="font-['JetBrains_Mono'] text-[11px] text-slate-400">
              Tél : {newRegAlert.phone} • Statut : En attente
            </p>
          </div>
          <div className="flex flex-col gap-1.5 shrink-0">
            <button
              onClick={() => {
                setActiveTab("esport");
                setEsportInitialSubView("admin-dash");
                setNewRegAlert(null);
                window.scrollTo({ top: 350, behavior: "smooth" });
              }}
              className="rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3.5 py-1.5 font-['JetBrains_Mono'] text-xs font-bold text-white shadow-md transition active:scale-95"
            >
              Gérer
            </button>
            <button
              onClick={() => setNewRegAlert(null)}
              className="text-slate-400 hover:text-white text-[11px] font-['JetBrains_Mono'] p-1"
            >
              Fermer
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

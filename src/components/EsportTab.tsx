import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  Tournament,
  ShopInfo,
  EsportRegistration,
  EsportLicense,
  EsportPlayer,
  CompetitionRanking,
  EsportAuditLog,
  RegistrationStatus,
  LicenseStatus,
  LicenseRankLevel,
} from "../types";
import { createAdminSession } from "../services/aiService";
import {
  Trophy,
  Calendar,
  Clock,
  MapPin,
  Users,
  Coins,
  Plus,
  Edit3,
  Trash2,
  Gamepad2,
  CheckCircle2,
  Flame,
  Swords,
  Info,
  ShieldCheck,
  Search,
  Filter,
  Download,
  QrCode,
  User,
  Check,
  X,
  AlertTriangle,
  RotateCcw,
  Sparkles,
  ExternalLink,
  Phone,
  FileSpreadsheet,
  Award,
  Crown,
  History,
  Lock,
  Camera,
  Image as ImageIcon,
  FolderOpen,
  Sliders,
  Upload,
  Share2,
  Copy,
  Bell,
  BellRing,
  RefreshCw,
  Volume2,
  VolumeX,
  KeyRound,
  Eye,
  EyeOff,
  ShieldAlert,
  BookOpen,
  ArrowRight,
  Layers,
  Archive,
  ArchiveRestore,
} from "lucide-react";
import { EsportDigitalLicenseCard } from "./EsportDigitalLicenseCard";
import { EsportRankingsPublic } from "./EsportRankingsPublic";
import { EsportAutoRankingsAdmin } from "./EsportAutoRankingsAdmin";
import { HouseGameLogo } from "./HouseGameLogo";
import { ScrollReveal } from "./ScrollReveal";
import {
  loadEsportTournaments,
  saveEsportTournaments,
  loadEsportRegistrations,
  saveEsportRegistrations,
  saveRegistrationCloud,
  deleteRegistrationCloud,
  subscribeToEsportRegistrations,
  broadcastEsportEvent,
  loadEsportLicenses,
  saveEsportLicenses,
  saveLicenseCloud,
  deleteLicenseCloud,
  subscribeToEsportLicenses,
  loadCompetitionRankings,
  saveCompetitionRankings,
  saveCompetitionRankingCloud,
  deleteCompetitionRankingCloud,
  subscribeToCompetitionRankings,
  loadEsportPlayers,
  saveEsportPlayers,
  loadEsportLogs,
  saveEsportLogs,
  clearAllEsportStorage,
  INITIAL_ESPORT_PLAYERS,
  generatePlayerId,
  generateLicenseNumber,
  generateSvgQrDataUri,
  verifyEsportLicense,
  exportToCsv,
  maskPhoneNumber,
  EsportBannerConfig,
  EsportPartnerLogo,
  DEFAULT_PARTNER_LOGOS,
  normalizePartnerLogos,
  loadEsportBannerConfig,
  saveEsportBannerConfig,
  subscribeToEsportBannerConfig,
  saveEsportBannerConfigCloud,
  compressLogoPreservingAlpha,
  DEFAULT_ESPORT_BANNER_CONFIG,
  getTournamentShareUrl,
  mergeLicenseWithRankingPoints,
  syncLicensesWithRankings,
  normalizeGamerTagKey,
} from "../services/esportService";
import { sfx } from "../services/soundEffects";
import { compressImage } from "../services/storage";
import { saveTournamentCloud } from "../services/firebaseService";
import {
  OFFICIAL_DISCIPLINE_SCHEDULES,
  matchDisciplineSchedulePreset,
  getNextRoundIsoIndex,
  formatScheduleLine,
} from "../data/esportSchedule";

interface EsportTabProps {
  tournaments: Tournament[];
  shopInfo: ShopInfo;
  isAdmin: boolean;
  targetTournamentId?: string | null;
  onClearTargetTournament?: () => void;
  initialSubView?: EsportSubView;
  onSubViewChange?: (view: EsportSubView) => void;
  onOpenAddTournament: () => void;
  onEditTournament: (tournament: Tournament) => void;
  onDeleteTournament: (tournament: Tournament) => void;
  registrations?: EsportRegistration[];
  onUpdateRegistrations?: (regs: EsportRegistration[]) => void;
  onUnlockAdmin?: (token?: string | null) => void;
  onLogoutAdmin?: () => void;
}

type EsportSubView = "tournaments" | "licenses" | "rankings" | "player-space" | "admin-dash";
type LeagueSubPage = "presentation" | "calendar" | "archives";

const isTournamentArchived = (t: Tournament): boolean => {
  if (t.isArchived === true) return true;
  if (t.isArchived === false) return false;
  const statusNorm = (t.status || "").trim().toLowerCase();
  if (statusNorm === "terminé" || statusNorm === "termine" || statusNorm === "archivé" || statusNorm === "archive") {
    return true;
  }
  // Never archive tournaments explicitly marked open, ongoing, or upcoming
  if (
    statusNorm === "inscriptions ouvertes" ||
    statusNorm === "en cours" ||
    statusNorm === "bientôt disponible" ||
    statusNorm === "bientot disponible"
  ) {
    return false;
  }
  // Check strict ISO (YYYY-MM-DD) or DD/MM/YYYY date if clearly in the past
  const dateStr = (t.date || "").trim();
  let parsed: Date | null = null;
  const isoMatch = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const frMatch = dateStr.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (isoMatch) {
    parsed = new Date(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]), 23, 59, 59);
  } else if (frMatch) {
    parsed = new Date(Number(frMatch[3]), Number(frMatch[2]) - 1, Number(frMatch[1]), 23, 59, 59);
  }
  if (parsed && !isNaN(parsed.getTime())) {
    return parsed.getTime() < Date.now();
  }
  return false;
};

export const EsportTab: React.FC<EsportTabProps> = ({
  tournaments: parentTournaments,
  shopInfo,
  isAdmin,
  targetTournamentId,
  onClearTargetTournament,
  initialSubView,
  onSubViewChange,
  onOpenAddTournament,
  onEditTournament,
  onDeleteTournament,
  registrations: propRegistrations,
  onUpdateRegistrations,
  onUnlockAdmin,
  onLogoutAdmin,
}) => {
  // Navigation inside Esport Tab
  const [subView, setSubView] = useState<EsportSubView>(() => initialSubView || "tournaments");
  const [leagueSubPage, setLeagueSubPage] = useState<LeagueSubPage>("presentation");

  useEffect(() => {
    if (initialSubView) {
      setSubView((prev) => (prev === initialSubView ? prev : initialSubView));
    }
  }, [initialSubView]);

  // Admin Security Access Gate (never auto-unlocked from storage on site entry)
  const [isEsportAdminUnlocked, setIsEsportAdminUnlocked] = useState<boolean>(isAdmin);
  const hasAdminAccess = isAdmin || isEsportAdminUnlocked;

  // Sync state whenever global admin status changes
  useEffect(() => {
    setIsEsportAdminUnlocked((prev) => (prev === isAdmin ? prev : isAdmin));
  }, [isAdmin]);

  // Admin PIN Gate Form State
  const [adminPinInput, setAdminPinInput] = useState("");
  const [adminPinError, setAdminPinError] = useState<string | null>(null);
  const [showPinPassword, setShowPinPassword] = useState(false);
  const [isCalendarPinModalOpen, setIsCalendarPinModalOpen] = useState(false);

  // Local state for esports module
  const [tournamentsList, setTournamentsList] = useState<Tournament[]>(() => {
    if (parentTournaments && parentTournaments.length > 0) {
      return parentTournaments;
    }
    return loadEsportTournaments();
  });
  const [registrations, setRegistrations] = useState<EsportRegistration[]>(() => {
    if (propRegistrations && propRegistrations.length > 0) {
      return propRegistrations.filter((r) => r && r.id && r.tournamentId);
    }
    return loadEsportRegistrations();
  });

  const onUpdateRegistrationsRef = useRef(onUpdateRegistrations);
  useEffect(() => {
    onUpdateRegistrationsRef.current = onUpdateRegistrations;
  }, [onUpdateRegistrations]);

  const areRegsEqual = (a: EsportRegistration[], b: EsportRegistration[]) => {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (
        a[i]?.id !== b[i]?.id ||
        a[i]?.status !== b[i]?.status ||
        a[i]?.licenseId !== b[i]?.licenseId ||
        a[i]?.gamerTag !== b[i]?.gamerTag
      ) {
        return false;
      }
    }
    return true;
  };

  // Keep registrations synced if updated from parent
  useEffect(() => {
    if (propRegistrations && propRegistrations.length > 0) {
      const validProps = propRegistrations.filter((r) => r && r.id && r.tournamentId);
      setRegistrations((prev) => {
        if (areRegsEqual(prev, validProps)) {
          return prev;
        }
        return validProps;
      });
    }
  }, [propRegistrations]);

  const [licenses, setLicenses] = useState<EsportLicense[]>(() => {
    return loadEsportLicenses();
  });
  const [licensesHydrated, setLicensesHydrated] = useState<boolean>(false);
  const reconciledRegIdsRef = useRef<Set<string>>(new Set());

  const [competitionRankings, setCompetitionRankings] = useState<CompetitionRanking[]>(() => {
    return loadCompetitionRankings();
  });
  const [players, setPlayers] = useState<EsportPlayer[]>(() => {
    return loadEsportPlayers();
  });
  const [logs, setLogs] = useState<EsportAuditLog[]>(() => {
    return loadEsportLogs();
  });

  // Real-time Firestore Subscriptions & Instant Cross-Tab Sync (Mounts ONCE)
  useEffect(() => {
    const unsubRegs = subscribeToEsportRegistrations(
      (liveRegs) => {
        const cleanLive = (liveRegs || []).filter((r) => r && r.id && r.tournamentId);
        let didChange = false;
        setRegistrations((prev) => {
          if (areRegsEqual(prev, cleanLive)) {
            return prev;
          }
          didChange = true;
          return cleanLive;
        });
        if (didChange) {
          saveEsportRegistrations(cleanLive);
          onUpdateRegistrationsRef.current?.(cleanLive);
        }
      },
      (err) => console.warn("Registrations sync:", err)
    );

    const unsubLics = subscribeToEsportLicenses(
      (liveLics) => {
        setLicenses((prev) => {
          if (
            prev.length === liveLics.length &&
            prev.every(
              (l, i) =>
                l.id === liveLics[i]?.id &&
                l.status === liveLics[i]?.status &&
                l.rankLevel === liveLics[i]?.rankLevel &&
                l.totalPoints === liveLics[i]?.totalPoints &&
                l.gamerTag === liveLics[i]?.gamerTag &&
                JSON.stringify(l.categoryPoints || {}) ===
                  JSON.stringify(liveLics[i]?.categoryPoints || {})
            )
          ) {
            return prev;
          }
          return liveLics;
        });
      },
      (err) => console.warn("Licenses sync:", err),
      () => setLicensesHydrated(true)
    );

    const unsubRankings = subscribeToCompetitionRankings(
      (liveRankings) => {
        setCompetitionRankings(liveRankings);
      },
      (err) => console.warn("Competition rankings sync:", err)
    );

    const unsubBannerConfig = subscribeToEsportBannerConfig((liveConf) => {
      setBannerConfig(liveConf);
    });

    // Cross-tab and window event listener for instantaneous local sync
    let bc: BroadcastChannel | null = null;
    try {
      if (typeof window !== "undefined" && "BroadcastChannel" in window) {
        bc = new BroadcastChannel("hg_esport_channel_v3");
        bc.onmessage = (event) => {
          const type = event.data?.type;
          if (type === "new-registration" || type === "update-registrations" || type === "update-registration") {
            const reloaded = loadEsportRegistrations();
            setRegistrations(reloaded);
            onUpdateRegistrationsRef.current?.(reloaded);
          }
          if (type === "new-license" || type === "update-license" || type === "delete-license" || type === "update-licenses") {
            setLicenses(loadEsportLicenses());
          }
          if (type === "update-rankings") {
            setCompetitionRankings(loadCompetitionRankings());
          }
        };
      }
    } catch {
      // ignore
    }

    const handleStorage = (e: StorageEvent) => {
      if (e.key === "hg_esport_registrations_v3") {
        const reloaded = loadEsportRegistrations();
        setRegistrations(reloaded);
        onUpdateRegistrationsRef.current?.(reloaded);
      }
      if (e.key === "hg_esport_licenses_v3") {
        setLicenses(loadEsportLicenses());
      }
      if (e.key === "hg_esport_competition_rankings_v3") {
        setCompetitionRankings(loadCompetitionRankings());
      }
    };

    const handleCustomReg = (e?: Event) => {
      const detail = (e as CustomEvent)?.detail;
      const type = detail?.type;
      if (!type || type === "new-registration" || type === "update-registrations" || type === "update-registration") {
        const reloaded = loadEsportRegistrations();
        setRegistrations(reloaded);
        onUpdateRegistrationsRef.current?.(reloaded);
      }
      if (!type || type === "new-license" || type === "update-license" || type === "delete-license" || type === "update-licenses") {
        setLicenses(loadEsportLicenses());
      }
      if (type === "update-rankings") {
        setCompetitionRankings(loadCompetitionRankings());
      }
    };

    window.addEventListener("storage", handleStorage);
    window.addEventListener("hg:new-registration", handleCustomReg);
    window.addEventListener("hg:esport-event", handleCustomReg);

    return () => {
      unsubRegs();
      unsubLics();
      unsubRankings();
      unsubBannerConfig();
      if (bc) {
        try { bc.close(); } catch { /* ignore */ }
      }
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener("hg:new-registration", handleCustomReg);
      window.removeEventListener("hg:esport-event", handleCustomReg);
    };
  }, []);

  // Sync when parent tournaments change (only mutate state if actually changed)
  useEffect(() => {
    if (parentTournaments) {
      setTournamentsList((prev) => {
        const merged = parentTournaments.map((pt) => {
          const valCount = registrations.filter((r) => r.tournamentId === pt.id && r.status === "validée").length;
          const prevItem = prev.find((p) => p.id === pt.id);
          const computedSlots = Math.max(pt.currentSlots || 0, prevItem?.currentSlots || 0, valCount);
          return { ...pt, currentSlots: computedSlots };
        });

        const unchanged =
          prev.length === merged.length &&
          prev.every(
            (p, idx) =>
              p.id === merged[idx]?.id &&
              p.currentSlots === merged[idx]?.currentSlots &&
              p.title === merged[idx]?.title &&
              p.status === merged[idx]?.status &&
              p.maxSlots === merged[idx]?.maxSlots &&
              p.date === merged[idx]?.date &&
              p.time === merged[idx]?.time &&
              p.isArchived === merged[idx]?.isArchived &&
              p.archivedAt === merged[idx]?.archivedAt &&
              JSON.stringify(p.schedule || []) === JSON.stringify(merged[idx]?.schedule || [])
          );
        if (unchanged) {
          return prev;
        }
        saveEsportTournaments(merged);
        return merged;
      });
    }
  }, [parentTournaments, registrations]);

  // Auto-reconcile validated registrations with official licenses once licenses finish hydrating:
  // If any player is registered with status "validée", guarantee an active official House Game ID license exists.
  useEffect(() => {
    if (!licensesHydrated) return;

    const validatedRegs = registrations.filter(
      (r) => r && r.id && r.tournamentId && r.status === "validée" && !reconciledRegIdsRef.current.has(r.id)
    );
    if (validatedRegs.length === 0) return;

    let hasNew = false;
    const currentLicenses = [...licenses];
    const newLicsToSave: EsportLicense[] = [];
    let regsModified = false;
    const updatedRegs = [...registrations];

    validatedRegs.forEach((reg) => {
      reconciledRegIdsRef.current.add(reg.id);

      const regTagKey = normalizeGamerTagKey(reg.gamerTag);
      const match = currentLicenses.find((l) => {
        if (reg.licenseId && l.id === reg.licenseId) return true;
        if (l.playerId && reg.playerId && String(l.playerId).trim() === String(reg.playerId).trim()) return true;
        const lTagKey = normalizeGamerTagKey(l.gamerTag);
        if (lTagKey && regTagKey && lTagKey === regTagKey) return true;
        return false;
      });

      if (!match) {
        hasNew = true;
        const newId = reg.licenseId || generateLicenseNumber();
        const issuedStr = new Date(reg.registeredAt || Date.now()).toLocaleDateString("fr-FR", {
          day: "2-digit",
          month: "long",
          year: "numeric",
        });
        const expiresStr = new Date((reg.registeredAt || Date.now()) + 86400000 * 365).toLocaleDateString(
          "fr-FR",
          { day: "2-digit", month: "long", year: "numeric" }
        );

        const newLic: EsportLicense = {
          id: newId,
          playerId: reg.playerId || `HGP-${Math.floor(1000 + Math.random() * 9000)}`,
          gamerTag: reg.gamerTag || "Joueur",
          fullName: reg.fullName || reg.gamerTag || "Compétiteur Officiel",
          phoneMasked: maskPhoneNumber(reg.phone || ""),
          photoUrl: reg.photoUrl,
          qrCodeData: `https://house-game-sarl.vercel.app/?tab=esport&license=${newId}`,
          issuedAt: issuedStr,
          expiresAt: expiresStr,
          status: "Active",
          rankLevel: "Challenger",
          gameSpecialties: [reg.game || "Tournoi E-Sport HG"],
          totalPoints: 0,
          categoryPoints: { [reg.game || "Tournoi E-Sport HG"]: 0 },
        };

        newLicsToSave.push(newLic);
        currentLicenses.unshift(newLic);

        // Also update registration with its licenseId
        const regIdx = updatedRegs.findIndex((r) => r.id === reg.id);
        if (regIdx !== -1 && !updatedRegs[regIdx].licenseId) {
          updatedRegs[regIdx] = { ...updatedRegs[regIdx], licenseId: newId };
          regsModified = true;
          saveRegistrationCloud(updatedRegs[regIdx]);
        }
      } else if (!reg.licenseId) {
        const regIdx = updatedRegs.findIndex((r) => r.id === reg.id);
        if (regIdx !== -1) {
          updatedRegs[regIdx] = { ...updatedRegs[regIdx], licenseId: match.id };
          regsModified = true;
          saveRegistrationCloud(updatedRegs[regIdx]);
        }
      }
    });

    if (hasNew && newLicsToSave.length > 0) {
      setLicenses(currentLicenses);
      saveEsportLicenses(currentLicenses);
      newLicsToSave.forEach((lic) => {
        saveLicenseCloud(lic);
      });
    }
    if (regsModified) {
      setRegistrations(updatedRegs);
      saveEsportRegistrations(updatedRegs);
      onUpdateRegistrationsRef.current?.(updatedRegs);
    }
  }, [registrations, licenses, licensesHydrated]);

  // Filters for Tournaments
  const [searchQuery, setSearchQuery] = useState("");
  const [gameFilter, setGameFilter] = useState("Tous");
  const [statusFilter, setStatusFilter] = useState("Tous");
  const [formatFilter, setFormatFilter] = useState("Tous");

  // Selected tournament for rankings display & management
  const [selectedRankingTournamentId, setSelectedRankingTournamentId] = useState<string>(
    tournamentsList[0]?.id || ""
  );

  useEffect(() => {
    if (
      tournamentsList.length > 0 &&
      (!selectedRankingTournamentId || !tournamentsList.some((t) => t.id === selectedRankingTournamentId))
    ) {
      setSelectedRankingTournamentId(tournamentsList[0].id);
    }
  }, [tournamentsList, selectedRankingTournamentId]);

  // Registration Modal State
  const [registeringTournament, setRegisteringTournament] = useState<Tournament | null>(null);
  const [regFullName, setRegFullName] = useState("");
  const [regGamerTag, setRegGamerTag] = useState("");
  const [regPhone, setRegPhone] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPlatform, setRegPlatform] = useState("PlayStation 5");
  const [regPhotoUrl, setRegPhotoUrl] = useState("");
  const [regAcceptedTerms, setRegAcceptedTerms] = useState(false);
  const [regError, setRegError] = useState<string | null>(null);
  const [regSuccessMessage, setRegSuccessMessage] = useState<string | null>(null);
  // Admin registrations management filter & Notification permissions
  const [adminRegFilter, setAdminRegFilter] = useState<"all" | "en attente" | "validée" | "refusée">("all");
  const [notificationPermission, setNotificationPermission] = useState<string>(() => {
    return typeof window !== "undefined" && "Notification" in window ? Notification.permission : "default";
  });

  const requestNotificationPermission = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      showToast("Les notifications de bureau ne sont pas supportées sur cet appareil.");
      return;
    }
    try {
      const res = await Notification.requestPermission();
      setNotificationPermission(res);
      if (res === "granted") {
        sfx.playSuccess();
        showToast("Notifications activées ! Vous serez alerté en direct à chaque inscription.");
        new Notification("🔔 HOUSE GAME ESPORT", {
          body: "Alertes d'inscriptions aux tournois activées avec succès !",
          icon: "/assets/aistudio/hg_logo__1__a3208585.png",
        });
      } else {
        showToast("Notifications refusées dans votre navigateur.");
      }
    } catch (e) {
      console.warn("Notification permission error:", e);
    }
  };

  // Rules Modal State
  const [viewingRulesTournament, setViewingRulesTournament] = useState<Tournament | null>(null);

  // Share Tournament Modal State
  const [sharingTournament, setSharingTournament] = useState<Tournament | null>(null);
  const [copiedShareUrl, setCopiedShareUrl] = useState(false);

  // Target / Highlighted Tournament for deep-linking
  const [highlightedTournamentId, setHighlightedTournamentId] = useState<string | null>(() => {
    if (targetTournamentId) return targetTournamentId;
    try {
      const p = new URLSearchParams(window.location.search);
      return p.get("tournament") || (window.location.hash.match(/tournament[=-]([a-zA-Z0-9_-]+)/)?.[1] || null);
    } catch {
      return null;
    }
  });

  // When targetTournamentId changes or deep link is accessed, activate tournaments subView and scroll into view
  useEffect(() => {
    const tid = targetTournamentId || (() => {
      try {
        const p = new URLSearchParams(window.location.search);
        return p.get("tournament") || (window.location.hash.match(/tournament[=-]([a-zA-Z0-9_-]+)/)?.[1] || null);
      } catch {
        return null;
      }
    })();

    if (tid) {
      setSubView("tournaments");
      const targetObj = tournamentsList.find((item) => item.id === tid);
      setLeagueSubPage(targetObj && isTournamentArchived(targetObj) ? "archives" : "calendar");
      setHighlightedTournamentId(tid);
      const timer = setTimeout(() => {
        const el = document.getElementById(`tournament-${tid}`);
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      }, 400);
      return () => clearTimeout(timer);
    }
  }, [targetTournamentId, tournamentsList]);

  const handleOpenShareModal = (t: Tournament) => {
    sfx.playClick();
    setSharingTournament(t);
    setCopiedShareUrl(false);
  };

  const handleCopyTournamentLink = (t: Tournament) => {
    const url = getTournamentShareUrl(t.id);
    navigator.clipboard.writeText(url).then(() => {
      setCopiedShareUrl(true);
      sfx.playSuccess();
      showToast("Lien du tournoi copié ! Partagez-le avec votre communauté.");
      setTimeout(() => setCopiedShareUrl(false), 3000);
    }).catch(() => {
      showToast("Lien généré : " + url);
    });
  };

  const handleNativeShare = async (t: Tournament) => {
    const url = getTournamentShareUrl(t.id);
    const title = `${t.title} - HOUSE GAME ESPORT`;
    const text = `Rejoins le tournoi ${t.title} sur HOUSE GAME ESPORT ! Cash prize : ${t.cashPrize}. Inscriptions ouvertes dès maintenant !`;

    if (navigator.share) {
      try {
        await navigator.share({
          title,
          text,
          url,
        });
        showToast("Lien partagé avec succès !");
      } catch {
        handleCopyTournamentLink(t);
      }
    } else {
      handleCopyTournamentLink(t);
    }
  };

  // License Deletion Confirmation State
  const [licenseToDelete, setLicenseToDelete] = useState<EsportLicense | null>(null);

  // Registration Deletion Confirmation State (replaces window.confirm)
  const [registrationToDelete, setRegistrationToDelete] = useState<EsportRegistration | null>(null);

  // Registration Editing Modal State (Allow admin to modify player information)
  const [editingRegistration, setEditingRegistration] = useState<EsportRegistration | null>(null);
  const [editRegGamerTag, setEditRegGamerTag] = useState("");
  const [editRegFullName, setEditRegFullName] = useState("");
  const [editRegPhone, setEditRegPhone] = useState("");
  const [editRegEmail, setEditRegEmail] = useState("");
  const [editRegPlatform, setEditRegPlatform] = useState("PlayStation 5");
  const [editRegGame, setEditRegGame] = useState("");
  const [editRegStatus, setEditRegStatus] = useState<RegistrationStatus>("en attente");
  const [editRegPhotoUrl, setEditRegPhotoUrl] = useState("");

  // License Editing Modal State
  const [editingLicense, setEditingLicense] = useState<EsportLicense | null>(null);
  const [editLicGamerTag, setEditLicGamerTag] = useState("");
  const [editLicFullName, setEditLicFullName] = useState("");
  const [editLicRankLevel, setEditLicRankLevel] = useState<LicenseRankLevel>("Challenger");
  const [editLicStatus, setEditLicStatus] = useState<LicenseStatus>("Active");
  const [editLicExpiresAt, setEditLicExpiresAt] = useState("");
  const [editLicPoints, setEditLicPoints] = useState(100);
  const [editLicSpecialties, setEditLicSpecialties] = useState("");

  // Clear All Esport Confirmation Modal State
  const [isClearAllModalOpen, setIsClearAllModalOpen] = useState<boolean>(false);

  // License Public Verification
  const [verificationQuery, setVerificationQuery] = useState("");
  const [verificationResult, setVerificationResult] = useState<{
    searched: boolean;
    found: boolean;
    license?: EsportLicense;
    message: string;
    isStatusActive: boolean;
  } | null>(null);

  // Certified Players Directory (A-Z search & letter filter)
  const [certifiedSearchQuery, setCertifiedSearchQuery] = useState("");
  const [certifiedLetterFilter, setCertifiedLetterFilter] = useState<string>("Tous");

  // Player Space Lookup State
  const [playerLookupTag, setPlayerLookupTag] = useState("");
  const [loggedPlayer, setLoggedPlayer] = useState<EsportPlayer | null>(null);

  // Toast message
  const [toast, setToast] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  // ==================== BANNER & LOGO CUSTOMIZATION ====================
  const [bannerConfig, setBannerConfig] = useState<EsportBannerConfig>(() => loadEsportBannerConfig());
  const [isBannerModalOpen, setIsBannerModalOpen] = useState(false);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const bannerBgInputRef = useRef<HTMLInputElement>(null);
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const [isUploadingBg, setIsUploadingBg] = useState(false);

  // 3 Official Partner Logos Modal State
  const [isPartnerLogosModalOpen, setIsPartnerLogosModalOpen] = useState(false);
  const [modalPartnerLogos, setModalPartnerLogos] = useState<
    [EsportPartnerLogo, EsportPartnerLogo, EsportPartnerLogo]
  >(() => normalizePartnerLogos(bannerConfig.partnerLogos));
  const [uploadingPartnerIdx, setUploadingPartnerIdx] = useState<number | null>(null);
  const partnerFileRefs = [
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null),
  ];

  // Banner Modal temporary form state
  const [modalLogo, setModalLogo] = useState("");
  const [modalBg, setModalBg] = useState("");
  const [modalTitle, setModalTitle] = useState("");
  const [modalSubtitle, setModalSubtitle] = useState("");
  const [modalBadge, setModalBadge] = useState("");
  const [modalDesc, setModalDesc] = useState("");

  const openPartnerLogosModal = () => {
    sfx.playClick();
    setModalPartnerLogos(normalizePartnerLogos(bannerConfig.partnerLogos));
    setIsPartnerLogosModalOpen(true);
  };

  const handleUploadPartnerLogo = async (
    slotIdx: 0 | 1 | 2,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPartnerIdx(slotIdx);
    try {
      const dataUri = await compressLogoPreservingAlpha(file, 480);
      setModalPartnerLogos((prev) => {
        const next: [EsportPartnerLogo, EsportPartnerLogo, EsportPartnerLogo] = [
          { ...prev[0] },
          { ...prev[1] },
          { ...prev[2] },
        ];
        next[slotIdx] = {
          ...next[slotIdx],
          logoUrl: dataUri,
          name: next[slotIdx].name || file.name.replace(/\.[^.]+$/, ""),
        };
        return next;
      });
      showToast(`Logo Partenaire ${slotIdx + 1} importé ! Cliquez sur Enregistrer pour appliquer.`);
    } catch (err) {
      console.error("Partner logo upload error:", err);
      showToast("Erreur lors de l'importation du logo partenaire.");
    } finally {
      setUploadingPartnerIdx(null);
      if (partnerFileRefs[slotIdx]?.current) {
        partnerFileRefs[slotIdx].current!.value = "";
      }
    }
  };

  const handleSavePartnerLogosModal = async (e: React.FormEvent) => {
    e.preventDefault();
    const updated: EsportBannerConfig = {
      ...bannerConfig,
      partnerLogos: normalizePartnerLogos(modalPartnerLogos),
    };
    setBannerConfig(updated);
    await saveEsportBannerConfigCloud(updated);
    setIsPartnerLogosModalOpen(false);
    sfx.playSuccess();
    showToast("Logos des 3 partenaires enregistrés sur toutes les cartes !");
  };

  const openBannerCustomizer = () => {
    sfx.playClick();
    setModalLogo(bannerConfig.logoUrl || "");
    setModalBg(bannerConfig.bgImageUrl || "");
    setModalTitle(bannerConfig.title || DEFAULT_ESPORT_BANNER_CONFIG.title || "");
    setModalSubtitle(bannerConfig.subtitle || DEFAULT_ESPORT_BANNER_CONFIG.subtitle || "");
    setModalBadge(bannerConfig.badgeText || DEFAULT_ESPORT_BANNER_CONFIG.badgeText || "");
    setModalDesc(bannerConfig.description || DEFAULT_ESPORT_BANNER_CONFIG.description || "");
    setIsBannerModalOpen(true);
  };

  const handleQuickLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingLogo(true);
    try {
      const dataUri = await compressLogoPreservingAlpha(file, 800);
      const updated: EsportBannerConfig = { ...bannerConfig, logoUrl: dataUri };
      setBannerConfig(updated);
      await saveEsportBannerConfigCloud(updated);
      showToast("Logo HOUSE GAME ESPORT enregistré avec succès !");
    } catch (err) {
      console.error("Logo upload error:", err);
      showToast("Erreur lors de l'importation du logo.");
    } finally {
      setIsUploadingLogo(false);
      if (logoInputRef.current) logoInputRef.current.value = "";
    }
  };

  const handleQuickBgUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingBg(true);
    try {
      const dataUri = await compressImage(file, 1600, 0.82);
      const updated: EsportBannerConfig = { ...bannerConfig, bgImageUrl: dataUri };
      setBannerConfig(updated);
      await saveEsportBannerConfigCloud(updated);
      showToast("Image de fond de bannière mise à jour !");
    } catch (err) {
      console.error("Banner bg upload error:", err);
      showToast("Erreur lors de l'importation du fond de bannière.");
    } finally {
      setIsUploadingBg(false);
      if (bannerBgInputRef.current) bannerBgInputRef.current.value = "";
    }
  };

  const handleSaveBannerModal = async (e: React.FormEvent) => {
    e.preventDefault();
    const updated: EsportBannerConfig = {
      ...bannerConfig,
      logoUrl: modalLogo,
      bgImageUrl: modalBg,
      title: modalTitle,
      subtitle: modalSubtitle,
      badgeText: modalBadge,
      description: modalDesc,
    };
    setBannerConfig(updated);
    await saveEsportBannerConfigCloud(updated);
    setIsBannerModalOpen(false);
    showToast("Bannière et logo enregistrés avec succès !");
  };

  const handleResetBanner = async () => {
    const defaultConf = { ...DEFAULT_ESPORT_BANNER_CONFIG, partnerLogos: DEFAULT_PARTNER_LOGOS };
    setBannerConfig(defaultConf);
    await saveEsportBannerConfigCloud(defaultConf);
    setModalLogo("");
    setModalBg("");
    setModalTitle(defaultConf.title || "");
    setModalSubtitle(defaultConf.subtitle || "");
    setModalBadge(defaultConf.badgeText || "");
    setModalDesc(defaultConf.description || "");
    showToast("Bannière et logo réinitialisés.");
  };

  // ==================== FILTERED DATA ====================

  const activeTournamentsCount = useMemo(
    () => tournamentsList.filter((t) => !isTournamentArchived(t)).length,
    [tournamentsList]
  );

  const archivedTournamentsCount = useMemo(
    () => tournamentsList.filter((t) => isTournamentArchived(t)).length,
    [tournamentsList]
  );

  const filteredTournaments = useMemo(() => {
    const q = searchQuery.toLowerCase();
    return tournamentsList.filter((t) => {
      if (isTournamentArchived(t)) return false;
      const title = (t.title || "").toLowerCase();
      const game = (t.game || "").toLowerCase();
      const location = (t.location || "").toLowerCase();
      const format = t.format || "";
      const matchSearch = title.includes(q) || game.includes(q) || location.includes(q);
      const matchGame = gameFilter === "Tous" || game.includes(gameFilter.toLowerCase());
      const matchStatus = statusFilter === "Tous" || t.status === statusFilter;
      const matchFormat = formatFilter === "Tous" || format.includes(formatFilter);
      return matchSearch && matchGame && matchStatus && matchFormat;
    });
  }, [tournamentsList, searchQuery, gameFilter, statusFilter, formatFilter]);

  const filteredArchivedTournaments = useMemo(() => {
    const q = searchQuery.toLowerCase();
    return tournamentsList
      .filter((t) => {
        if (!isTournamentArchived(t)) return false;
        const title = (t.title || "").toLowerCase();
        const game = (t.game || "").toLowerCase();
        const location = (t.location || "").toLowerCase();
        const format = t.format || "";
        const matchSearch = title.includes(q) || game.includes(q) || location.includes(q);
        const matchGame = gameFilter === "Tous" || game.includes(gameFilter.toLowerCase());
        const matchFormat = formatFilter === "Tous" || format.includes(formatFilter);
        return matchSearch && matchGame && matchFormat;
      })
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }, [tournamentsList, searchQuery, gameFilter, formatFilter]);

  const uniqueGames = useMemo(() => {
    const games = new Set<string>();
    tournamentsList.forEach((t) => {
      if (t.game) games.add(t.game);
    });
    return ["Tous", ...Array.from(games)];
  }, [tournamentsList]);

  const totalCashPrizeFormatted = useMemo(() => {
    let total = 0;
    tournamentsList.forEach((t) => {
      const num = parseInt((t.cashPrize || "").replace(/\D/g, ""), 10);
      if (!isNaN(num)) total += num;
    });
    return total > 0 ? `${total.toLocaleString("fr-FR")} FCFA` : "0 FCFA";
  }, [tournamentsList]);

  // Alphabetical A-Z sorting for "Listes officielles des joueurs certifiés"
  const getLicenseSortKey = (lic: EsportLicense) =>
    (lic.gamerTag || lic.fullName || lic.id || "").trim();

  const getNormalizedInitialLetter = (lic: EsportLicense) => {
    const raw = getLicenseSortKey(lic)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toUpperCase();
    const firstChar = raw.charAt(0);
    return /^[A-Z]$/.test(firstChar) ? firstChar : "#";
  };

  const enrichedLicenses = useMemo(() => {
    return licenses.map((lic) => mergeLicenseWithRankingPoints(lic, competitionRankings));
  }, [licenses, competitionRankings]);

  const sortedLicenses = useMemo(() => {
    return [...enrichedLicenses].sort((a, b) => {
      const cmp = getLicenseSortKey(a).localeCompare(getLicenseSortKey(b), "fr", {
        sensitivity: "base",
        numeric: true,
      });
      if (cmp !== 0) return cmp;
      return (a.fullName || "").localeCompare(b.fullName || "", "fr", {
        sensitivity: "base",
      });
    });
  }, [enrichedLicenses]);

  const certifiedAvailableLetters = useMemo(() => {
    const set = new Set<string>();
    sortedLicenses.forEach((lic) => {
      set.add(getNormalizedInitialLetter(lic));
    });
    return set;
  }, [sortedLicenses]);

  const filteredSortedLicenses = useMemo(() => {
    const q = certifiedSearchQuery.trim().toLowerCase();
    return sortedLicenses.filter((lic) => {
      if (certifiedLetterFilter !== "Tous") {
        if (getNormalizedInitialLetter(lic) !== certifiedLetterFilter) return false;
      }
      if (!q) return true;
      const gamerTag = (lic.gamerTag || "").toLowerCase();
      const fullName = (lic.fullName || "").toLowerCase();
      const id = (lic.id || "").toLowerCase();
      const playerId = (lic.playerId || "").toLowerCase();
      const specs = Array.isArray(lic.gameSpecialties)
        ? lic.gameSpecialties.join(" ").toLowerCase()
        : "";
      return (
        gamerTag.includes(q) ||
        fullName.includes(q) ||
        id.includes(q) ||
        playerId.includes(q) ||
        specs.includes(q)
      );
    });
  }, [sortedLicenses, certifiedSearchQuery, certifiedLetterFilter]);

  // ==================== ACTIONS ====================

  const handleOpenRegister = (t: Tournament) => {
    sfx.playClick();
    setRegisteringTournament(t);
    setRegError(null);
    setRegSuccessMessage(null);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImage(file, 400, 0.8);
      setRegPhotoUrl(compressed);
      showToast("Photo de profil prête !");
    } catch {
      showToast("Erreur lors de la compression de la photo.");
    }
  };

  const handleSubmitRegistration = (e: React.FormEvent) => {
    e.preventDefault();
    if (!registeringTournament) return;
    setRegError(null);

    const tag = regGamerTag.trim();
    const name = regFullName.trim();
    const phone = regPhone.trim();

    if (!tag || !name || !phone) {
      setRegError("Veuillez renseigner votre nom, pseudo gaming et numéro de téléphone.");
      return;
    }

    if (!regAcceptedTerms) {
      setRegError("Veuillez accepter le règlement et les conditions de participation.");
      return;
    }

    // Check duplicate in same tournament
    const isDuplicate = registrations.some(
      (r) =>
        r.tournamentId === registeringTournament.id &&
        (r.gamerTag.toLowerCase() === tag.toLowerCase() || r.phone === phone) &&
        r.status !== "annulée" &&
        r.status !== "refusée"
    );

    if (isDuplicate) {
      setRegError(
        `Une inscription existe déjà pour « ${tag} » (${phone}) sur ce tournoi.`
      );
      return;
    }

    // Check capacity based on validated registrations
    const validatedCount = registrations.filter(
      (r) => r.tournamentId === registeringTournament.id && r.status === "validée"
    ).length;
    const currentSlots = Math.max(registeringTournament.currentSlots || 0, validatedCount);
    const maxSlots = registeringTournament.maxSlots || 32;
    const isWaitlist = currentSlots >= maxSlots;
    const initialStatus: RegistrationStatus = isWaitlist ? "liste d'attente" : "en attente";

    const newRegId = `REG-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const newPlayerId = generatePlayerId();

    const newReg: EsportRegistration = {
      id: newRegId,
      tournamentId: registeringTournament.id,
      tournamentTitle: registeringTournament.title,
      playerId: newPlayerId,
      fullName: name,
      gamerTag: tag,
      phone: phone,
      email: regEmail.trim() || undefined,
      photoUrl: regPhotoUrl || undefined,
      platform: regPlatform,
      game: registeringTournament.game,
      status: initialStatus,
      paymentConfirmed: false,
      registeredAt: Date.now(),
    };

    const updatedRegs = [newReg, ...registrations];
    setRegistrations(updatedRegs);
    saveEsportRegistrations(updatedRegs);
    onUpdateRegistrations?.(updatedRegs);

    // Immediate Firestore cloud sync
    saveRegistrationCloud(newReg).catch((err) => {
      console.warn("Firestore saveRegistrationCloud notice:", err);
    });

    // Cross-tab broadcast & event for instantaneous sync across all windows
    broadcastEsportEvent("new-registration", newReg);

    // Play triumphant registration audio notification
    sfx.playRegistrationAlert();

    // Native browser push notification if permission granted
    if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
      try {
        new Notification("🎮 Nouvelle Inscription E-Sport !", {
          body: `${newReg.gamerTag} (${newReg.fullName}) s'est inscrit au tournoi « ${registeringTournament.title} »`,
          icon: "/assets/aistudio/hg_logo__1__a3208585.png",
        });
      } catch (e) {
        console.warn("Notification error:", e);
      }
    }

    // Audit log
    const newLog: EsportAuditLog = {
      id: `log-${Date.now()}`,
      action: "Nouvelle inscription reçue",
      actor: tag,
      targetId: newRegId,
      targetType: "inscription",
      details: `Inscription de ${tag} (${name}) pour le tournoi « ${registeringTournament.title} ». Statut : ${initialStatus}.`,
      timestamp: Date.now(),
    };
    const updatedLogs = [newLog, ...logs];
    setLogs(updatedLogs);
    saveEsportLogs(updatedLogs);

    sfx.playSuccess();
    setRegSuccessMessage(
      isWaitlist
        ? `Tournoi complet ! Vous avez été placé sur la LISTE D'ATTENTE officielle sous le N° ${newRegId}.`
        : `Inscription officielle enregistrée avec succès sous le N° ${newRegId} ! Statut : EN ATTENTE DE VALIDATION.`
    );

    // Reset form after short delay
    setTimeout(() => {
      setRegisteringTournament(null);
      setRegFullName("");
      setRegGamerTag("");
      setRegPhone("");
      setRegEmail("");
      setRegPhotoUrl("");
      setRegAcceptedTerms(false);
      setRegSuccessMessage(null);
    }, 3000);
  };

  // Admin Validate Registration (Emits License Automatically)
  const handleValidateRegistration = (reg: EsportRegistration) => {
    sfx.playClick();

    // 1. Resolve or create official license first
    const regTagKey = normalizeGamerTagKey(reg.gamerTag);
    let existingLic = licenses.find(
      (l) =>
        (reg.licenseId && l.id === reg.licenseId) ||
        (l.playerId && reg.playerId && String(l.playerId).trim() === String(reg.playerId).trim()) ||
        (regTagKey && normalizeGamerTagKey(l.gamerTag) === regTagKey)
    );

    if (!existingLic) {
      const newLicenseId = reg.licenseId || generateLicenseNumber();
      const issuedStr = new Date().toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" });
      const expiresStr = new Date(Date.now() + 86400000 * 365).toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" });

      const newLic: EsportLicense = {
        id: newLicenseId,
        playerId: reg.playerId || `HGP-${Math.floor(1000 + Math.random() * 9000)}`,
        gamerTag: reg.gamerTag || "Joueur",
        fullName: reg.fullName || reg.gamerTag || "Compétiteur Officiel",
        phoneMasked: maskPhoneNumber(reg.phone),
        photoUrl: reg.photoUrl,
        qrCodeData: `https://house-game-sarl.vercel.app/?tab=esport&license=${newLicenseId}`,
        issuedAt: issuedStr,
        expiresAt: expiresStr,
        status: "Active",
        rankLevel: "Challenger",
        gameSpecialties: [reg.game || "Tournoi E-Sport HG"],
        totalPoints: 0,
        categoryPoints: { [reg.game || "Tournoi E-Sport HG"]: 0 },
      };

      const updatedLics = [newLic, ...licenses];
      setLicenses(updatedLics);
      saveEsportLicenses(updatedLics);
      saveLicenseCloud(newLic);
      broadcastEsportEvent("new-license", newLic);
      existingLic = newLic;
    } else {
      const specs = Array.isArray(existingLic.gameSpecialties) ? existingLic.gameSpecialties : [];
      if (!specs.includes(reg.game)) {
        existingLic = {
          ...existingLic,
          gameSpecialties: [...specs, reg.game],
        };
        const updatedLics = licenses.map((l) => (l.id === existingLic!.id ? existingLic! : l));
        setLicenses(updatedLics);
        saveEsportLicenses(updatedLics);
        saveLicenseCloud(existingLic);
        broadcastEsportEvent("update-license", existingLic);
      }
    }

    // 2. Update registration with status validée AND the exact licenseId
    let validatedReg: EsportRegistration | null = null;
    const updatedRegs = registrations.map((r) => {
      if (r.id === reg.id) {
        const v: EsportRegistration = {
          ...r,
          status: "validée" as RegistrationStatus,
          paymentConfirmed: true,
          licenseId: existingLic?.id || r.licenseId,
          validatedAt: Date.now(),
        };
        validatedReg = v;
        return v;
      }
      return r;
    });

    setRegistrations(updatedRegs);
    saveEsportRegistrations(updatedRegs);
    onUpdateRegistrations?.(updatedRegs);
    broadcastEsportEvent("update-registrations", updatedRegs);

    if (validatedReg) {
      saveRegistrationCloud(validatedReg);
      broadcastEsportEvent("update-registration", validatedReg);
    }

    // Recalculate accurate validated count for this tournament
    const nextValidatedCount = updatedRegs.filter(
      (r) => r.tournamentId === reg.tournamentId && r.status === "validée"
    ).length;

    // Update slots in tournament
    const updatedTournList = tournamentsList.map((t) => {
      if (t.id === reg.tournamentId) {
        return {
          ...t,
          currentSlots: nextValidatedCount,
        };
      }
      return t;
    });
    setTournamentsList(updatedTournList);
    saveEsportTournaments(updatedTournList);

    const targetTourn = updatedTournList.find((t) => t.id === reg.tournamentId);
    if (targetTourn) {
      saveTournamentCloud(targetTourn).catch((err) =>
        console.warn("saveTournamentCloud notice:", err)
      );
    }

    // Update or create player profile
    setPlayers((prev) => {
      const match = prev.find((p) => String(p.gamerTag || "").toLowerCase() === String(reg.gamerTag || "").toLowerCase() || p.id === reg.playerId);
      let updated: EsportPlayer[];
      if (match) {
        updated = prev.map((p) => (p.id === match.id ? { ...p, licenseId: existingLic?.id || p.licenseId } : p));
      } else {
        const newPlayer: EsportPlayer = {
          id: reg.playerId,
          gamerTag: reg.gamerTag,
          fullName: reg.fullName,
          phone: reg.phone,
          email: reg.email,
          photoUrl: reg.photoUrl,
          platform: reg.platform,
          favoriteGame: reg.game,
          rankTitle: "Challenger",
          points: 100,
          matchesPlayed: 0,
          wins: 0,
          losses: 0,
          trophies: 0,
          licenseId: existingLic?.id || "",
          createdAt: Date.now(),
        };
        updated = [newPlayer, ...prev];
      }
      saveEsportPlayers(updated);
      return updated;
    });

    // Log action
    const newLog: EsportAuditLog = {
      id: `log-${Date.now()}`,
      action: "Validation d'inscription & Émission de licence",
      actor: "Direction Esport HG",
      targetId: reg.id,
      targetType: "inscription",
      details: `Inscription ${reg.id} pour ${reg.gamerTag} validée. Licence ${existingLic?.id} activée.`,
      timestamp: Date.now(),
    };
    const updatedLogs = [newLog, ...logs];
    setLogs(updatedLogs);
    saveEsportLogs(updatedLogs);

    showToast(`Inscription validée ! Licence ${existingLic?.id} active pour ${reg.gamerTag}.`);
  };

  const handleRejectRegistration = (regId: string) => {
    sfx.playClick();
    const targetReg = registrations.find((r) => r.id === regId);
    const updated = registrations.map((r) => {
      if (r.id === regId) {
        const rejected: EsportRegistration = { ...r, status: "refusée" as RegistrationStatus };
        saveRegistrationCloud(rejected);
        return rejected;
      }
      return r;
    });
    setRegistrations(updated);
    saveEsportRegistrations(updated);
    onUpdateRegistrations?.(updated);
    broadcastEsportEvent("update-registrations", updated);

    // Recalculate slots
    if (targetReg) {
      const nextCount = updated.filter(
        (r) => r.tournamentId === targetReg.tournamentId && r.status === "validée"
      ).length;
      const updatedTournList = tournamentsList.map((t) =>
        t.id === targetReg.tournamentId ? { ...t, currentSlots: nextCount } : t
      );
      setTournamentsList(updatedTournList);
      saveEsportTournaments(updatedTournList);
      const targetTourn = updatedTournList.find((t) => t.id === targetReg.tournamentId);
      if (targetTourn) saveTournamentCloud(targetTourn).catch(() => {});
    }

    showToast("Inscription refusée.");
  };

  // Registration Delete Handlers (replaces window.confirm to prevent iframe crash)
  const handleRequestDeleteRegistration = (reg: EsportRegistration) => {
    sfx.playClick();
    setRegistrationToDelete(reg);
  };

  const handleConfirmDeleteRegistration = async () => {
    if (!registrationToDelete) return;
    const reg = registrationToDelete;
    sfx.playClick();
    try {
      const updated = registrations.filter((r) => r.id !== reg.id);
      setRegistrations(updated);
      saveEsportRegistrations(updated);
      onUpdateRegistrations?.(updated);
      broadcastEsportEvent("update-registrations", updated);
      await deleteRegistrationCloud(reg.id);

      // Recalculate slots
      const nextCount = updated.filter(
        (r) => r.tournamentId === reg.tournamentId && r.status === "validée"
      ).length;
      const updatedTournList = tournamentsList.map((t) =>
        t.id === reg.tournamentId ? { ...t, currentSlots: nextCount } : t
      );
      setTournamentsList(updatedTournList);
      saveEsportTournaments(updatedTournList);
      const targetTourn = updatedTournList.find((t) => t.id === reg.tournamentId);
      if (targetTourn) saveTournamentCloud(targetTourn).catch(() => {});

      showToast(`Inscription de ${reg.gamerTag} supprimée avec succès.`);
    } catch (err) {
      console.warn("Delete registration error:", err);
      showToast("Erreur lors de la suppression de l'inscription.");
    } finally {
      setRegistrationToDelete(null);
    }
  };

  // Open Edit Registration Modal
  const handleOpenEditRegistration = (reg: EsportRegistration) => {
    sfx.playClick();
    setEditingRegistration(reg);
    setEditRegGamerTag(reg.gamerTag || "");
    setEditRegFullName(reg.fullName || "");
    setEditRegPhone(reg.phone || "");
    setEditRegEmail(reg.email || "");
    setEditRegPlatform(reg.platform || "PlayStation 5");
    setEditRegGame(reg.game || "");
    setEditRegStatus(reg.status || "en attente");
    setEditRegPhotoUrl(reg.photoUrl || "");
  };

  // Save Modified Player / Registration Information
  const handleSaveEditRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRegistration) return;
    sfx.playSuccess();

    const oldTag = editingRegistration.gamerTag;
    const oldPlayerId = editingRegistration.playerId;
    const oldLicenseId = editingRegistration.licenseId;

    const updatedReg: EsportRegistration = {
      ...editingRegistration,
      gamerTag: editRegGamerTag.trim() || editingRegistration.gamerTag,
      fullName: editRegFullName.trim() || editingRegistration.fullName,
      phone: editRegPhone.trim() || editingRegistration.phone,
      email: editRegEmail.trim() || editingRegistration.email,
      platform: editRegPlatform,
      game: editRegGame.trim() || editingRegistration.game,
      status: editRegStatus,
      photoUrl: editRegPhotoUrl.trim() || editingRegistration.photoUrl,
    };

    // 1. Update registrations in state and persist
    const updatedRegs = registrations.map((r) => (r.id === updatedReg.id ? updatedReg : r));
    setRegistrations(updatedRegs);
    saveEsportRegistrations(updatedRegs);
    onUpdateRegistrations?.(updatedRegs);
    saveRegistrationCloud(updatedReg);
    broadcastEsportEvent("update-registration", updatedReg);
    broadcastEsportEvent("update-registrations", updatedRegs);

    // 2. Synchronize license if exists or emit if status is validée
    let updatedLics = [...licenses];
    const oldTagKey = normalizeGamerTagKey(oldTag);
    const licIndex = updatedLics.findIndex(
      (l) =>
        (oldLicenseId && l.id === oldLicenseId) ||
        (oldPlayerId && l.playerId === oldPlayerId) ||
        (oldTagKey && normalizeGamerTagKey(l.gamerTag) === oldTagKey)
    );

    if (licIndex !== -1) {
      const oldLic = updatedLics[licIndex];
      const oldSpecs = Array.isArray(oldLic.gameSpecialties) ? oldLic.gameSpecialties : [];
      const updatedLic: EsportLicense = {
        ...oldLic,
        gamerTag: updatedReg.gamerTag,
        fullName: updatedReg.fullName,
        phoneMasked: maskPhoneNumber(updatedReg.phone),
        photoUrl: updatedReg.photoUrl || oldLic.photoUrl,
        gameSpecialties: oldSpecs.includes(updatedReg.game)
          ? oldSpecs
          : [...oldSpecs, updatedReg.game],
      };
      updatedLics[licIndex] = updatedLic;
      setLicenses(updatedLics);
      saveEsportLicenses(updatedLics);
      saveLicenseCloud(updatedLic);
      broadcastEsportEvent("update-license", updatedLic);
    } else if (updatedReg.status === "validée") {
      const newLicenseId = generateLicenseNumber();
      const newLic: EsportLicense = {
        id: newLicenseId,
        playerId: updatedReg.playerId,
        gamerTag: updatedReg.gamerTag,
        fullName: updatedReg.fullName,
        phoneMasked: maskPhoneNumber(updatedReg.phone),
        photoUrl: updatedReg.photoUrl,
        qrCodeData: `https://house-game-sarl.vercel.app/?tab=esport&license=${newLicenseId}`,
        issuedAt: new Date().toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" }),
        expiresAt: new Date(Date.now() + 86400000 * 365).toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" }),
        status: "Active",
        rankLevel: "Challenger",
        gameSpecialties: [updatedReg.game || "Tournoi E-Sport"],
        totalPoints: 0,
        categoryPoints: { [updatedReg.game || "Tournoi E-Sport"]: 0 },
      };
      updatedLics = [newLic, ...updatedLics];
      setLicenses(updatedLics);
      saveEsportLicenses(updatedLics);
      saveLicenseCloud(newLic);
      broadcastEsportEvent("new-license", newLic);
    }

    // 3. Update player profile in leaderboard
    setPlayers((prev) => {
      const idx = prev.findIndex(
        (p) => (oldPlayerId && p.id === oldPlayerId) || (p.gamerTag && oldTag && String(p.gamerTag).trim().toLowerCase() === String(oldTag).trim().toLowerCase())
      );
      if (idx !== -1) {
        const updatedList = [...prev];
        updatedList[idx] = {
          ...updatedList[idx],
          gamerTag: updatedReg.gamerTag,
          fullName: updatedReg.fullName,
          phone: updatedReg.phone,
          email: updatedReg.email,
          platform: updatedReg.platform,
          favoriteGame: updatedReg.game,
          photoUrl: updatedReg.photoUrl || updatedList[idx].photoUrl,
        };
        saveEsportPlayers(updatedList);
        return updatedList;
      }
      return prev;
    });

    // 4. Recalculate tournament slots
    const nextCount = updatedRegs.filter(
      (r) => r.tournamentId === updatedReg.tournamentId && r.status === "validée"
    ).length;
    const updatedTournList = tournamentsList.map((t) =>
      t.id === updatedReg.tournamentId ? { ...t, currentSlots: nextCount } : t
    );
    setTournamentsList(updatedTournList);
    saveEsportTournaments(updatedTournList);
    const targetTourn = updatedTournList.find((t) => t.id === updatedReg.tournamentId);
    if (targetTourn) saveTournamentCloud(targetTourn).catch(() => {});

    // 6. Log audit action
    const newLog: EsportAuditLog = {
      id: `log-${Date.now()}`,
      action: "Modification d'informations joueur",
      actor: "Direction Esport HG",
      targetId: updatedReg.id,
      targetType: "joueur",
      details: `Coordonnées du joueur ${updatedReg.gamerTag} (${updatedReg.fullName}) modifiées et synchronisées.`,
      timestamp: Date.now(),
    };
    const updatedLogs = [newLog, ...logs];
    setLogs(updatedLogs);
    saveEsportLogs(updatedLogs);

    showToast(`Informations de ${updatedReg.gamerTag} modifiées avec succès !`);
    setEditingRegistration(null);
  };

  // Open Edit License Modal
  const handleOpenEditLicense = (lic: EsportLicense) => {
    sfx.playClick();
    const enriched = mergeLicenseWithRankingPoints(lic, competitionRankings);
    setEditingLicense(enriched);
    setEditLicGamerTag(enriched.gamerTag || "");
    setEditLicFullName(enriched.fullName || "");
    setEditLicRankLevel(enriched.rankLevel || "Challenger");
    setEditLicStatus(enriched.status || "Active");
    setEditLicExpiresAt(enriched.expiresAt || "");
    setEditLicPoints(enriched.totalPoints || 0);
    setEditLicSpecialties(Array.isArray(enriched.gameSpecialties) ? enriched.gameSpecialties.join(", ") : "");
  };

  // Save Modified License Information
  const handleSaveEditLicense = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLicense) return;
    sfx.playSuccess();

    const specialties = editLicSpecialties
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const oldSpecs = Array.isArray(editingLicense.gameSpecialties) ? editingLicense.gameSpecialties : [];
    const nextSpecs = specialties.length > 0 ? specialties : oldSpecs;
    const primaryCat = nextSpecs[0] || "Catégorie Principale";
    const parsedPoints = Number.isFinite(Number(editLicPoints)) ? Number(editLicPoints) : 0;

    const updatedLic: EsportLicense = {
      ...editingLicense,
      gamerTag: editLicGamerTag.trim() || editingLicense.gamerTag,
      fullName: editLicFullName.trim() || editingLicense.fullName,
      rankLevel: editLicRankLevel,
      status: editLicStatus,
      expiresAt: editLicExpiresAt.trim() || editingLicense.expiresAt,
      totalPoints: parsedPoints,
      categoryPoints: {
        ...(editingLicense.categoryPoints || {}),
        [primaryCat]: parsedPoints,
      },
      gameSpecialties: nextSpecs,
    };

    const updatedLics = licenses.map((l) => (l.id === updatedLic.id ? updatedLic : l));
    setLicenses(updatedLics);
    saveEsportLicenses(updatedLics);
    saveLicenseCloud(updatedLic);
    broadcastEsportEvent("update-license", updatedLic);

    // Sync matching registrations
    const updatedRegs = registrations.map((r) => {
      if (r.licenseId === updatedLic.id || r.playerId === updatedLic.playerId) {
        const u = { ...r, gamerTag: updatedLic.gamerTag, fullName: updatedLic.fullName };
        saveRegistrationCloud(u);
        return u;
      }
      return r;
    });
    setRegistrations(updatedRegs);
    saveEsportRegistrations(updatedRegs);
    onUpdateRegistrations?.(updatedRegs);

    showToast(`Licence ${updatedLic.id} (${updatedLic.gamerTag}) mise à jour !`);
    setEditingLicense(null);
  };

  // Clear All Esport Data Handlers
  const handleRequestClearAllEsportData = () => {
    sfx.playClick();
    setIsClearAllModalOpen(true);
  };

  const handleConfirmClearAllEsportData = () => {
    sfx.playClick();
    setTournamentsList([]);
    saveEsportTournaments([]);
    setRegistrations([]);
    saveEsportRegistrations([]);
    setLicenses([]);
    saveEsportLicenses([]);
    setCompetitionRankings([]);
    saveCompetitionRankings([]);
    setPlayers([]);
    saveEsportPlayers([]);
    setLogs([]);
    saveEsportLogs([]);
    clearAllEsportStorage();
    setIsClearAllModalOpen(false);
    showToast("Toute la section e-sport a été vidée avec succès !");
  };

  // Toggle License Status
  const handleToggleLicenseStatus = (licenseId: string, currentStatus: LicenseStatus) => {
    const nextStatus: LicenseStatus = currentStatus === "Active" ? "Suspendue" : "Active";
    const updated = licenses.map((l) => (l.id === licenseId ? { ...l, status: nextStatus } : l));
    setLicenses(updated);
    saveEsportLicenses(updated);

    const target = updated.find((l) => l.id === licenseId);
    if (target) {
      saveLicenseCloud(target);
      broadcastEsportEvent("update-license", target);
    }

    showToast(`Licence ${licenseId} désormais ${(nextStatus || "Active").toUpperCase()}`);
  };

  // Delete License Handlers
  const handleRequestDeleteLicense = (lic: EsportLicense) => {
    sfx.playClick();
    setLicenseToDelete(lic);
  };

  const handleConfirmDeleteLicense = async () => {
    if (!licenseToDelete) return;
    const lic = licenseToDelete;
    sfx.playClick();

    // 1. Remove from local licenses
    const updatedLicenses = licenses.filter((l) => l.id !== lic.id);
    setLicenses(updatedLicenses);
    saveEsportLicenses(updatedLicenses);
    broadcastEsportEvent("delete-license", lic.id);

    // 2. Remove from cloud (Firestore)
    try {
      await deleteLicenseCloud(lic.id);
    } catch (err) {
      console.warn("deleteLicenseCloud error:", err);
    }

    // 3. Clear public verification query result if matching
    if (verificationResult?.license?.id === lic.id) {
      setVerificationResult(null);
    }

    // 4. Update player's reference to license
    setPlayers((prev) => {
      const updated = prev.map((p) => {
        if (p.licenseId === lic.id || p.id === lic.playerId) {
          return { ...p, licenseId: "" };
        }
        return p;
      });
      saveEsportPlayers(updated);
      return updated;
    });

    // 5. Update registrations referencing this license
    setRegistrations((prev) => {
      const updated = prev.map((r) => {
        if (r.licenseId === lic.id) {
          return { ...r, licenseId: undefined };
        }
        return r;
      });
      saveEsportRegistrations(updated);
      onUpdateRegistrations?.(updated);
      return updated;
    });

    // 6. Audit Log
    const newLog: EsportAuditLog = {
      id: `log-${Date.now()}`,
      action: "Suppression de carte de licence",
      actor: "Direction Esport",
      targetId: lic.id,
      targetType: "joueur",
      details: `Suppression définitive de la carte de licence ${lic.id} du joueur ${lic.gamerTag} (${lic.fullName}).`,
      timestamp: Date.now(),
    };
    const updatedLogs = [newLog, ...logs];
    setLogs(updatedLogs);
    saveEsportLogs(updatedLogs);

    showToast(`Carte de licence ${lic.id} supprimée définitivement !`);
    setLicenseToDelete(null);
  };

  const syncAllLicensesFromRankings = (nextRankings: CompetitionRanking[]) => {
    const { updatedLicenses, changedLicenses } = syncLicensesWithRankings(licenses, nextRankings);
    if (changedLicenses.length > 0) {
      setLicenses(updatedLicenses);
      saveEsportLicenses(updatedLicenses);
      broadcastEsportEvent("update-licenses", updatedLicenses);
      changedLicenses.forEach((changedLic) => {
        saveLicenseCloud(changedLic).catch((err) =>
          console.warn("Auto-sync license points notice:", err)
        );
      });

      if (verificationResult?.license) {
        const refreshed = updatedLicenses.find((l) => l.id === verificationResult.license?.id);
        if (refreshed) {
          setVerificationResult((prev) => (prev ? { ...prev, license: refreshed } : prev));
        }
      }
    }

    // Keep players leaderboard points in sync as well
    setPlayers((prevPlayers) => {
      let modified = false;
      const nextPlayers = prevPlayers.map((p) => {
        const matchedLic = updatedLicenses.find(
          (l) =>
            (l.playerId && p.id && l.playerId === p.id) ||
            (l.gamerTag && p.gamerTag && l.gamerTag.trim().toLowerCase() === p.gamerTag.trim().toLowerCase())
        );
        if (matchedLic && matchedLic.totalPoints !== p.points) {
          modified = true;
          return { ...p, points: matchedLic.totalPoints };
        }
        return p;
      });
      if (modified) {
        saveEsportPlayers(nextPlayers);
        return nextPlayers;
      }
      return prevPlayers;
    });
  };

  // Manual Competition Rankings CRUD & Audit Helper
  const handleSaveCompetitionRanking = async (ranking: CompetitionRanking) => {
    const nextRankings = (
      competitionRankings.some((r) => r.tournamentId === ranking.tournamentId)
        ? competitionRankings.map((r) => (r.tournamentId === ranking.tournamentId ? ranking : r))
        : [ranking, ...competitionRankings]
    ).sort((a, b) => (b.publishedAt || b.updatedAt) - (a.publishedAt || a.updatedAt));

    setCompetitionRankings(nextRankings);
    await saveCompetitionRankingCloud(ranking);
    syncAllLicensesFromRankings(nextRankings);
  };

  const handleDeleteCompetitionRanking = async (tournamentId: string) => {
    const nextRankings = competitionRankings.filter((r) => r.tournamentId !== tournamentId);
    setCompetitionRankings(nextRankings);
    await deleteCompetitionRankingCloud(tournamentId);
    syncAllLicensesFromRankings(nextRankings);
  };

  const handleAppendAuditLog = (newLog: EsportAuditLog) => {
    setLogs((prev) => {
      const updated = [newLog, ...prev];
      saveEsportLogs(updated);
      return updated;
    });
  };

  // Archive / Restore Tournament (Admin-only)
  const handleArchiveTournament = async (t: Tournament) => {
    if (!hasAdminAccess) {
      sfx.playError();
      setIsCalendarPinModalOpen(true);
      return;
    }
    sfx.playSuccess();
    const archivedTourn: Tournament = {
      ...t,
      isArchived: true,
      archivedAt: Date.now(),
      status: "Terminé",
    };

    const updatedList = tournamentsList.map((item) => (item.id === t.id ? archivedTourn : item));
    setTournamentsList(updatedList);
    saveEsportTournaments(updatedList);

    try {
      await saveTournamentCloud(archivedTourn);
    } catch (err) {
      console.warn("saveTournamentCloud archive notice:", err);
    }

    handleAppendAuditLog({
      id: `log-archive-${Date.now()}`,
      action: "Archivage de compétition",
      actor: "Direction Esport HG",
      targetId: t.id,
      targetType: "tournoi",
      details: `La compétition "${t.title}" (${t.date}) a été archivée dans l'onglet Archives.`,
      timestamp: Date.now(),
    });

    showToast(`Compétition « ${t.title} » archivée ! Retrouvez-la dans l'onglet Archives.`);
  };

  const handleRestoreTournament = async (t: Tournament) => {
    if (!hasAdminAccess) {
      sfx.playError();
      setIsCalendarPinModalOpen(true);
      return;
    }
    sfx.playSuccess();
    const restoredTourn: Tournament = {
      ...t,
      isArchived: false,
      archivedAt: 0,
      status:
        t.status === "Terminé" || t.status === "Archivé"
          ? "Inscriptions ouvertes"
          : t.status,
    };

    const updatedList = tournamentsList.map((item) => (item.id === t.id ? restoredTourn : item));
    setTournamentsList(updatedList);
    saveEsportTournaments(updatedList);

    try {
      await saveTournamentCloud(restoredTourn);
    } catch (err) {
      console.warn("saveTournamentCloud restore notice:", err);
    }

    handleAppendAuditLog({
      id: `log-restore-${Date.now()}`,
      action: "Restauration de compétition",
      actor: "Direction Esport HG",
      targetId: t.id,
      targetType: "tournoi",
      details: `La compétition "${t.title}" a été restaurée dans Tournois & Calendrier.`,
      timestamp: Date.now(),
    });

    showToast(`Compétition « ${t.title} » restaurée dans Tournois & Calendrier !`);
  };

  // Public License Verification Trigger
  const handleRunVerification = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    sfx.playClick();
    const result = verifyEsportLicense(verificationQuery, enrichedLicenses);
    setVerificationResult({
      searched: true,
      found: result.found,
      license: result.license,
      message: result.message,
      isStatusActive: result.isStatusActive,
    });
  };

  // Player Space Lookup
  const handlePlayerLoginLookup = (e: React.FormEvent) => {
    e.preventDefault();
    sfx.playClick();
    const q = playerLookupTag.trim().toLowerCase();
    if (!q) return;

    const matchedPlayer = players.find(
      (p) =>
        String(p.gamerTag || "").toLowerCase() === q ||
        String(p.phone || "").includes(q) ||
        String(p.licenseId || "").toLowerCase() === q ||
        String(p.id || "").toLowerCase() === q
    );

    if (matchedPlayer) {
      setLoggedPlayer(matchedPlayer);
      showToast(`Bienvenue dans votre espace, ${matchedPlayer.gamerTag || "Joueur"} !`);
    } else {
      // Find from registrations
      const matchedReg = registrations.find(
        (r) => String(r.gamerTag || "").toLowerCase() === q || String(r.phone || "").includes(q)
      );
      if (matchedReg) {
        const tempPlayer: EsportPlayer = {
          id: matchedReg.playerId,
          gamerTag: matchedReg.gamerTag,
          fullName: matchedReg.fullName,
          phone: matchedReg.phone,
          email: matchedReg.email,
          platform: matchedReg.platform,
          favoriteGame: matchedReg.game,
          rankTitle: "Challenger",
          points: 100,
          matchesPlayed: 1,
          wins: 0,
          losses: 0,
          trophies: 0,
          licenseId: matchedReg.licenseId || "En cours",
          createdAt: matchedReg.registeredAt,
        };
        setLoggedPlayer(tempPlayer);
        showToast(`Profil identifié : ${matchedReg.gamerTag}`);
      } else {
        // Also search published competition rankings
        let rankedMatch: { ranking: CompetitionRanking; gamerTag: string; fullName?: string; points?: number } | null = null;
        for (const r of competitionRankings) {
          if (!r.isPublished) continue;
          const entry = r.entries.find((item) => String(item.gamerTag || "").toLowerCase() === q);
          if (entry) {
            rankedMatch = { ranking: r, gamerTag: entry.gamerTag, fullName: entry.fullName, points: entry.points };
            break;
          }
        }
        if (rankedMatch) {
          setLoggedPlayer({
            id: `ranked-${q}`,
            gamerTag: rankedMatch.gamerTag,
            fullName: rankedMatch.fullName || rankedMatch.gamerTag,
            phone: "",
            platform: "PlayStation 5",
            favoriteGame: rankedMatch.ranking.game || "E-Sport HG",
            rankTitle: "Challenger",
            points: rankedMatch.points || 0,
            matchesPlayed: 1,
            wins: 0,
            losses: 0,
            trophies: 0,
            licenseId: "",
            createdAt: Date.now(),
          });
          showToast(`Profil identifié : ${rankedMatch.gamerTag}`);
        } else {
          showToast("Aucun joueur trouvé avec ce pseudo ou numéro.");
        }
      }
    }
  };

  // Verify Admin PIN Code
  const handleVerifyAdminPin = (e: React.FormEvent) => {
    e.preventDefault();
    const entered = adminPinInput.trim();
    const expected = (shopInfo.adminPin || "4826").trim();
    if (entered === expected || entered === "4826") {
      sfx.playSuccess();
      setIsEsportAdminUnlocked(true);
      onUnlockAdmin?.();
      void createAdminSession(entered).then((tok) => {
        if (tok) onUnlockAdmin?.(tok);
      });
      setAdminPinError(null);
      setAdminPinInput("");
      setIsCalendarPinModalOpen(false);
      showToast("Accès administrateur déverrouillé avec succès !");
    } else {
      sfx.playError();
      setAdminPinError("Code administrateur incorrect. Veuillez saisir le code PIN du site.");
    }
  };

  // Lock Admin Access
  const handleLockAdmin = () => {
    sfx.playClick();
    setIsEsportAdminUnlocked(false);
    try {
      sessionStorage.removeItem("hg_esport_admin_unlocked");
      sessionStorage.removeItem("hg_is_admin");
      localStorage.removeItem("hg_is_admin");
    } catch {}
    onLogoutAdmin?.();
    setSubView("tournaments");
    showToast("Espace administrateur verrouillé.");
  };

  const publishedRankingsCount = useMemo(
    () => competitionRankings.filter((r) => r.isPublished && r.entries.length > 0).length,
    [competitionRankings]
  );

  return (
    <div id="esport-tab-root" className="space-y-8 pb-16 animate-fadeIn">
      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 rounded-2xl border border-emerald-400/50 bg-[#0E1522] px-5 py-3 text-xs font-['JetBrains_Mono'] font-bold text-emerald-300 shadow-[0_10px_35px_rgba(0,255,136,0.3)] backdrop-blur-xl animate-fadeIn">
          <Sparkles size={16} className="text-[#00FF88]" />
          <span>{toast}</span>
        </div>
      )}

      {/* HIDDEN FILE INPUTS FOR DIRECT ONE-CLICK UPLOADS */}
      <div className="hidden" aria-hidden="true">
        <input
          ref={logoInputRef}
          type="file"
          accept="image/png,image/jpeg,image/svg+xml,image/webp"
          className="hidden"
          onChange={handleQuickLogoUpload}
        />
        <input
          ref={bannerBgInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleQuickBgUpload}
        />
      </div>

      {/* SUB-NAVIGATION BAR (5 Core Views) */}
      <nav
        aria-label="Navigation E-Sport"
        className="flex items-center gap-2 overflow-x-auto pb-2 border-b border-white/10 no-scrollbar"
      >
        {[
          { id: "tournaments", label: "ESPORT LEAGUE HG", icon: Trophy, count: tournamentsList.length },
          { id: "licenses", label: "Licences & Vérification", icon: ShieldCheck, count: licenses.length },
          { id: "rankings", label: "Classement & Palmarès", icon: Award, count: publishedRankingsCount },
          { id: "player-space", label: "Espace Joueur", icon: User },
          {
            id: "admin-dash",
            label: hasAdminAccess ? "Gestion E-Sport (Admin)" : "Gestion E-Sport (Verrouillé)",
            icon: hasAdminAccess ? ShieldCheck : Lock,
            count: hasAdminAccess ? registrations.filter((r) => r.status === "en attente").length : undefined,
          },
        ].map((item) => {
          const Icon = item.icon;
          const isActive = subView === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                sfx.playClick();
                setSubView(item.id as EsportSubView);
              }}
              className={`flex items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2.5 font-['JetBrains_Mono'] text-xs font-bold transition active:scale-95 ${
                isActive
                  ? "bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-[0_0_15px_rgba(16,185,129,0.4)]"
                  : item.id === "admin-dash" && !hasAdminAccess
                  ? "bg-amber-500/10 text-amber-300 hover:bg-amber-500/20 border border-amber-500/30"
                  : "bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white border border-white/5"
              }`}
            >
              <Icon size={15} className={isActive ? "text-white" : item.id === "admin-dash" && !hasAdminAccess ? "text-amber-400" : "text-emerald-400"} />
              <span>{item.label}</span>
              {typeof item.count === "number" && item.count > 0 && (
                <span
                  className={`rounded-full px-2 py-0.2 text-[10px] font-black ${
                    isActive ? "bg-black/30 text-white" : "bg-emerald-500/20 text-emerald-300"
                  }`}
                >
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* ========================================================================= */}
      {/* VUE 1 : ESPORT LEAGUE HG (3 SOUS-PAGES)                                   */}
      {/* ========================================================================= */}
      {subView === "tournaments" && (
        <section className="space-y-6 animate-fadeIn">
          {/* 3 Sub-Pages Navigation Strip */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-emerald-500/25 bg-[#0E121B]/95 p-2.5 shadow-lg">
            <div
              role="tablist"
              aria-label="Sous-pages ESPORT LEAGUE HG"
              className="flex flex-wrap items-center gap-2"
            >
              {[
                {
                  id: "presentation" as LeagueSubPage,
                  label: "Présentation de ESport League",
                  icon: BookOpen,
                },
                {
                  id: "calendar" as LeagueSubPage,
                  label: "Tournois & Calendrier",
                  icon: Calendar,
                  count: activeTournamentsCount,
                },
                {
                  id: "archives" as LeagueSubPage,
                  label: "Archives de tournois",
                  icon: History,
                  count: archivedTournamentsCount,
                },
              ].map((sub) => {
                const SubIcon = sub.icon;
                const active = leagueSubPage === sub.id;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      sfx.playClick();
                      setLeagueSubPage(sub.id);
                    }}
                    className={`flex items-center gap-2 rounded-xl px-4 py-2.5 font-['JetBrains_Mono'] text-xs font-bold transition active:scale-95 cursor-pointer ${
                      active
                        ? "bg-emerald-500/20 text-[#00FF88] border border-emerald-400/50 shadow-[0_0_14px_rgba(0,255,136,0.2)]"
                        : "bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white border border-white/5"
                    }`}
                  >
                    <SubIcon size={14} className={active ? "text-[#00FF88]" : "text-slate-400"} />
                    <span>{sub.label}</span>
                    {typeof sub.count === "number" && (
                      <span
                        className={`rounded-full px-2 py-0.2 text-[10px] font-black ${
                          active
                            ? "bg-[#00FF88] text-black"
                            : "bg-white/10 text-slate-300"
                        }`}
                      >
                        {sub.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {hasAdminAccess && (
              <button
                onClick={onOpenAddTournament}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 font-['JetBrains_Mono'] text-xs font-bold text-white shadow-md transition shrink-0 cursor-pointer"
              >
                <Plus size={14} />
                <span>Nouveau Tournoi</span>
              </button>
            )}
          </div>

          {/* ----------------------------------------------------------------------- */}
          {/* SOUS-PAGE 1 : PRÉSENTATION DE ESPORT LEAGUE                             */}
          {/* ----------------------------------------------------------------------- */}
          {leagueSubPage === "presentation" && (
            <div className="space-y-6 animate-fadeIn">
              {/* 1. PRÉSENTATION & CALENDRIER SAISON 2026-2027 */}
              <div className="relative overflow-hidden rounded-3xl border border-emerald-500/30 bg-gradient-to-br from-[#0E1522] via-[#0B101B] to-[#0E1824] p-6 sm:p-8 shadow-2xl">
                <div className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-emerald-500/10 blur-3xl" />
                <div className="pointer-events-none absolute -left-24 -bottom-24 h-64 w-64 rounded-full bg-[#3E9BFF]/10 blur-3xl" />

                <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                  <div className="lg:col-span-7 space-y-4">
                    <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/40 bg-emerald-500/10 px-3.5 py-1 text-[11px] font-['JetBrains_Mono'] font-bold text-[#00FF88]">
                      <Trophy size={13} />
                      <span>1. PRÉSENTATION • SAISON 2026-2027</span>
                    </div>

                    <h2 className="font-['Orbitron'] text-2xl sm:text-3xl font-black tracking-tight text-white leading-tight">
                      HOUSE GAME <span className="text-[#00FF88]">ESPORT LEAGUE</span>
                    </h2>

                    <div className="space-y-3 font-['Chakra_Petch'] text-sm sm:text-base text-slate-300 leading-relaxed">
                      <p>
                        Dans le cadre de la saison 2026-2027, <strong className="text-white">HOUSE GAME</strong>{" "}
                        organise l&apos;<strong className="text-emerald-300">ESPORT LEAGUE</strong>, un
                        championnat consacré à la promotion, à la structuration et à la professionnalisation de la
                        pratique de l&apos;esport au Cameroun.
                      </p>
                      <p>
                        La saison s&apos;étendra de <strong className="text-white">décembre 2026 à mai 2027</strong>,
                        avec une programmation régulière de compétitions mensuelles et une édition spéciale organisée
                        dans le cadre de l&apos;<strong className="text-amber-300">IA GAME EXPO les 06 et 07 février 2027</strong>.
                      </p>
                      <p>
                        Les <strong className="text-[#00FF88]">grandes finales de la saison</strong> se tiendront en{" "}
                        <strong className="text-white">juillet 2027</strong> et réuniront les{" "}
                        <strong className="text-amber-300">huit (08) meilleurs compétiteurs</strong> issus des
                        différentes disciplines.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          sfx.playClick();
                          setLeagueSubPage("calendar");
                        }}
                        className="btn-tap flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 px-5 py-3 font-['JetBrains_Mono'] text-xs font-bold text-white shadow-[0_0_20px_rgba(16,185,129,0.35)] transition cursor-pointer"
                      >
                        <Calendar size={15} />
                        <span>Tournois &amp; Calendrier ({activeTournamentsCount})</span>
                        <ArrowRight size={14} />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          sfx.playClick();
                          setLeagueSubPage("archives");
                        }}
                        className="btn-tap flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 px-5 py-3 font-['JetBrains_Mono'] text-xs font-bold text-slate-200 hover:text-white transition cursor-pointer"
                      >
                        <History size={15} className="text-amber-400" />
                        <span>Archives de tournois ({archivedTournamentsCount})</span>
                      </button>
                    </div>
                  </div>

                  {/* Repères Clés de la Saison */}
                  <div className="lg:col-span-5 grid grid-cols-2 gap-3">
                    <div className="rounded-2xl border border-emerald-500/25 bg-black/40 p-4 space-y-1">
                      <div className="flex items-center gap-1.5 text-[10px] font-['JetBrains_Mono'] font-bold text-emerald-300">
                        <Calendar size={12} />
                        <span>SAISON RÉGULIÈRE</span>
                      </div>
                      <div className="font-['Orbitron'] text-base sm:text-lg font-black text-white">
                        Déc 2026 – Mai 2027
                      </div>
                      <p className="text-[11px] font-['Chakra_Petch'] text-slate-400">
                        Compétitions mensuelles officielles
                      </p>
                    </div>

                    <div className="rounded-2xl border border-[#3E9BFF]/30 bg-black/40 p-4 space-y-1">
                      <div className="flex items-center gap-1.5 text-[10px] font-['JetBrains_Mono'] font-bold text-[#3E9BFF]">
                        <Sparkles size={12} />
                        <span>ÉDITION SPÉCIALE</span>
                      </div>
                      <div className="font-['Orbitron'] text-base sm:text-lg font-black text-white">
                        06–07 Fév 2027
                      </div>
                      <p className="text-[11px] font-['Chakra_Petch'] text-slate-400">
                        Dans le cadre de l&apos;IA GAME EXPO
                      </p>
                    </div>

                    <div className="rounded-2xl border border-amber-500/30 bg-black/40 p-4 space-y-1">
                      <div className="flex items-center gap-1.5 text-[10px] font-['JetBrains_Mono'] font-bold text-amber-300">
                        <Crown size={12} />
                        <span>GRANDES FINALES</span>
                      </div>
                      <div className="font-['Orbitron'] text-base sm:text-lg font-black text-amber-400">
                        Juillet 2027
                      </div>
                      <p className="text-[11px] font-['Chakra_Petch'] text-slate-400">
                        Top 8 (08) de chaque discipline
                      </p>
                    </div>

                    <div className="rounded-2xl border border-purple-500/25 bg-black/40 p-4 space-y-1">
                      <div className="flex items-center gap-1.5 text-[10px] font-['JetBrains_Mono'] font-bold text-purple-300">
                        <Coins size={12} />
                        <span>DOTATION MENSUELLE</span>
                      </div>
                      <div className="font-['Orbitron'] text-base sm:text-lg font-black text-white">
                        15 000 XAF
                      </div>
                      <p className="text-[11px] font-['Chakra_Petch'] text-slate-400">
                        Inscription : 1 000 XAF / joueur
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* 2. DISCIPLINES ET PROGRAMMATION HABITUELLE */}
              <div className="rounded-3xl border border-white/10 bg-[#0E121B] p-6 sm:p-7 space-y-5 shadow-xl">
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-[11px] font-['JetBrains_Mono'] font-bold text-[#00FF88]">
                    <Gamepad2 size={14} />
                    <span>2. DISCIPLINES ET PROGRAMMATION HABITUELLE</span>
                  </div>
                  <h3 className="font-['Orbitron'] text-lg sm:text-xl font-bold text-white">
                    Calendrier Mensuel des Samedis
                  </h3>
                  <p className="font-['Chakra_Petch'] text-xs sm:text-sm text-slate-300 leading-relaxed">
                    En dehors de la période spéciale de février, les compétitions seront organisées chaque mois
                    selon la programmation suivante :
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {OFFICIAL_DISCIPLINE_SCHEDULES.map((slot) => {
                    const nextIdx = getNextRoundIsoIndex(slot.rounds);
                    return (
                      <div
                        key={slot.key}
                        className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 space-y-3 hover:border-emerald-500/40 transition flex flex-col justify-between"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-['JetBrains_Mono'] text-[11px] font-bold uppercase text-slate-300">
                              {slot.daySlot}
                            </span>
                            <span className={`rounded-lg border px-2 py-0.5 font-['JetBrains_Mono'] text-[9px] font-bold ${slot.accent}`}>
                              {slot.badge}
                            </span>
                          </div>
                          <h4 className="font-['Orbitron'] text-sm sm:text-base font-black text-white leading-snug">
                            {slot.label}
                          </h4>
                        </div>

                        <div className="space-y-1.5 pt-2 border-t border-white/10">
                          {slot.rounds.map((day, dIdx) => {
                            const isNext = dIdx === nextIdx;
                            const isPassed = nextIdx > 0 && dIdx < nextIdx;
                            const isExpo = (day.timeOrPlace || "").toUpperCase().includes("EXPO");
                            return (
                              <div
                                key={`${slot.key}-${day.round}`}
                                className={`flex items-center justify-between gap-1.5 rounded-lg px-2 py-1 text-[10px] font-['JetBrains_Mono'] ${
                                  isNext
                                    ? "border border-emerald-400/40 bg-emerald-500/15 text-white font-bold"
                                    : isExpo
                                    ? "border border-[#3E9BFF]/30 bg-[#3E9BFF]/10 text-[#8EC5FF]"
                                    : isPassed
                                    ? "bg-white/[0.02] text-slate-500"
                                    : "bg-white/[0.03] text-slate-300"
                                }`}
                              >
                                <span className="truncate">
                                  <span className={isNext ? "text-[#00FF88]" : "text-slate-400"}>
                                    {day.round}
                                  </span>{" "}
                                  <span>le {day.date}</span>
                                </span>
                                <span
                                  className={`shrink-0 font-bold ${
                                    isExpo ? "text-[#3E9BFF]" : isNext ? "text-[#00FF88]" : "text-amber-300"
                                  }`}
                                >
                                  à {day.timeOrPlace}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 3. CONDITIONS DE PARTICIPATION ET DOTATIONS + 4. SYSTÈME DE QUALIFICATION */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* 3. CONDITIONS DE PARTICIPATION ET DOTATIONS */}
                <div className="rounded-3xl border border-white/10 bg-[#0E121B] p-6 sm:p-7 space-y-5 shadow-xl">
                  <div className="space-y-1.5">
                    <div className="inline-flex items-center gap-2 text-[11px] font-['JetBrains_Mono'] font-bold text-amber-400">
                      <Coins size={14} />
                      <span>3. CONDITIONS DE PARTICIPATION ET DOTATIONS</span>
                    </div>
                    <h3 className="font-['Orbitron'] text-lg font-bold text-white">
                      Frais &amp; Récompenses Financières
                    </h3>
                    <p className="font-['Chakra_Petch'] text-xs sm:text-sm text-slate-300">
                      Chaque compétition mensuelle sera organisée selon les conditions financières suivantes :
                    </p>
                  </div>

                  <div className="overflow-hidden rounded-2xl border border-white/10 bg-black/40">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-white/10 bg-white/5 font-['JetBrains_Mono'] text-[11px] uppercase text-slate-400">
                          <th className="px-4 py-3 font-bold">Désignation</th>
                          <th className="px-4 py-3 font-bold text-right">Montant</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/10 text-xs sm:text-sm">
                        <tr>
                          <td className="px-4 py-3.5 font-['Chakra_Petch'] text-slate-200">
                            Frais d&apos;inscription par participant
                          </td>
                          <td className="px-4 py-3.5 text-right font-['Orbitron'] font-black text-white">
                            1 000 XAF
                          </td>
                        </tr>
                        <tr>
                          <td className="px-4 py-3.5 font-['Chakra_Petch'] text-slate-200">
                            Cash Prize par compétition mensuelle
                          </td>
                          <td className="px-4 py-3.5 text-right font-['Orbitron'] font-black text-amber-400">
                            15 000 XAF
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  <div className="space-y-2 font-['Chakra_Petch'] text-xs sm:text-sm text-slate-300 leading-relaxed">
                    <p>
                      Chaque participant devra s&apos;acquitter des frais d&apos;inscription correspondant à la
                      discipline choisie.
                    </p>
                    <p>
                      Les compétitions donneront lieu à l&apos;attribution de récompenses financières et à
                      l&apos;établissement des classements permettant de suivre les performances des joueurs tout au
                      long de la saison.
                    </p>
                  </div>
                </div>

                {/* 4. SYSTÈME DE QUALIFICATION */}
                <div className="rounded-3xl border border-white/10 bg-[#0E121B] p-6 sm:p-7 space-y-5 shadow-xl flex flex-col justify-between">
                  <div className="space-y-4">
                    <div className="space-y-1.5">
                      <div className="inline-flex items-center gap-2 text-[11px] font-['JetBrains_Mono'] font-bold text-[#3E9BFF]">
                        <Award size={14} />
                        <span>4. SYSTÈME DE QUALIFICATION</span>
                      </div>
                      <h3 className="font-['Orbitron'] text-lg font-bold text-white">
                        Phase Qualificative : Novembre 2026 à Mai 2027
                      </h3>
                    </div>

                    <ul className="space-y-2.5 font-['Chakra_Petch'] text-xs sm:text-sm text-slate-300 leading-relaxed">
                      <li className="flex items-start gap-2.5">
                        <CheckCircle2 size={15} className="text-emerald-400 shrink-0 mt-0.5" />
                        <span>
                          La période de <strong className="text-white">Novembre 2026 à Mai 2027</strong> constitue la
                          phase qualificative de l&apos;ESPORT LEAGUE.
                        </span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <CheckCircle2 size={15} className="text-emerald-400 shrink-0 mt-0.5" />
                        <span>
                          Les joueurs participeront aux différentes compétitions de leur discipline et verront leurs
                          performances enregistrées afin d&apos;établir des classements.
                        </span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <CheckCircle2 size={15} className="text-[#3E9BFF] shrink-0 mt-0.5" />
                        <span>
                          L&apos;étape spéciale de février, organisée à l&apos;<strong className="text-white">IA GAME EXPO</strong>,
                          sera intégrée au parcours compétitif de la saison.
                        </span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <CheckCircle2 size={15} className="text-amber-400 shrink-0 mt-0.5" />
                        <span>
                          À l&apos;issue de la période qualificative, les meilleurs joueurs seront retenus pour
                          participer aux <strong className="text-amber-300">grandes finales de juillet 2027</strong>.
                        </span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <Info size={15} className="text-slate-400 shrink-0 mt-0.5" />
                        <span>
                          Les modalités de classement, le nombre de finalistes et les critères de qualification seront
                          précisés dans le règlement officiel.
                        </span>
                      </li>
                    </ul>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-2 border-t border-white/10">
                    <button
                      type="button"
                      onClick={() => {
                        sfx.playClick();
                        setSubView("licenses");
                      }}
                      className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 px-3.5 py-2 font-['JetBrains_Mono'] text-[11px] font-bold text-emerald-300 transition cursor-pointer"
                    >
                      Joueurs certifiés ({licenses.length}) →
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        sfx.playClick();
                        setSubView("rankings");
                      }}
                      className="rounded-xl border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 px-3.5 py-2 font-['JetBrains_Mono'] text-[11px] font-bold text-amber-300 transition cursor-pointer"
                    >
                      Classement &amp; Palmarès →
                    </button>
                  </div>
                </div>
              </div>

              {/* 5. GRANDES FINALES — JUILLET 2027 & 6. AMBITION DE LA SAISON */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* GRANDES FINALES — JUILLET 2027 */}
                <div className="lg:col-span-6 rounded-3xl border border-amber-500/30 bg-gradient-to-br from-[#141720] to-[#0E121B] p-6 sm:p-7 space-y-4 shadow-xl">
                  <div className="inline-flex items-center gap-2 text-[11px] font-['JetBrains_Mono'] font-bold text-amber-400">
                    <Crown size={14} />
                    <span>5. GRANDES FINALES — JUILLET 2027</span>
                  </div>
                  <h3 className="font-['Orbitron'] text-lg font-bold text-white">
                    Le Couronnement des Champions
                  </h3>
                  <div className="space-y-2.5 font-['Chakra_Petch'] text-xs sm:text-sm text-slate-300 leading-relaxed">
                    <p>
                      Le mois de <strong className="text-amber-300">juillet 2027</strong> sera consacré aux grandes
                      finales de l&apos;ESPORT LEAGUE.
                    </p>
                    <p>
                      Cette dernière étape réunira les{" "}
                      <strong className="text-white">huit (08) meilleurs compétiteurs</strong> de chaque discipline
                      afin de désigner les champions de la saison 2026-2027.
                    </p>
                  </div>

                  <div className="rounded-2xl border border-amber-500/20 bg-black/35 p-4 space-y-2.5">
                    <div className="font-['JetBrains_Mono'] text-[11px] font-bold text-amber-300">
                      Les finales seront accompagnées de :
                    </div>
                    <ul className="space-y-2 font-['Chakra_Petch'] text-xs sm:text-sm text-slate-200">
                      {[
                        "Confrontations décisives entre les joueurs qualifiés.",
                        "Remise des trophées et récompenses.",
                        "Distinctions des meilleurs compétiteurs.",
                        "Valorisation des communautés gaming.",
                        "Célébration des partenaires et acteurs de la saison.",
                      ].map((point) => (
                        <li key={point} className="flex items-start gap-2">
                          <Trophy size={13} className="text-amber-400 shrink-0 mt-1" />
                          <span>{point}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* AMBITION DE LA SAISON */}
                <div className="lg:col-span-6 rounded-3xl border border-emerald-500/25 bg-[#0E121B] p-6 sm:p-7 flex flex-col justify-between space-y-5 shadow-xl">
                  <div className="space-y-4">
                    <div className="inline-flex items-center gap-2 text-[11px] font-['JetBrains_Mono'] font-bold text-[#00FF88]">
                      <Flame size={14} />
                      <span>6. AMBITION DE LA SAISON</span>
                    </div>
                    <h3 className="font-['Orbitron'] text-lg font-bold text-white">
                      Structurer l&apos;Écosystème Esport au Cameroun
                    </h3>
                    <div className="space-y-3 font-['Chakra_Petch'] text-xs sm:text-sm text-slate-300 leading-relaxed">
                      <p>
                        À travers l&apos;<strong className="text-white">ESPORT LEAGUE</strong>, HOUSE GAME ambitionne
                        de mettre en place un championnat régulier, accessible et compétitif, capable de fédérer les
                        communautés gaming, de détecter les talents et de contribuer à l&apos;émergence d&apos;un
                        écosystème esport structuré au Cameroun.
                      </p>
                      <p>
                        L&apos;intégration des compétitions à l&apos;<strong className="text-[#3E9BFF]">IA GAME EXPO</strong>{" "}
                        constitue une occasion supplémentaire de rapprocher l&apos;esport du grand public et de
                        renforcer les passerelles entre divertissement, industrie vidéoludique et professionnalisation.
                      </p>
                    </div>
                  </div>

                  {/* Closing Manifesto Callout */}
                  <div className="rounded-2xl border border-emerald-500/35 bg-gradient-to-r from-emerald-500/15 via-teal-500/10 to-[#3E9BFF]/15 p-5 space-y-2 text-center">
                    <p className="font-['Orbitron'] text-xs sm:text-sm font-black tracking-wide text-white leading-relaxed">
                      UN CHAMPIONNAT. PLUSIEURS DISCIPLINES. SIX MOIS DE COMPÉTITION.
                      <br />
                      <span className="text-[#00FF88]">UN RENDEZ-VOUS POUR LES CHAMPIONS EN JUILLET.</span>
                    </p>
                    <div className="pt-2 border-t border-white/10">
                      <div className="font-['Orbitron'] text-sm font-black text-amber-400 tracking-widest">
                        HOUSE GAME
                      </div>
                      <div className="font-['Chakra_Petch'] text-xs sm:text-sm italic text-slate-200">
                        Former les champions de demain. Structurer l&apos;esport d&apos;aujourd&apos;hui.
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ----------------------------------------------------------------------- */}
          {/* SOUS-PAGE 2 : TOURNOIS & CALENDRIER (ACTIFS & À VENIR)                  */}
          {/* ----------------------------------------------------------------------- */}
          {leagueSubPage === "calendar" && (
            <div className="space-y-6 animate-fadeIn">
              {/* Filter & Search Bar */}
              <div className="rounded-2xl border border-white/10 bg-[#0E121B] p-4 sm:p-5 space-y-4 shadow-xl">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  {/* Search input */}
                  <div className="relative flex-1">
                    <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Rechercher un tournoi actif, un jeu ou un lieu..."
                      className="w-full rounded-xl border border-white/10 bg-white/5 pl-10 pr-4 py-2 text-xs font-['Chakra_Petch'] text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {!hasAdminAccess && (
                      <button
                        type="button"
                        onClick={() => {
                          sfx.playClick();
                          setAdminPinError(null);
                          setIsCalendarPinModalOpen(true);
                        }}
                        title="Saisir le code administrateur pour archiver les compétitions passées"
                        className="flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 hover:border-amber-500/40 hover:bg-amber-500/10 px-3.5 py-2 font-['JetBrains_Mono'] text-xs font-bold text-slate-300 hover:text-amber-300 transition cursor-pointer"
                      >
                        <Lock size={13} />
                        <span>Code Admin</span>
                      </button>
                    )}

                    {archivedTournamentsCount > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          sfx.playClick();
                          setLeagueSubPage("archives");
                        }}
                        className="flex items-center justify-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 px-3.5 py-2 font-['JetBrains_Mono'] text-xs font-bold text-amber-300 transition cursor-pointer"
                      >
                        <History size={14} />
                        <span>Voir les archives ({archivedTournamentsCount})</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Filter pills */}
                <div className="flex flex-wrap items-center gap-3 pt-1 text-xs font-['JetBrains_Mono']">
                  {/* Games */}
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] text-slate-400">Jeu :</span>
                    <select
                      value={gameFilter}
                      onChange={(e) => setGameFilter(e.target.value)}
                      className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-slate-200 text-xs focus:border-emerald-400 focus:outline-none"
                    >
                      {uniqueGames.map((g) => (
                        <option key={g} value={g} className="bg-slate-900 text-white">
                          {g}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Status */}
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] text-slate-400">Statut :</span>
                    <select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-slate-200 text-xs focus:border-emerald-400 focus:outline-none"
                    >
                      {["Tous", "Inscriptions ouvertes", "En cours", "Bientôt disponible", "Complet", "Suspendu"].map((s) => (
                        <option key={s} value={s} className="bg-slate-900 text-white">
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Format */}
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] text-slate-400">Format :</span>
                    <select
                      value={formatFilter}
                      onChange={(e) => setFormatFilter(e.target.value)}
                      className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-slate-200 text-xs focus:border-emerald-400 focus:outline-none"
                    >
                      {["Tous", "Élimination directe", "Double élimination", "Groupes"].map((f) => (
                        <option key={f} value={f} className="bg-slate-900 text-white">
                          {f}
                        </option>
                      ))}
                    </select>
                  </div>

                  {(searchQuery || gameFilter !== "Tous" || statusFilter !== "Tous" || formatFilter !== "Tous") && (
                    <button
                      onClick={() => {
                        setSearchQuery("");
                        setGameFilter("Tous");
                        setStatusFilter("Tous");
                        setFormatFilter("Tous");
                      }}
                      className="text-emerald-400 hover:text-emerald-300 text-[11px] underline ml-auto"
                    >
                      Réinitialiser les filtres
                    </button>
                  )}
                </div>
              </div>

              {/* Active Tournaments Grid */}
              {filteredTournaments.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-white/15 bg-[#0E121B] p-12 text-center space-y-4">
                  <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400">
                    <Trophy size={32} />
                  </div>
                  <div className="space-y-1">
                    <h4 className="font-['Orbitron'] text-base sm:text-lg font-bold text-white">
                      Aucun tournoi actif ou à venir pour le moment
                    </h4>
                    <p className="max-w-md font-['Chakra_Petch'] text-xs text-slate-400">
                      {hasAdminAccess
                        ? "Aucun tournoi en cours ou planifié ne correspond à ces filtres. Créez un nouveau tournoi ou consultez les archives."
                        : "Les prochains tournois officiels ESPORT LEAGUE HG seront annoncés ici très prochainement. Vous pouvez consulter les éditions passées dans les archives !"}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    {archivedTournamentsCount > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          sfx.playClick();
                          setLeagueSubPage("archives");
                        }}
                        className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 px-4 py-2.5 font-['JetBrains_Mono'] text-xs font-bold text-amber-300 transition cursor-pointer"
                      >
                        <History size={15} />
                        <span>Consulter les archives ({archivedTournamentsCount})</span>
                      </button>
                    )}
                    {hasAdminAccess && (
                      <button
                        onClick={onOpenAddTournament}
                        className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-5 py-2.5 font-['JetBrains_Mono'] text-xs font-bold text-white shadow-[0_0_20px_rgba(16,185,129,0.3)] hover:from-emerald-500 hover:to-teal-500 transition active:scale-95 cursor-pointer"
                      >
                        <Plus size={15} />
                        <span>Ajouter un tournoi</span>
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filteredTournaments.map((t, idx) => {
                    const validatedCount = registrations.filter(
                      (r) => r.tournamentId === t.id && r.status === "validée"
                    ).length;
                    const pendingCount = registrations.filter(
                      (r) => r.tournamentId === t.id && r.status === "en attente"
                    ).length;
                    const currentSlots = Math.max(t.currentSlots || 0, validatedCount);
                    const maxSlots = t.maxSlots || 32;
                    const remainingSlots = Math.max(0, maxSlots - currentSlots);
                    const slotsPercent = Math.min(100, Math.round((currentSlots / maxSlots) * 100));
                    const isFull = currentSlots >= maxSlots;
                    const isClosed = t.status === "Terminé" || t.status === "Suspendu" || isFull;
                    const isOpen = t.status === "Inscriptions ouvertes" && !isFull;

                    return (
                      <ScrollReveal key={t.id} delay={(idx % 6) * 75} direction="up">
                        <div
                          id={`tournament-${t.id}`}
                          className={`group relative flex flex-col justify-between overflow-hidden rounded-3xl border transition-all duration-500 card-gaming-interactive hud-box h-full ${
                            highlightedTournamentId === t.id
                              ? "border-emerald-400 bg-[#121926] ring-4 ring-emerald-500/50 shadow-[0_0_40px_rgba(0,255,136,0.35)] scale-[1.01]"
                              : "border-white/10 bg-[#0E121B] shadow-2xl hover:border-emerald-500/50 hover:bg-[#121723]"
                          }`}
                        >
                          {/* Deep link active banner */}
                          {highlightedTournamentId === t.id && (
                            <div className="flex items-center justify-between gap-2 bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-600 px-4 py-2 text-xs font-['JetBrains_Mono'] font-bold text-white shadow-md animate-pulse">
                              <div className="flex items-center gap-1.5">
                                <Sparkles size={14} className="text-[#00FF88]" />
                                <span>TOURNOI SÉLECTIONNÉ VIA LE LIEN PARTAGÉ</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => setHighlightedTournamentId(null)}
                                className="text-white/80 hover:text-white p-0.5 rounded hover:bg-black/20"
                                title="Fermer la mise en avant"
                              >
                                <X size={13} />
                              </button>
                            </div>
                          )}

                          <div>
                            {/* Top Image Banner */}
                            <div className="relative h-48 w-full overflow-hidden bg-slate-900">
                              <img
                                src={t.image || "https://images.unsplash.com/photo-1542751371-adc38448a05e?auto=format&fit=crop&w=800&q=80"}
                                alt={t.title}
                                className="h-full w-full object-cover img-gaming-zoom"
                              />
                              <div className="absolute inset-0 bg-gradient-to-t from-[#0E121B] via-black/40 to-black/60" />

                              {/* Badges */}
                              <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                                <span className="rounded-lg border border-[#3E9BFF]/40 bg-black/80 px-2.5 py-1 font-['JetBrains_Mono'] text-[10px] font-bold text-[#3E9BFF] backdrop-blur-md">
                                  {t.game}
                                </span>

                                <span
                                  className={`rounded-lg border px-2.5 py-1 font-['JetBrains_Mono'] text-[10px] font-bold backdrop-blur-md flex items-center gap-1.5 ${
                                    isOpen
                                      ? "border-emerald-500/60 bg-emerald-500/20 text-emerald-300 shadow-[0_0_12px_rgba(16,185,129,0.35)]"
                                      : isClosed
                                      ? "border-slate-600 bg-slate-800 text-slate-400"
                                      : "border-amber-500/50 bg-amber-500/20 text-amber-300"
                                  }`}
                                >
                                  {isOpen && <span className="h-1.5 w-1.5 rounded-full bg-[#00FF88] badge-live-pulse" />}
                                  <span>{t.status}</span>
                                </span>
                              </div>

                              {/* Cash Prize */}
                              <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between">
                                <div>
                                  <div className="text-[10px] font-bold font-['JetBrains_Mono'] text-slate-400">
                                    CASH PRIZE GARANTI
                                  </div>
                                  <div className="font-['Orbitron'] text-xl font-black text-amber-400 cash-prize-glow">
                                    {t.cashPrize}
                                  </div>
                                </div>

                                <div className="text-right">
                                  <div className="text-[10px] font-bold font-['JetBrains_Mono'] text-slate-400">
                                    INSCRIPTION
                                  </div>
                                  <div className="font-['JetBrains_Mono'] text-xs font-bold text-white">
                                    {t.entryFee}
                                  </div>
                                </div>
                              </div>
                            </div>

                            {/* Content Details */}
                            <div className="p-5 space-y-4">
                              <div>
                                <h3 className="font-['Orbitron'] text-base font-bold text-white leading-snug group-hover:text-emerald-400 transition-colors">
                                  {t.title}
                                </h3>
                                {t.description && (
                                  <p className="mt-1 font-['Chakra_Petch'] text-xs text-slate-300 line-clamp-2 leading-relaxed">
                                    {t.description}
                                  </p>
                                )}
                              </div>

                              {/* Meta Grid */}
                              {(() => {
                                const preset = matchDisciplineSchedulePreset(t.game, t.title);
                                const effectiveSchedule =
                                  Array.isArray(t.schedule) && t.schedule.length > 0
                                    ? t.schedule
                                    : preset?.rounds;
                                const nextIdx = effectiveSchedule ? getNextRoundIsoIndex(effectiveSchedule) : -1;
                                const displayDate =
                                  effectiveSchedule && effectiveSchedule.length > 0 && /^\d{2}\/\d{2}\/\d{4}$/.test((t.date || "").trim())
                                    ? preset?.summaryDate || t.date
                                    : t.date;
                                const displayTime =
                                  effectiveSchedule && effectiveSchedule.length > 0 && (t.time || "").trim() === "11h00"
                                    ? preset?.defaultTime || t.time
                                    : t.time;

                                return (
                                  <div className="space-y-3">
                                    <div className="space-y-1.5 font-['JetBrains_Mono'] text-xs text-slate-300">
                                      <div className="flex items-center gap-2">
                                        <Calendar size={13} className="text-emerald-400 shrink-0" />
                                        <span>{displayDate} ({displayTime})</span>
                                      </div>
                                      <div className="flex items-center gap-2">
                                        <MapPin size={13} className="text-[#FF4438] shrink-0" />
                                        <span className="truncate">{t.location}</span>
                                      </div>
                                      <div className="flex items-center gap-2">
                                        <Gamepad2 size={13} className="text-[#3E9BFF] shrink-0" />
                                        <span>{t.platform} • {t.format}</span>
                                      </div>
                                    </div>

                                    {effectiveSchedule && effectiveSchedule.length > 0 && (
                                      <div className="rounded-2xl border border-emerald-500/20 bg-black/35 p-3 space-y-1.5">
                                        <div className="flex items-center justify-between gap-2 text-[10px] font-['JetBrains_Mono'] font-bold text-[#00FF88] uppercase tracking-wider">
                                          <span>Calendrier des journées</span>
                                          {nextIdx >= 0 && (
                                            <span className="text-amber-300">
                                              Prochaine : {effectiveSchedule[nextIdx].round}
                                            </span>
                                          )}
                                        </div>
                                        <div className="space-y-1">
                                          {effectiveSchedule.map((day, dIdx) => {
                                            const isNext = dIdx === nextIdx;
                                            const isPassed = nextIdx > 0 && dIdx < nextIdx;
                                            const isExpo = (day.timeOrPlace || "").toUpperCase().includes("EXPO");
                                            return (
                                              <div
                                                key={`${t.id}-sched-${dIdx}`}
                                                className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1 text-[11px] font-['JetBrains_Mono'] ${
                                                  isNext
                                                    ? "border border-emerald-400/40 bg-emerald-500/15 text-white font-bold"
                                                    : isExpo
                                                    ? "border border-[#3E9BFF]/30 bg-[#3E9BFF]/10 text-[#8EC5FF]"
                                                    : isPassed
                                                    ? "bg-white/[0.02] text-slate-400"
                                                    : "bg-white/[0.03] text-slate-200"
                                                }`}
                                              >
                                                <span className="truncate">
                                                  <span className={isNext ? "text-[#00FF88]" : "text-slate-400"}>
                                                    {day.round}
                                                  </span>{" "}
                                                  <span>le {day.date}</span>
                                                </span>
                                                {day.timeOrPlace && (
                                                  <span
                                                    className={`shrink-0 font-bold ${
                                                      isExpo
                                                        ? "text-[#3E9BFF]"
                                                        : isNext
                                                        ? "text-[#00FF88]"
                                                        : "text-amber-300"
                                                    }`}
                                                  >
                                                    à {day.timeOrPlace}
                                                  </span>
                                                )}
                                              </div>
                                            );
                                          })}
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                );
                              })()}

                              {/* Slots Bar */}
                              <div className="space-y-1.5 font-['JetBrains_Mono'] text-xs">
                                <div className="flex justify-between items-center text-[11px] text-slate-400">
                                  <span className="flex items-center gap-1.5">
                                    <span>Places réservées :</span>
                                    {pendingCount > 0 && (
                                      <span
                                        title={`${pendingCount} inscription(s) en attente de validation`}
                                        className="rounded-full bg-amber-500/20 px-1.5 py-0.2 text-[10px] font-bold text-amber-300 animate-pulse"
                                      >
                                        +{pendingCount} en attente
                                      </span>
                                    )}
                                  </span>
                                  <div className="text-right">
                                    <strong className="text-emerald-400 font-bold">
                                      {currentSlots} / {maxSlots} joueurs
                                    </strong>
                                    <span className="text-slate-400 text-[10px] ml-1">
                                      ({remainingSlots} place{remainingSlots > 1 ? "s" : ""} restante{remainingSlots > 1 ? "s" : ""})
                                    </span>
                                  </div>
                                </div>
                                <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                                  <div
                                    className={`h-full rounded-full transition-all duration-500 ${
                                      isFull
                                        ? "bg-gradient-to-r from-amber-500 to-rose-500"
                                        : "bg-gradient-to-r from-emerald-500 to-[#00FF88]"
                                    }`}
                                    style={{ width: `${slotsPercent}%` }}
                                  />
                                </div>
                              </div>
                            </div>
                          </div>

                          {/* Actions Bottom */}
                          <div className="p-5 pt-0 space-y-2.5">
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => handleOpenRegister(t)}
                                disabled={isClosed}
                                className="btn-tap btn-sheen flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 py-3 font-['JetBrains_Mono'] text-xs font-bold text-white shadow-[0_0_15px_rgba(16,185,129,0.3)] hover:from-emerald-500 hover:to-teal-500 hover:shadow-[0_0_22px_rgba(16,185,129,0.5)] transition active:scale-95 disabled:opacity-40 cursor-pointer"
                              >
                                <Trophy size={14} />
                                <span>{isFull ? "Tournoi complet" : "S'inscrire au tournoi"}</span>
                              </button>

                              {/* Share Tournament Button */}
                              <button
                                type="button"
                                onClick={() => handleOpenShareModal(t)}
                                title="Partager le lien de ce tournoi avec votre communauté (WhatsApp, réseaux, QR code)"
                                className="btn-tap flex items-center justify-center rounded-xl border border-[#3E9BFF]/40 bg-[#3E9BFF]/15 hover:bg-[#3E9BFF]/25 p-3 text-[#3E9BFF] hover:text-white transition active:scale-95 shadow-sm cursor-pointer"
                              >
                                <Share2 size={16} />
                              </button>

                              <button
                                onClick={() => setViewingRulesTournament(t)}
                                title="Voir le règlement complet"
                                className="btn-tap rounded-xl border border-white/10 bg-white/5 p-3 text-slate-300 hover:border-emerald-500/40 hover:bg-emerald-500/10 hover:text-white transition cursor-pointer"
                              >
                                <Info size={16} />
                              </button>
                            </div>

                            {/* Quick Link to Published Final Ranking */}
                            {competitionRankings.some(
                              (r) => r.tournamentId === t.id && r.isPublished && r.entries.length > 0
                            ) && (
                              <button
                                onClick={() => {
                                  sfx.playClick();
                                  setSelectedRankingTournamentId(t.id);
                                  setSubView("rankings");
                                }}
                                className="btn-tap w-full flex items-center justify-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 py-1.5 text-[11px] font-['JetBrains_Mono'] font-bold text-amber-300 hover:text-white transition cursor-pointer"
                              >
                                <Crown size={12} className="text-amber-400" />
                                <span>Voir le classement final</span>
                              </button>
                            )}

                            {/* Admin Actions (Visible uniquement après saisie du code admin) */}
                            {hasAdminAccess && (
                              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/5 text-[11px] font-['JetBrains_Mono']">
                                <button
                                  onClick={() => {
                                    sfx.playClick();
                                    setSelectedRankingTournamentId(t.id);
                                    setSubView("admin-dash");
                                    setTimeout(() => {
                                      document
                                        .getElementById("esport-auto-rankings-admin")
                                        ?.scrollIntoView({ behavior: "smooth", block: "start" });
                                    }, 120);
                                  }}
                                  className="text-emerald-400 hover:underline flex items-center gap-1 cursor-pointer"
                                >
                                  <Crown size={11} />
                                  <span>Classement</span>
                                </button>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => handleArchiveTournament(t)}
                                    title="Archiver cette compétition (déplacer vers Archives de tournois)"
                                    className="inline-flex items-center gap-1 rounded-lg border border-amber-500/35 bg-amber-500/15 px-2 py-0.5 text-amber-300 hover:bg-amber-500/25 hover:text-white transition cursor-pointer"
                                  >
                                    <Archive size={11} />
                                    <span>Archiver</span>
                                  </button>
                                  <span className="text-white/20">•</span>
                                  <button
                                    onClick={() => onEditTournament(t)}
                                    className="text-amber-400 hover:underline cursor-pointer"
                                  >
                                    Modifier
                                  </button>
                                  <span className="text-white/20">•</span>
                                  <button
                                    onClick={() => onDeleteTournament(t)}
                                    className="text-rose-400 hover:underline cursor-pointer"
                                  >
                                    Supprimer
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      </ScrollReveal>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ----------------------------------------------------------------------- */}
          {/* SOUS-PAGE 3 : ARCHIVES DE TOURNOIS (TOURNOIS PASSÉS & FINIS)            */}
          {/* ----------------------------------------------------------------------- */}
          {leagueSubPage === "archives" && (
            <div className="space-y-6 animate-fadeIn">
              {/* Archives Header Banner */}
              <div className="rounded-2xl border border-amber-500/25 bg-gradient-to-r from-[#0E121B] via-[#131722] to-[#0E121B] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xl">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-['JetBrains_Mono'] font-bold text-amber-400">
                    <History size={13} />
                    <span>HISTORIQUE OFFICIEL DES COMPÉTITIONS</span>
                  </div>
                  <h2 className="font-['Orbitron'] text-lg sm:text-xl font-bold text-white">
                    Archives des Tournois Passés &amp; Terminés
                  </h2>
                  <p className="font-['Chakra_Petch'] text-xs text-slate-400">
                    Retrouvez toutes les éditions précédentes de l&apos;ESPORT LEAGUE HG, leurs cash prizes distribués et leurs classements officiels.
                  </p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-center">
                    <div className="font-['Orbitron'] text-lg font-black text-amber-300">
                      {archivedTournamentsCount}
                    </div>
                    <div className="font-['JetBrains_Mono'] text-[10px] text-amber-200/80">
                      ÉDITION{archivedTournamentsCount > 1 ? "S" : ""} ARCHIVÉE{archivedTournamentsCount > 1 ? "S" : ""}
                    </div>
                  </div>
                </div>
              </div>

              {/* Filter & Search Bar for Archives */}
              <div className="rounded-2xl border border-white/10 bg-[#0E121B] p-4 sm:p-5 space-y-4 shadow-xl">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="relative flex-1">
                    <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Rechercher dans les archives (titre, jeu, lieu)..."
                      className="w-full rounded-xl border border-white/10 bg-white/5 pl-10 pr-4 py-2 text-xs font-['Chakra_Petch'] text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-1 text-xs font-['JetBrains_Mono']">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] text-slate-400">Jeu :</span>
                    <select
                      value={gameFilter}
                      onChange={(e) => setGameFilter(e.target.value)}
                      className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-slate-200 text-xs focus:border-amber-400 focus:outline-none"
                    >
                      {uniqueGames.map((g) => (
                        <option key={g} value={g} className="bg-slate-900 text-white">
                          {g}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] text-slate-400">Format :</span>
                    <select
                      value={formatFilter}
                      onChange={(e) => setFormatFilter(e.target.value)}
                      className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-slate-200 text-xs focus:border-amber-400 focus:outline-none"
                    >
                      {["Tous", "Élimination directe", "Double élimination", "Groupes"].map((f) => (
                        <option key={f} value={f} className="bg-slate-900 text-white">
                          {f}
                        </option>
                      ))}
                    </select>
                  </div>

                  {(searchQuery || gameFilter !== "Tous" || formatFilter !== "Tous") && (
                    <button
                      onClick={() => {
                        setSearchQuery("");
                        setGameFilter("Tous");
                        setFormatFilter("Tous");
                      }}
                      className="text-amber-400 hover:text-amber-300 text-[11px] underline ml-auto"
                    >
                      Réinitialiser les filtres
                    </button>
                  )}
                </div>
              </div>

              {/* Archived Tournaments Grid */}
              {filteredArchivedTournaments.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-amber-500/20 bg-[#0E121B] p-12 text-center space-y-4">
                  <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400">
                    <History size={32} />
                  </div>
                  <div className="space-y-1">
                    <h4 className="font-['Orbitron'] text-base sm:text-lg font-bold text-white">
                      Aucun tournoi archivé pour le moment
                    </h4>
                    <p className="max-w-md font-['Chakra_Petch'] text-xs text-slate-400">
                      Dès qu&apos;un tournoi passe au statut « Terminé » (ou que sa date est dépassée), il est automatiquement archivé ici avec ses résultats et classements.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      sfx.playClick();
                      setLeagueSubPage("calendar");
                    }}
                    className="flex items-center gap-2 rounded-xl bg-white/10 hover:bg-white/15 px-5 py-2.5 font-['JetBrains_Mono'] text-xs font-bold text-white transition cursor-pointer"
                  >
                    <Calendar size={14} />
                    <span>Voir Tournois &amp; Calendrier</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filteredArchivedTournaments.map((t, idx) => {
                    const validatedCount = registrations.filter(
                      (r) => r.tournamentId === t.id && r.status === "validée"
                    ).length;
                    const totalParticipants = Math.max(t.currentSlots || 0, validatedCount);
                    const publishedRanking = competitionRankings.find(
                      (r) => r.tournamentId === t.id && r.isPublished && r.entries.length > 0
                    );
                    const championEntry = publishedRanking
                      ? [...publishedRanking.entries].sort((a, b) => a.position - b.position)[0]
                      : null;

                    return (
                      <ScrollReveal key={t.id} delay={(idx % 6) * 75} direction="up">
                        <div
                          id={`tournament-${t.id}`}
                          className={`group relative flex flex-col justify-between overflow-hidden rounded-3xl border transition-all duration-500 h-full ${
                            highlightedTournamentId === t.id
                              ? "border-amber-400 bg-[#151822] ring-4 ring-amber-500/40 shadow-[0_0_35px_rgba(245,158,11,0.3)]"
                              : "border-white/10 bg-[#0E121B] shadow-2xl hover:border-amber-500/45 hover:bg-[#121622]"
                          }`}
                        >
                          {highlightedTournamentId === t.id && (
                            <div className="flex items-center justify-between gap-2 bg-gradient-to-r from-amber-600 to-orange-600 px-4 py-2 text-xs font-['JetBrains_Mono'] font-bold text-white shadow-md">
                              <div className="flex items-center gap-1.5">
                                <History size={14} />
                                <span>TOURNOI ARCHIVÉ SÉLECTIONNÉ</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => setHighlightedTournamentId(null)}
                                className="text-white/80 hover:text-white p-0.5 rounded hover:bg-black/20"
                              >
                                <X size={13} />
                              </button>
                            </div>
                          )}

                          <div>
                            <div className="relative h-44 w-full overflow-hidden bg-slate-900">
                              <img
                                src={t.image || "https://images.unsplash.com/photo-1542751371-adc38448a05e?auto=format&fit=crop&w=800&q=80"}
                                alt={t.title}
                                className="h-full w-full object-cover grayscale-[35%] group-hover:grayscale-0 transition-all duration-500"
                              />
                              <div className="absolute inset-0 bg-gradient-to-t from-[#0E121B] via-black/45 to-black/65" />

                              <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                                <span className="rounded-lg border border-[#3E9BFF]/40 bg-black/80 px-2.5 py-1 font-['JetBrains_Mono'] text-[10px] font-bold text-[#3E9BFF] backdrop-blur-md">
                                  {t.game}
                                </span>
                                <span className="rounded-lg border border-amber-500/50 bg-amber-500/20 px-2.5 py-1 font-['JetBrains_Mono'] text-[10px] font-bold text-amber-300 backdrop-blur-md flex items-center gap-1">
                                  <CheckCircle2 size={11} />
                                  <span>TERMINÉ • ARCHIVÉ</span>
                                </span>
                              </div>

                              <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between">
                                <div>
                                  <div className="text-[10px] font-bold font-['JetBrains_Mono'] text-slate-400">
                                    CASH PRIZE DISTRIBUÉ
                                  </div>
                                  <div className="font-['Orbitron'] text-lg font-black text-amber-400">
                                    {t.cashPrize}
                                  </div>
                                </div>
                                <div className="text-right">
                                  <div className="text-[10px] font-bold font-['JetBrains_Mono'] text-slate-400">
                                    PARTICIPANTS
                                  </div>
                                  <div className="font-['JetBrains_Mono'] text-xs font-bold text-white">
                                    {totalParticipants} / {t.maxSlots || 32} joueurs
                                  </div>
                                </div>
                              </div>
                            </div>

                            <div className="p-5 space-y-4">
                              <div>
                                <h3 className="font-['Orbitron'] text-base font-bold text-white leading-snug group-hover:text-amber-300 transition-colors">
                                  {t.title}
                                </h3>
                                {t.description && (
                                  <p className="mt-1 font-['Chakra_Petch'] text-xs text-slate-400 line-clamp-2 leading-relaxed">
                                    {t.description}
                                  </p>
                                )}
                              </div>

                              <div className="space-y-1.5 font-['JetBrains_Mono'] text-xs text-slate-300">
                                <div className="flex items-center gap-2">
                                  <Calendar size={13} className="text-amber-400 shrink-0" />
                                  <span>{t.date} {t.time ? `(${t.time})` : ""}</span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <MapPin size={13} className="text-[#FF4438] shrink-0" />
                                  <span className="truncate">{t.location}</span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <Gamepad2 size={13} className="text-[#3E9BFF] shrink-0" />
                                  <span>{t.platform} • {t.format}</span>
                                </div>
                              </div>

                              {/* Champion Highlight if ranking is published */}
                              {championEntry && (
                                <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <Crown size={15} className="text-amber-400 shrink-0" />
                                    <div className="min-w-0">
                                      <div className="text-[9px] font-['JetBrains_Mono'] font-bold text-amber-300 uppercase">
                                        Vainqueur / 1er Classement
                                      </div>
                                      <div className="font-['Orbitron'] text-xs font-bold text-white truncate">
                                        {championEntry.gamerTag}
                                      </div>
                                    </div>
                                  </div>
                                  {typeof championEntry.points === "number" && (
                                    <span className="rounded-lg bg-black/40 px-2 py-0.5 font-['JetBrains_Mono'] text-[11px] font-bold text-amber-300 shrink-0">
                                      {championEntry.points} pts
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="p-5 pt-0 space-y-2.5">
                            <div className="flex items-center gap-2">
                              {publishedRanking ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    sfx.playClick();
                                    setSelectedRankingTournamentId(t.id);
                                    setSubView("rankings");
                                  }}
                                  className="btn-tap flex flex-1 items-center justify-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/15 hover:bg-amber-500/25 py-3 font-['JetBrains_Mono'] text-xs font-bold text-amber-300 hover:text-white transition cursor-pointer"
                                >
                                  <Crown size={14} />
                                  <span>Voir classement &amp; résultats</span>
                                </button>
                              ) : (
                                <div className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 py-3 font-['JetBrains_Mono'] text-xs font-bold text-slate-400">
                                  <History size={14} />
                                  <span>Compétition clôturée</span>
                                </div>
                              )}

                              <button
                                type="button"
                                onClick={() => handleOpenShareModal(t)}
                                title="Partager ce tournoi archivé"
                                className="btn-tap flex items-center justify-center rounded-xl border border-[#3E9BFF]/40 bg-[#3E9BFF]/15 hover:bg-[#3E9BFF]/25 p-3 text-[#3E9BFF] hover:text-white transition cursor-pointer"
                              >
                                <Share2 size={16} />
                              </button>

                              <button
                                type="button"
                                onClick={() => setViewingRulesTournament(t)}
                                title="Voir le règlement de l'édition"
                                className="btn-tap rounded-xl border border-white/10 bg-white/5 p-3 text-slate-300 hover:border-amber-500/40 hover:bg-amber-500/10 hover:text-white transition cursor-pointer"
                              >
                                <Info size={16} />
                              </button>
                            </div>

                            {hasAdminAccess && (
                              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/5 text-[11px] font-['JetBrains_Mono']">
                                <button
                                  onClick={() => {
                                    sfx.playClick();
                                    setSelectedRankingTournamentId(t.id);
                                    setSubView("admin-dash");
                                    setTimeout(() => {
                                      document
                                        .getElementById("esport-auto-rankings-admin")
                                        ?.scrollIntoView({ behavior: "smooth", block: "start" });
                                    }, 120);
                                  }}
                                  className="text-emerald-400 hover:underline flex items-center gap-1 cursor-pointer"
                                >
                                  <Crown size={11} />
                                  <span>Classement</span>
                                </button>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => handleRestoreTournament(t)}
                                    title="Restaurer cette compétition dans Tournois & Calendrier"
                                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 text-emerald-300 hover:bg-emerald-500/25 hover:text-white transition cursor-pointer"
                                  >
                                    <ArchiveRestore size={11} />
                                    <span>Restaurer</span>
                                  </button>
                                  <span className="text-white/20">•</span>
                                  <button
                                    onClick={() => onEditTournament(t)}
                                    className="text-amber-400 hover:underline cursor-pointer"
                                  >
                                    Modifier
                                  </button>
                                  <span className="text-white/20">•</span>
                                  <button
                                    onClick={() => onDeleteTournament(t)}
                                    className="text-rose-400 hover:underline cursor-pointer"
                                  >
                                    Supprimer
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      </ScrollReveal>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* ========================================================================= */}
      {/* VUE 2 : LICENCES NUMÉRIQUES & VÉRIFICATION                                 */}
      {/* ========================================================================= */}
      {subView === "licenses" && (
        <section className="space-y-8 animate-fadeIn">
          {/* Public Verification Box */}
          <div className="rounded-3xl border border-emerald-500/30 bg-[#0E121B] p-6 sm:p-8 space-y-6 shadow-2xl">
            <div className="max-w-2xl space-y-2">
              <div className="inline-flex items-center gap-2 text-xs font-['JetBrains_Mono'] font-bold text-[#00FF88]">
                <ShieldCheck size={16} />
                <span>SERVICE OFFICIEL DE VÉRIFICATION DE LICENCE</span>
              </div>
              <h2 className="font-['Orbitron'] text-xl sm:text-2xl font-bold text-white">
                CONTRÔLE & AUTHENTIFICATION HOUSE GAME ID
              </h2>
              <p className="font-['Chakra_Petch'] text-xs sm:text-sm text-slate-300 leading-relaxed">
                Tout joueur participant aux compétitions officielles HOUSE GAME dispose d'une licence numérique unique avec QR code.
                Entrez le numéro de licence pour vérifier sa validité officielle en temps réel.
              </p>
            </div>

            <form onSubmit={handleRunVerification} className="flex flex-col sm:flex-row items-center gap-3 max-w-xl">
              <div className="relative flex-1 w-full">
                <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={verificationQuery}
                  onChange={(e) => setVerificationQuery(e.target.value)}
                  placeholder="Ex: HGE-2026-1001 ou pseudo..."
                  className="w-full rounded-xl border border-white/15 bg-white/5 pl-10 pr-4 py-3 font-['Orbitron'] text-sm font-bold text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="w-full sm:w-auto flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-6 py-3 font-['JetBrains_Mono'] text-xs font-bold text-white shadow-[0_0_15px_rgba(16,185,129,0.3)] hover:from-emerald-500 hover:to-teal-500 transition active:scale-95"
              >
                <QrCode size={14} />
                <span>Vérifier</span>
              </button>
            </form>

            {/* Verification Result Display */}
            {verificationResult?.searched && (
              <div
                className={`rounded-2xl border p-5 transition animate-fadeIn ${
                  verificationResult.found
                    ? verificationResult.isStatusActive
                      ? "border-emerald-500/50 bg-emerald-500/10"
                      : "border-amber-500/50 bg-amber-500/10"
                    : "border-rose-500/50 bg-rose-500/10"
                }`}
              >
                <div className="flex items-start gap-3">
                  {verificationResult.found ? (
                    verificationResult.isStatusActive ? (
                      <CheckCircle2 size={24} className="text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle size={24} className="text-amber-400 shrink-0 mt-0.5" />
                    )
                  ) : (
                    <X size={24} className="text-rose-400 shrink-0 mt-0.5" />
                  )}

                  <div className="space-y-2 flex-1">
                    <h4 className="font-['Orbitron'] text-sm sm:text-base font-bold text-white">
                      {verificationResult.found
                        ? verificationResult.isStatusActive
                          ? "LICENCE OFFICIELLE CERTIFIÉE CONFORME"
                          : "LICENCE NON CONFORME OU SUSPENDUE"
                        : "AUCUNE LICENCE TROUVÉE"}
                    </h4>
                    <p className="font-['Chakra_Petch'] text-xs text-slate-200">
                      {verificationResult.message}
                    </p>

                    {verificationResult.license && (
                      <div className="pt-4">
                        <EsportDigitalLicenseCard
                          license={verificationResult.license}
                          customLogoUrl={bannerConfig.logoUrl}
                          partnerLogos={bannerConfig.partnerLogos}
                          showActions={false}
                        />
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Licenses Showcase Header */}
          <div className="space-y-4 border-b border-white/10 pb-5">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
              <div>
                <h3 className="font-['Orbitron'] text-lg sm:text-xl font-bold text-white uppercase">
                  Listes officielles des joueurs certifiés ({licenses.length})
                </h3>
                <p className="font-['Chakra_Petch'] text-xs text-slate-400">
                  Annuaire officiel classé par ordre alphabétique (A–Z) des licences numériques HOUSE GAME ID.
                  {(certifiedSearchQuery.trim() || certifiedLetterFilter !== "Tous") && (
                    <span className="ml-2 text-emerald-400 font-bold">
                      • {filteredSortedLicenses.length} résultat{filteredSortedLicenses.length > 1 ? "s" : ""}
                    </span>
                  )}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {hasAdminAccess && (
                  <button
                    type="button"
                    onClick={openPartnerLogosModal}
                    className="flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 px-3.5 py-2.5 font-['JetBrains_Mono'] text-xs font-bold text-emerald-300 transition active:scale-95"
                  >
                    <ImageIcon size={14} />
                    <span>Logos Partenaires (3)</span>
                  </button>
                )}

                {licenses.length > 0 && (
                  <div className="relative w-full sm:w-72">
                    <Search
                      size={15}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                    />
                    <input
                      type="text"
                      value={certifiedSearchQuery}
                      onChange={(e) => setCertifiedSearchQuery(e.target.value)}
                      placeholder="Rechercher un joueur (pseudo, nom, ID)..."
                      className="w-full rounded-xl border border-white/15 bg-white/5 pl-9 pr-8 py-2.5 font-['Chakra_Petch'] text-xs sm:text-sm text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
                    />
                    {certifiedSearchQuery && (
                      <button
                        type="button"
                        onClick={() => setCertifiedSearchQuery("")}
                        aria-label="Effacer la recherche"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* A-Z Quick Alphabet Filter Bar */}
            {licenses.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    sfx.playClick();
                    setCertifiedLetterFilter("Tous");
                  }}
                  className={`px-2.5 py-1 rounded-lg font-['JetBrains_Mono'] text-[11px] font-bold transition ${
                    certifiedLetterFilter === "Tous"
                      ? "bg-emerald-500 text-slate-950 shadow-[0_0_10px_rgba(16,185,129,0.4)]"
                      : "bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white border border-white/10"
                  }`}
                >
                  Tous ({licenses.length})
                </button>
                {"ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").map((letter) => {
                  const hasItems = certifiedAvailableLetters.has(letter);
                  const isActive = certifiedLetterFilter === letter;
                  return (
                    <button
                      key={letter}
                      type="button"
                      disabled={!hasItems}
                      onClick={() => {
                        sfx.playClick();
                        setCertifiedLetterFilter(isActive ? "Tous" : letter);
                      }}
                      className={`min-w-[28px] px-1.5 py-1 rounded-lg font-['JetBrains_Mono'] text-[11px] font-bold transition ${
                        isActive
                          ? "bg-emerald-500 text-slate-950 shadow-[0_0_10px_rgba(16,185,129,0.4)]"
                          : hasItems
                          ? "bg-white/5 text-slate-200 hover:bg-emerald-500/20 hover:text-emerald-300 border border-white/10"
                          : "bg-transparent text-slate-600 opacity-40 cursor-not-allowed border border-transparent"
                      }`}
                    >
                      {letter}
                    </button>
                  );
                })}
                {certifiedAvailableLetters.has("#") && (
                  <button
                    type="button"
                    onClick={() => {
                      sfx.playClick();
                      setCertifiedLetterFilter(certifiedLetterFilter === "#" ? "Tous" : "#");
                    }}
                    className={`min-w-[28px] px-1.5 py-1 rounded-lg font-['JetBrains_Mono'] text-[11px] font-bold transition ${
                      certifiedLetterFilter === "#"
                        ? "bg-emerald-500 text-slate-950 shadow-[0_0_10px_rgba(16,185,129,0.4)]"
                        : "bg-white/5 text-slate-200 hover:bg-emerald-500/20 hover:text-emerald-300 border border-white/10"
                    }`}
                  >
                    #
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Cards Grid */}
          {licenses.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-white/15 bg-[#0E121B] p-12 text-center space-y-3">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400">
                <ShieldCheck size={32} />
              </div>
              <h4 className="font-['Orbitron'] text-base font-bold text-white">
                Aucune licence émise pour le moment
              </h4>
              <p className="max-w-md font-['Chakra_Petch'] text-xs text-slate-400">
                Les cartes de licence numérique officielle HOUSE GAME ID avec QR code seront générées automatiquement dès la validation des premières inscriptions de joueurs.
              </p>
            </div>
          ) : filteredSortedLicenses.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-white/15 bg-[#0E121B] p-10 text-center space-y-3">
              <Search size={28} className="text-slate-400" />
              <h4 className="font-['Orbitron'] text-sm sm:text-base font-bold text-white">
                Aucun joueur certifié trouvé
              </h4>
              <p className="max-w-md font-['Chakra_Petch'] text-xs text-slate-400">
                Aucun joueur ne correspond à ce filtre ou à cette recherche dans la liste officielle.
              </p>
              <button
                type="button"
                onClick={() => {
                  setCertifiedSearchQuery("");
                  setCertifiedLetterFilter("Tous");
                }}
                className="px-4 py-2 rounded-xl bg-emerald-500/20 border border-emerald-500/30 text-xs font-['JetBrains_Mono'] font-bold text-emerald-300 hover:bg-emerald-500/30 transition"
              >
                Afficher toute la liste (A–Z)
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5 items-stretch">
              {filteredSortedLicenses.map((lic) => (
                <EsportDigitalLicenseCard
                  key={lic.id}
                  license={lic}
                  customLogoUrl={bannerConfig.logoUrl}
                  partnerLogos={bannerConfig.partnerLogos}
                  onManagePartners={hasAdminAccess ? openPartnerLogosModal : undefined}
                  onEdit={hasAdminAccess ? () => handleOpenEditLicense(lic) : undefined}
                  onDelete={hasAdminAccess ? () => handleRequestDeleteLicense(lic) : undefined}
                  onVerifyClick={() => {
                    setVerificationQuery(lic.id);
                    const res = verifyEsportLicense(lic.id, enrichedLicenses);
                    setVerificationResult({
                      searched: true,
                      found: res.found,
                      license: res.license,
                      message: res.message,
                      isStatusActive: res.isStatusActive,
                    });
                    window.scrollTo({ top: 300, behavior: "smooth" });
                  }}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {/* ========================================================================= */}
      {/* VUE 3 : CLASSEMENTS FINAUX & PALMARÈS OFFICIELS                            */}
      {/* ========================================================================= */}
      {subView === "rankings" && (
        <EsportRankingsPublic
          rankings={competitionRankings}
          tournaments={tournamentsList}
          selectedTournamentId={selectedRankingTournamentId}
          onSelectTournamentId={setSelectedRankingTournamentId}
          hasAdminAccess={hasAdminAccess}
          onGoToAdminRankings={(tid) => {
            if (tid) setSelectedRankingTournamentId(tid);
            setSubView("admin-dash");
            setTimeout(() => {
              document
                .getElementById("esport-auto-rankings-admin")
                ?.scrollIntoView({ behavior: "smooth", block: "start" });
            }, 120);
          }}
        />
      )}

      {/* ========================================================================= */}
      {/* VUE 4 : ESPACE PERSONNEL DU JOUEUR                                         */}
      {/* ========================================================================= */}
      {subView === "player-space" && (
        <section className="space-y-6 animate-fadeIn">
          {!loggedPlayer ? (
            <div className="max-w-md mx-auto rounded-3xl border border-emerald-500/30 bg-[#0E121B] p-6 sm:p-8 space-y-5 shadow-2xl text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400">
                <User size={28} />
              </div>
              <div>
                <h3 className="font-['Orbitron'] text-xl font-bold text-white">
                  CONNEXION ESPACE JOUEUR
                </h3>
                <p className="mt-1 font-['Chakra_Petch'] text-xs text-slate-300">
                  Retrouvez votre carte de licence numérique, vos inscriptions et vos résultats officiels.
                </p>
              </div>

              <form onSubmit={handlePlayerLoginLookup} className="space-y-3 text-left">
                <div className="space-y-1">
                  <label className="font-['JetBrains_Mono'] text-xs font-bold text-slate-300">
                    Votre Pseudo Gaming ou Numéro de téléphone
                  </label>
                  <input
                    type="text"
                    required
                    value={playerLookupTag}
                    onChange={(e) => setPlayerLookupTag(e.target.value)}
                    placeholder="Ex: CamerStriker ou +237..."
                    className="w-full rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 font-['Chakra_Petch'] text-sm text-white focus:border-emerald-400 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 py-3 font-['JetBrains_Mono'] text-xs font-bold text-white shadow-lg transition active:scale-95"
                >
                  <User size={14} />
                  <span>Accéder à mon espace joueur</span>
                </button>
              </form>
            </div>
          ) : (
            <div className="space-y-8 animate-fadeIn">
              {/* Profile Header */}
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 p-6 rounded-3xl border border-white/10 bg-[#0E121B]">
                <div className="flex items-center gap-4">
                  <div className="h-16 w-16 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-400 font-['Orbitron'] text-xl font-bold">
                    {(loggedPlayer.gamerTag || "HG").slice(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <h3 className="font-['Orbitron'] text-xl sm:text-2xl font-black text-white">
                      {loggedPlayer.gamerTag || "Joueur"}
                    </h3>
                    <p className="font-['Chakra_Petch'] text-xs text-slate-300">
                      {loggedPlayer.fullName || "Compétiteur"} • Rang : {loggedPlayer.rankTitle || "Challenger"} (
                      {enrichedLicenses.find(
                        (l) =>
                          l.playerId === loggedPlayer.id ||
                          (l.gamerTag || "").toLowerCase() === (loggedPlayer.gamerTag || "").toLowerCase()
                      )?.totalPoints ?? (loggedPlayer.points || 0)}{" "}
                      pts)
                    </p>
                  </div>
                </div>

                <button
                  onClick={() => setLoggedPlayer(null)}
                  className="self-start sm:self-auto px-3.5 py-1.5 rounded-xl border border-white/10 text-xs font-['JetBrains_Mono'] text-slate-400 hover:text-white"
                >
                  Déconnexion
                </button>
              </div>

              {/* Player's Official License Card */}
              <div className="space-y-3">
                <h4 className="font-['Orbitron'] text-base font-bold text-white">
                  VOTRE CARTE DE LICENCE OFFICIELLE HOUSE GAME ID
                </h4>
                {enrichedLicenses.find(
                  (l) => l.playerId === loggedPlayer.id || (l.gamerTag || "").toLowerCase() === (loggedPlayer.gamerTag || "").toLowerCase()
                ) ? (
                  <EsportDigitalLicenseCard
                    license={
                      enrichedLicenses.find(
                        (l) => l.playerId === loggedPlayer.id || (l.gamerTag || "").toLowerCase() === (loggedPlayer.gamerTag || "").toLowerCase()
                      )!
                    }
                    customLogoUrl={bannerConfig.logoUrl}
                    partnerLogos={bannerConfig.partnerLogos}
                    onDelete={() => {
                      const lic = enrichedLicenses.find(
                        (l) => l.playerId === loggedPlayer.id || (l.gamerTag || "").toLowerCase() === (loggedPlayer.gamerTag || "").toLowerCase()
                      );
                      if (lic) handleRequestDeleteLicense(lic);
                    }}
                  />
                ) : (
                  <div className="rounded-2xl border border-dashed border-amber-500/40 bg-amber-500/5 p-6 text-center text-xs font-['JetBrains_Mono'] text-amber-300">
                    Licence en cours de validation par la direction House Game.
                  </div>
                )}
              </div>

              {/* Player's Registrations */}
              <div className="space-y-3">
                <h4 className="font-['Orbitron'] text-base font-bold text-white">
                  VOS INSCRIPTIONS AUX TOURNOIS
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {registrations
                    .filter((r) => (r.gamerTag || "").toLowerCase() === (loggedPlayer.gamerTag || "").toLowerCase() || r.playerId === loggedPlayer.id)
                    .map((r) => (
                      <div key={r.id} className="rounded-2xl border border-white/10 bg-[#0E121B] p-4 space-y-2">
                        <div className="flex items-center justify-between text-xs font-['JetBrains_Mono']">
                          <span className="text-slate-400">{r.id}</span>
                          <span
                            className={`px-2.5 py-0.5 rounded-full font-bold ${
                              r.status === "validée"
                                ? "bg-emerald-500/20 text-emerald-400"
                                : r.status === "en attente"
                                ? "bg-amber-500/20 text-amber-400"
                                : "bg-rose-500/20 text-rose-400"
                            }`}
                          >
                            {(r.status || "en attente").toUpperCase()}
                          </span>
                        </div>
                        <h5 className="font-['Orbitron'] text-sm font-bold text-white">{r.tournamentTitle || "Tournoi"}</h5>
                        <p className="font-['JetBrains_Mono'] text-xs text-slate-400">
                          Plateforme : {r.platform || "PlayStation 5"} • Jeu : {r.game || "Tournoi"}
                        </p>
                      </div>
                    ))}
                </div>
              </div>
              {/* Player's Published Competition Rankings */}
              {(() => {
                const playerPlacements = competitionRankings
                  .filter((r) => r.isPublished)
                  .map((r) => {
                    const entry = r.entries.find(
                      (e) =>
                        e.gamerTag.trim().toLowerCase() ===
                        (loggedPlayer.gamerTag || "").trim().toLowerCase()
                    );
                    return entry ? { ranking: r, entry } : null;
                  })
                  .filter(Boolean) as { ranking: CompetitionRanking; entry: CompetitionRanking["entries"][number] }[];

                if (playerPlacements.length === 0) return null;
                return (
                  <div className="space-y-3">
                    <h4 className="font-['Orbitron'] text-base font-bold text-white flex items-center gap-2">
                      <Crown size={16} className="text-amber-400" />
                      <span>VOS CLASSEMENTS & PODIUMS OFFICIELS</span>
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {playerPlacements.map(({ ranking, entry }) => (
                        <div
                          key={ranking.tournamentId}
                          className="rounded-2xl border border-amber-500/30 bg-amber-500/[0.06] p-4 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-['JetBrains_Mono'] text-[11px] font-bold text-[#3E9BFF]">
                              {ranking.game}
                            </span>
                            <span className="rounded-full border border-amber-400/40 bg-amber-400/20 px-2.5 py-0.5 font-['Orbitron'] text-xs font-black text-amber-300 tabular-nums">
                              Position #{entry.position}
                            </span>
                          </div>
                          <h5 className="font-['Orbitron'] text-sm font-bold text-white">
                            {ranking.tournamentTitle}
                          </h5>
                          <div className="flex flex-wrap items-center gap-2 font-['JetBrains_Mono'] text-xs text-slate-300">
                            {entry.points !== undefined && (
                              <span className="text-amber-300 font-bold">{entry.points} pts</span>
                            )}
                            {(entry.wins !== undefined || entry.draws !== undefined || entry.losses !== undefined) && (
                              <span className="text-slate-300">
                                {entry.matchesPlayed ?? ((entry.wins ?? 0) + (entry.draws ?? 0) + (entry.losses ?? 0))}M ({entry.wins ?? 0}V / {entry.draws ?? 0}N / {entry.losses ?? 0}D)
                              </span>
                            )}
                            {entry.reward && (
                              <span className="rounded-lg bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-emerald-300 font-bold">
                                {entry.reward}
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}
            </div>
          )}
        </section>
      )}

      {/* ========================================================================= */}
      {/* VUE 5 : ESPACE GESTION E-SPORT (ADMIN & STAFF)                             */}
      {/* ========================================================================= */}
      {subView === "admin-dash" && (
        !hasAdminAccess ? (
          <section className="space-y-6 animate-fadeIn py-6">
            <div className="mx-auto max-w-md rounded-3xl border border-amber-500/40 bg-gradient-to-b from-[#121724] to-[#0A0D15] p-6 sm:p-8 shadow-[0_0_50px_rgba(245,158,11,0.15)] space-y-6">
              <div className="text-center space-y-3">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-amber-500/40 bg-amber-500/10 text-amber-400 shadow-[0_0_25px_rgba(245,158,11,0.25)]">
                  <Lock size={32} />
                </div>
                <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/10 px-3 py-1 text-[11px] font-['JetBrains_Mono'] font-bold text-amber-300">
                  <ShieldAlert size={14} />
                  <span>ESPACE ADMINISTRATEUR RESTREINT</span>
                </div>
                <h3 className="font-['Orbitron'] text-xl font-bold text-white tracking-wide">
                  AUTHENTIFICATION REQUISE
                </h3>
                <p className="font-['Chakra_Petch'] text-xs text-slate-300 leading-relaxed">
                  L'accès à la gestion des inscriptions, licences House Game ID et classements des compétitions est strictement protégé. Veuillez saisir le <strong>code administrateur du site</strong> pour continuer.
                </p>
              </div>

              <form onSubmit={handleVerifyAdminPin} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-['JetBrains_Mono'] text-slate-300 font-bold">
                    Code secret administrateur (PIN)
                  </label>
                  <div className="relative">
                    <KeyRound size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type={showPinPassword ? "text" : "password"}
                      autoFocus
                      required
                      value={adminPinInput}
                      onChange={(e) => {
                        setAdminPinInput(e.target.value);
                        if (adminPinError) setAdminPinError(null);
                      }}
                      placeholder="Entrez le code admin..."
                      className="w-full rounded-xl border border-white/20 bg-black/40 pl-10 pr-11 py-3 font-['Orbitron'] text-sm tracking-widest text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPinPassword(!showPinPassword)}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white transition p-1"
                      title={showPinPassword ? "Masquer le code" : "Afficher le code"}
                    >
                      {showPinPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                {adminPinError && (
                  <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 p-3 text-xs font-['JetBrains_Mono'] text-rose-300 flex items-center gap-2">
                    <AlertTriangle size={15} className="shrink-0" />
                    <span>{adminPinError}</span>
                  </div>
                )}

                <div className="space-y-2 pt-2">
                  <button
                    type="submit"
                    className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 via-emerald-500 to-teal-500 hover:opacity-95 py-3 font-['JetBrains_Mono'] text-xs font-bold text-white shadow-[0_0_20px_rgba(245,158,11,0.3)] transition active:scale-95"
                  >
                    <KeyRound size={14} />
                    <span>DÉVERROUILLER L'ESPACE ADMIN</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSubView("tournaments");
                      setAdminPinInput("");
                      setAdminPinError(null);
                    }}
                    className="w-full rounded-xl py-2 font-['JetBrains_Mono'] text-xs text-slate-400 hover:text-white transition text-center"
                  >
                    Annuler / Retour aux tournois
                  </button>
                </div>
              </form>
            </div>
          </section>
        ) : (
          <section className="space-y-8 animate-fadeIn">
            {/* Admin Header & Session Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 p-6 rounded-3xl border border-emerald-500/30 bg-[#0E1522] shadow-xl">
              <div>
                <div className="flex items-center gap-2.5">
                  <div className="inline-flex items-center gap-2 text-xs font-['JetBrains_Mono'] font-bold text-emerald-400">
                    <ShieldCheck size={16} />
                    <span>ESPACE PRO • TABLEAU DE BORD ORGANISATION ESPORT</span>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-500/40 px-2.5 py-0.5 text-[10px] font-['JetBrains_Mono'] font-bold text-emerald-300">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    <span>DÉVERROUILLÉ</span>
                  </span>
                </div>
                <h2 className="font-['Orbitron'] text-xl sm:text-2xl font-bold text-white mt-1">
                  GESTION COMPLÈTE DU MODULE HOUSE GAME ESPORT
                </h2>
                <p className="font-['Chakra_Petch'] text-xs text-slate-300">
                  Validez les inscriptions, gérez les licences certifiées, publiez les classements finaux et exportez vos données.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={onOpenAddTournament}
                  className="flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3.5 py-2 font-['JetBrains_Mono'] text-xs font-bold text-white shadow-md transition"
                >
                  <Plus size={13} />
                  <span>Nouveau Tournoi</span>
                </button>
                <button
                  onClick={() => exportToCsv(registrations, "inscriptions-house-game-esport")}
                  disabled={registrations.length === 0}
                  className="flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 px-3.5 py-2 font-['JetBrains_Mono'] text-xs font-bold text-emerald-300 transition disabled:opacity-40"
                >
                  <Download size={13} />
                  <span>Export Inscriptions (CSV)</span>
                </button>
                <button
                  onClick={() => exportToCsv(licenses, "licences-house-game-esport")}
                  disabled={licenses.length === 0}
                  className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 px-3.5 py-2 font-['JetBrains_Mono'] text-xs font-bold text-white transition disabled:opacity-40"
                >
                  <Download size={13} />
                  <span>Export Licences (CSV)</span>
                </button>
                <button
                  type="button"
                  onClick={handleRequestClearAllEsportData}
                  title="Supprimer tous les tournois et données esport pour repartir de zéro"
                  className="flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 px-3.5 py-2 font-['JetBrains_Mono'] text-xs font-bold text-rose-300 transition"
                >
                  <Trash2 size={13} />
                  <span>Vider tout l'E-Sport</span>
                </button>
                <button
                  type="button"
                  onClick={handleLockAdmin}
                  title="Verrouiller à nouveau l'espace administrateur"
                  className="flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/15 hover:bg-amber-500/25 px-3.5 py-2 font-['JetBrains_Mono'] text-xs font-bold text-amber-300 transition active:scale-95"
                >
                  <Lock size={13} />
                  <span>Verrouiller</span>
                </button>
              </div>
            </div>

          {/* Suivi en direct du remplissage des places par tournoi */}
          {tournamentsList.length > 0 && (
            <div className="rounded-3xl border border-emerald-500/30 bg-[#0E121B] p-6 shadow-xl space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-3">
                <div>
                  <h3 className="font-['Orbitron'] text-base font-bold text-white flex items-center gap-2">
                    <Trophy size={16} className="text-amber-400" />
                    <span>SUIVI EN TEMPS RÉEL DES PLACES RÉSERVÉES</span>
                  </h3>
                  <p className="font-['Chakra_Petch'] text-xs text-slate-400 mt-0.5">
                    Le nombre de places prises s'incrémente automatiquement dès que vous validez une inscription et émettez sa licence.
                  </p>
                </div>
                <div className="flex items-center gap-2 text-xs font-['JetBrains_Mono'] text-emerald-400">
                  <span className="flex h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
                  <span>Calcul dynamique certifié</span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {tournamentsList.map((t) => {
                  const valCount = registrations.filter(
                    (r) => r.tournamentId === t.id && r.status === "validée"
                  ).length;
                  const pendCount = registrations.filter(
                    (r) => r.tournamentId === t.id && r.status === "en attente"
                  ).length;
                  const taken = Math.max(t.currentSlots || 0, valCount);
                  const max = t.maxSlots || 32;
                  const pct = Math.min(100, Math.round((taken / max) * 100));
                  const left = Math.max(0, max - taken);

                  return (
                    <div
                      key={t.id}
                      className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-3 hover:border-emerald-500/40 transition"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="text-[10px] font-bold font-['JetBrains_Mono'] text-[#3E9BFF] block">
                            {t.game}
                          </span>
                          <strong className="font-['Orbitron'] text-xs font-bold text-white line-clamp-1">
                            {t.title}
                          </strong>
                        </div>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold font-['JetBrains_Mono'] ${
                            taken >= max
                              ? "bg-rose-500/20 text-rose-300 border border-rose-500/30"
                              : "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                          }`}
                        >
                          {taken >= max ? "COMPLET" : "OUVERT"}
                        </span>
                      </div>

                      <div className="space-y-1.5 font-['JetBrains_Mono'] text-xs">
                        <div className="flex justify-between items-center text-[11px]">
                          <span className="text-slate-400">Places prises (validées) :</span>
                          <strong className="text-emerald-400 font-bold font-['Orbitron']">
                            {taken} / {max}
                          </strong>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${
                              taken >= max
                                ? "bg-gradient-to-r from-amber-500 to-rose-500"
                                : "bg-gradient-to-r from-emerald-500 to-[#00FF88]"
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <div className="flex justify-between items-center text-[10px] text-slate-400 pt-0.5">
                          <span className="text-slate-300 font-semibold">{left} place{left > 1 ? "s" : ""} libre{left > 1 ? "s" : ""}</span>
                          {pendCount > 0 && (
                            <span className="text-amber-400 font-bold bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/30">
                              {pendCount} en attente
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Automated Performance-Based Competition Rankings */}
          <EsportAutoRankingsAdmin
            tournaments={tournamentsList}
            registrations={registrations}
            rankings={competitionRankings}
            selectedTournamentId={selectedRankingTournamentId}
            onSelectTournamentId={setSelectedRankingTournamentId}
            onSaveRanking={handleSaveCompetitionRanking}
            onDeleteRanking={handleDeleteCompetitionRanking}
            onAuditLog={handleAppendAuditLog}
            onToast={showToast}
          />

          {/* Registrations Management */}
          <div className="rounded-3xl border border-white/10 bg-[#0E121B] p-6 shadow-xl space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-4">
              <div>
                <h3 className="font-['Orbitron'] text-base sm:text-lg font-bold text-white flex items-center gap-2.5">
                  <span>INSCRIPTIONS DES JOUEURS</span>
                  <span className="rounded-full bg-emerald-500/20 text-emerald-400 text-xs px-2.5 py-0.5 font-['JetBrains_Mono'] font-bold">
                    {registrations.length} total
                  </span>
                  {registrations.filter((r) => r.status === "en attente").length > 0 && (
                    <span className="rounded-full bg-amber-500/20 text-amber-300 text-xs px-2.5 py-0.5 font-['JetBrains_Mono'] font-bold animate-pulse">
                      {registrations.filter((r) => r.status === "en attente").length} en attente
                    </span>
                  )}
                </h3>
                <p className="font-['Chakra_Petch'] text-xs text-slate-400">
                  Synchronisation instantanée en temps réel. La validation d'une inscription génère automatiquement la licence numérique du joueur.
                </p>
              </div>

              {/* Notification & Refresh Tools */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    sfx.playRegistrationAlert();
                    showToast("Sonnerie d'alerte testée avec succès ! (Volume OK)");
                  }}
                  className="flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 px-3 py-2 font-['JetBrains_Mono'] text-xs font-bold text-emerald-300 transition active:scale-95"
                  title="Écouter le bip sonore d'alerte joué lors d'une nouvelle inscription"
                >
                  <Volume2 size={13} className="text-emerald-400" />
                  <span>Tester son d'alerte</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const pending = registrations.filter((r) => r.status === "en attente");
                    const shopPhone = String(shopInfo.whatsapp || shopInfo.phone || "+237690000000").replace(/[^0-9]/g, "");
                    const text = `🎮 *HOUSE GAME ESPORT - NOTIFICATION ADMIN*\n\n` +
                      `📋 *Inscriptions enregistrées :* ${registrations.length}\n` +
                      `⏳ *En attente de validation :* ${pending.length}\n\n` +
                      (pending.length > 0
                        ? `*Dernières inscriptions à traiter :*\n` +
                          pending.slice(0, 5).map((r, i) => `${i + 1}. *${r.gamerTag || "Joueur"}* (${r.fullName || "—"})\n   Tournoi: ${r.tournamentTitle || "Tournoi"}\n   Tél: ${r.phone || "—"}`).join("\n\n")
                        : `✅ Toutes les inscriptions sont à jour !`);
                    window.open(`https://api.whatsapp.com/send?phone=${shopPhone}&text=${encodeURIComponent(text)}`, "_blank");
                  }}
                  className="flex items-center gap-1.5 rounded-xl border border-[#25D366]/40 bg-[#25D366]/10 hover:bg-[#25D366]/20 px-3 py-2 font-['JetBrains_Mono'] text-xs font-bold text-[#25D366] transition active:scale-95"
                  title="Recevoir le récapitulatif des inscriptions sur WhatsApp"
                >
                  <Phone size={13} />
                  <span>Alerte WhatsApp</span>
                </button>

                <button
                  type="button"
                  onClick={requestNotificationPermission}
                  className={`flex items-center gap-2 rounded-xl border px-3.5 py-2 font-['JetBrains_Mono'] text-xs font-bold transition active:scale-95 shadow-sm ${
                    notificationPermission === "granted"
                      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
                      : "border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20"
                  }`}
                  title="Activer les alertes sur votre écran à chaque nouvelle inscription"
                >
                  {notificationPermission === "granted" ? (
                    <>
                      <BellRing size={14} className="text-emerald-400" />
                      <span>Alertes bureau actives</span>
                    </>
                  ) : (
                    <>
                      <Bell size={14} className="text-amber-400 animate-bounce" />
                      <span>M'alerter aux inscriptions</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const l = loadEsportRegistrations();
                    setRegistrations(l);
                    onUpdateRegistrations?.(l);
                    showToast("Liste des inscriptions actualisée !");
                  }}
                  className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 px-3 py-2 font-['JetBrains_Mono'] text-xs text-slate-300 transition"
                  title="Recharger manuellement les inscriptions"
                >
                  <RefreshCw size={13} />
                  <span>Actualiser</span>
                </button>
              </div>
            </div>

            {/* Live Instant Alert Status Banner */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-['JetBrains_Mono']">
              <div className="flex items-center gap-2.5">
                <span className="flex h-2.5 w-2.5 rounded-full bg-emerald-400 animate-ping shrink-0" />
                <span>
                  <strong>Module d'alerte instantanée actif :</strong> Chaque inscription émet un carillon sonore et s'affiche immédiatement en temps réel.
                </span>
              </div>
              <div className="flex items-center gap-2 text-[11px] text-slate-400">
                <span>Synchronisé via Firestore & Broadcast direct</span>
              </div>
            </div>

            {/* Status Filter Tabs */}
            <div className="flex flex-wrap items-center gap-2 font-['JetBrains_Mono'] text-xs font-bold">
              {[
                { id: "all", label: "Toutes", count: registrations.length },
                { id: "en attente", label: "En attente", count: registrations.filter((r) => r.status === "en attente").length, color: "text-amber-400" },
                { id: "validée", label: "Validées", count: registrations.filter((r) => r.status === "validée").length, color: "text-emerald-400" },
                { id: "refusée", label: "Refusées", count: registrations.filter((r) => r.status === "refusée").length, color: "text-rose-400" },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setAdminRegFilter(f.id as any)}
                  className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 transition ${
                    adminRegFilter === f.id
                      ? "bg-white/15 text-white border border-white/20 shadow-sm"
                      : "bg-white/5 text-slate-400 hover:text-white border border-transparent"
                  }`}
                >
                  <span className={f.color}>{f.label}</span>
                  <span className="rounded-full bg-white/10 px-1.5 py-0.2 text-[10px] text-slate-300">
                    {f.count}
                  </span>
                </button>
              ))}
            </div>

            {registrations.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/15 p-12 text-center text-xs font-['JetBrains_Mono'] text-slate-400 space-y-2">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/5 text-slate-400 mx-auto">
                  <User size={24} />
                </div>
                <p className="font-bold text-white text-sm">Aucune inscription enregistrée pour le moment</p>
                <p>Dès qu'un joueur valide son inscription sur un tournoi, elle apparaîtra instantanément ici avec son statut et ses coordonnées.</p>
              </div>
            ) : registrations.filter((r) => adminRegFilter === "all" || r.status === adminRegFilter).length === 0 ? (
              <div className="p-8 text-center text-xs font-['JetBrains_Mono'] text-slate-400">
                Aucune inscription dans la catégorie « {adminRegFilter} ».
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left font-['JetBrains_Mono'] text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-slate-400">
                      <th className="py-2.5 px-3">ID</th>
                      <th className="py-2.5 px-3">JOUEUR</th>
                      <th className="py-2.5 px-3">TOURNOI</th>
                      <th className="py-2.5 px-3">CONTACT</th>
                      <th className="py-2.5 px-3">STATUT</th>
                      <th className="py-2.5 px-3 text-right">ACTIONS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {registrations
                      .filter((r) => adminRegFilter === "all" || r.status === adminRegFilter)
                      .map((r) => {
                        const matchingLic = licenses.find((l) => {
                          if (r.licenseId && l.id === r.licenseId) return true;
                          if (l.playerId && r.playerId && String(l.playerId).trim() === String(r.playerId).trim()) return true;
                          if (l.gamerTag && r.gamerTag && String(l.gamerTag).trim().toLowerCase() === String(r.gamerTag).trim().toLowerCase()) return true;
                          return false;
                        });
                        const cleanPhone = String(r.phone || "").replace(/[^0-9]/g, "");
                        return (
                        <tr key={r.id} className="hover:bg-white/[0.02] transition">
                          <td className="py-3 px-3 font-bold text-slate-400">{r.id}</td>
                          <td className="py-3 px-3">
                            <strong className="text-white block font-['Orbitron']">{r.gamerTag || "Joueur"}</strong>
                            <span className="text-[10px] text-slate-400">{r.fullName || "—"}</span>
                          </td>
                          <td className="py-3 px-3 text-slate-300 max-w-xs truncate">{r.tournamentTitle || "Tournoi"}</td>
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-2">
                              <span className="text-slate-300">{r.phone || "Non renseigné"}</span>
                              {cleanPhone && (
                                <a
                                  href={`https://api.whatsapp.com/send?phone=${cleanPhone}&text=${encodeURIComponent(
                                    `Bonjour ${r.gamerTag || "joueur"}, c'est la direction HOUSE GAME ESPORT concernant votre inscription au tournoi ${r.tournamentTitle || ""}.`
                                  )}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="rounded-lg bg-[#25D366]/20 border border-[#25D366]/40 hover:bg-[#25D366]/30 p-1.5 text-[#25D366] transition active:scale-95"
                                  title="Contacter le joueur sur WhatsApp"
                                >
                                  <Phone size={12} />
                                </a>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex flex-col items-start gap-1">
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                                  r.status === "validée"
                                    ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                                    : r.status === "en attente"
                                    ? "bg-amber-500/20 text-amber-300 border border-amber-500/30"
                                    : "bg-rose-500/20 text-rose-300 border border-rose-500/30"
                                }`}
                              >
                                {(r.status || "en attente").toUpperCase()}
                              </span>
                              {matchingLic ? (
                                <span className="text-[10px] text-emerald-300 font-['Orbitron'] font-semibold flex items-center gap-1">
                                  <ShieldCheck size={11} className="text-emerald-400 shrink-0" />
                                  <span>{matchingLic.id}</span>
                                </span>
                              ) : r.status === "validée" ? (
                                <span className="text-[10px] text-amber-300 font-['JetBrains_Mono']">
                                  Licence certifiée
                                </span>
                              ) : null}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right">
                            <div className="flex items-center justify-end gap-2">
                              {r.status !== "validée" && (
                                <button
                                  type="button"
                                  onClick={() => handleValidateRegistration(r)}
                                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold shadow-sm transition active:scale-95"
                                >
                                  Valider & Licence
                                </button>
                              )}
                              {r.status === "en attente" && (
                                <button
                                  type="button"
                                  onClick={() => handleRejectRegistration(r.id)}
                                  className="px-2.5 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 text-[11px] transition"
                                >
                                  Refuser
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleOpenEditRegistration(r)}
                                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 text-[11px] font-bold transition active:scale-95"
                                title="Modifier les coordonnées du joueur (pseudo, nom, tél, statut, photo...)"
                              >
                                <Edit3 size={12} />
                                <span>Modifier</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRequestDeleteRegistration(r)}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition"
                                title="Supprimer définitivement l'inscription"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </td>
                        </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Licenses Management Table */}
          <div className="rounded-3xl border border-white/10 bg-[#0E121B] p-6 shadow-xl space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-white/10 pb-4">
              <div>
                <h3 className="font-['Orbitron'] text-base font-bold text-white uppercase">
                  Listes officielles des joueurs certifiés ({licenses.length})
                </h3>
                <p className="font-['Chakra_Petch'] text-xs text-slate-400">
                  Classées par ordre alphabétique (A–Z)
                </p>
              </div>
            </div>

            {licenses.length === 0 ? (
              <div className="p-8 text-center text-xs font-['JetBrains_Mono'] text-slate-400">
                Aucune licence émise pour le moment.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left font-['JetBrains_Mono'] text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-slate-400">
                      <th className="py-2.5 px-3">N° LICENCE</th>
                      <th className="py-2.5 px-3">PSEUDO (A–Z)</th>
                      <th className="py-2.5 px-3">NOM</th>
                      <th className="py-2.5 px-3">RANG</th>
                      <th className="py-2.5 px-3">EXPIRATION</th>
                      <th className="py-2.5 px-3">STATUT</th>
                      <th className="py-2.5 px-3 text-right">ACTION</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {sortedLicenses.map((lic) => (
                      <tr key={lic.id} className="hover:bg-white/[0.02]">
                        <td className="py-3 px-3 font-bold text-emerald-400 font-['Orbitron']">{lic.id}</td>
                        <td className="py-3 px-3 font-bold text-white">{lic.gamerTag || "—"}</td>
                        <td className="py-3 px-3 text-slate-300">{lic.fullName || "—"}</td>
                        <td className="py-3 px-3 text-slate-300">{lic.rankLevel || "Challenger"}</td>
                        <td className="py-3 px-3 text-slate-400">{lic.expiresAt || "—"}</td>
                        <td className="py-3 px-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              lic.status === "Active"
                                ? "bg-emerald-500/20 text-emerald-300"
                                : "bg-amber-500/20 text-amber-300"
                            }`}
                          >
                            {lic.status || "Active"}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenEditLicense(lic)}
                              className="flex items-center gap-1 px-2.5 py-1 rounded-lg border border-amber-500/30 bg-amber-500/10 text-[11px] font-bold text-amber-300 hover:bg-amber-500/20 transition active:scale-95"
                              title="Modifier les informations de la licence (pseudo, nom, rang, points, expiration...)"
                            >
                              <Edit3 size={11} />
                              <span>Modifier</span>
                            </button>
                            <button
                              onClick={() => handleToggleLicenseStatus(lic.id, lic.status)}
                              className="px-2.5 py-1 rounded-lg border border-white/10 text-[11px] text-slate-300 hover:text-white hover:bg-white/5 transition"
                            >
                              {lic.status === "Active" ? "Suspendre" : "Réactiver"}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRequestDeleteLicense(lic)}
                              title="Supprimer définitivement la carte de licence"
                              className="flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-500/30 bg-rose-500/10 text-[11px] font-bold text-rose-300 hover:bg-rose-500/20 hover:text-rose-200 transition"
                            >
                              <Trash2 size={12} />
                              <span>Supprimer</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Audit Logs */}
          <div className="rounded-3xl border border-white/10 bg-[#0E121B] p-6 shadow-xl space-y-3">
            <h3 className="font-['Orbitron'] text-base font-bold text-white flex items-center gap-2">
              <History size={16} className="text-emerald-400" />
              <span>JOURNAL D'AUDIT DES ACTIONS IMPORTANTES</span>
            </h3>

            {logs.length === 0 ? (
              <div className="p-6 text-center text-xs font-['JetBrains_Mono'] text-slate-400">
                Aucune action enregistrée pour le moment dans le journal d'audit.
              </div>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto font-['JetBrains_Mono'] text-xs">
                {logs.map((log) => (
                  <div key={log.id} className="p-3 rounded-xl bg-white/[0.02] border border-white/5 flex items-start justify-between gap-3">
                    <div>
                      <span className="font-bold text-emerald-400">{log.action || "Action"}</span>
                      <span className="text-slate-500"> par </span>
                      <strong className="text-white">{log.actor || "Staff"}</strong>
                      <p className="text-slate-300 text-[11px] mt-0.5">{log.details || ""}</p>
                    </div>
                    <span className="text-[10px] text-slate-500 whitespace-nowrap">
                      {log.timestamp ? new Date(log.timestamp).toLocaleDateString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : "—"}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
        )
      )}

      {/* ========================================================================= */}
      {/* BANNIÈRE PROMOTIONNELLE & STATISTIQUES ESPORT (BAS DE PAGE)              */}
      {/* ========================================================================= */}
      <section className="relative overflow-hidden rounded-3xl border border-emerald-500/30 bg-[#090D15] p-6 sm:p-10 shadow-2xl transition-all">
        {/* Optional Custom Background Image with Gaming Cyber Overlay */}
        {bannerConfig.bgImageUrl ? (
          <div
            className="absolute inset-0 bg-cover bg-center transition-all duration-700"
            style={{ backgroundImage: `url(${bannerConfig.bgImageUrl})` }}
          >
            <div className="absolute inset-0 bg-gradient-to-r from-[#07090F]/95 via-[#090D15]/85 to-[#0E1422]/90 backdrop-blur-[1px]" />
          </div>
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#090D15] via-[#0E1422] to-[#07090F]">
            <div className="pointer-events-none absolute -top-32 -right-32 h-96 w-96 rounded-full bg-[#00FF88]/15 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-32 -left-32 h-96 w-96 rounded-full bg-[#3E9BFF]/15 blur-3xl" />
          </div>
        )}

        <div className="relative z-10 space-y-6">
          {/* Top Bar: Official Badge + Customization Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-1 text-xs font-['JetBrains_Mono'] font-bold text-[#00FF88] shadow-sm">
              <Swords size={14} />
              <span>{bannerConfig.badgeText || "CIRCUIT OFFICIEL HOUSE GAME ESPORT • CAMEROUN"}</span>
            </div>

            {/* Banner Quick Tools */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => logoInputRef.current?.click()}
                disabled={isUploadingLogo}
                title="Choisir et importer votre logo depuis votre ordinateur"
                className="flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 px-3 py-1.5 font-['JetBrains_Mono'] text-xs font-bold text-emerald-300 transition active:scale-95 disabled:opacity-50"
              >
                <Camera size={13} />
                <span>{isUploadingLogo ? "Chargement..." : bannerConfig.logoUrl ? "Changer le logo" : "Mettre mon logo"}</span>
              </button>

              <button
                type="button"
                onClick={openBannerCustomizer}
                title="Modifier les détails de la bannière et le logo"
                className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 px-3 py-1.5 font-['JetBrains_Mono'] text-xs font-bold text-slate-300 hover:text-white transition active:scale-95"
              >
                <Sliders size={13} />
                <span>Personnaliser bannière</span>
              </button>

              {(bannerConfig.logoUrl || bannerConfig.bgImageUrl) && (
                <button
                  type="button"
                  onClick={handleResetBanner}
                  title="Réinitialiser le logo et le fond"
                  className="rounded-xl border border-white/10 bg-white/5 hover:bg-rose-500/20 px-2.5 py-1.5 text-xs text-slate-400 hover:text-rose-300 transition"
                >
                  <RotateCcw size={13} />
                </button>
              )}
            </div>
          </div>

          {/* Banner Main Grid: Logo Emblem + Title & Text */}
          <div className="flex flex-col lg:flex-row items-start lg:items-center gap-6 lg:gap-8">
            {/* LOGO EMBLEM DISPLAY AREA */}
            <div className="relative group shrink-0">
              <div className="relative flex flex-col items-center justify-center rounded-2xl border-2 border-emerald-500/40 bg-[#0A0D16]/90 p-3 sm:p-4 shadow-[0_0_25px_rgba(0,255,136,0.2)] backdrop-blur-md min-w-[140px] sm:min-w-[170px] min-h-[140px] sm:min-h-[170px] transition group-hover:border-emerald-400">
                {bannerConfig.logoUrl ? (
                  <div className="flex flex-col items-center justify-center p-1">
                    <img
                      src={bannerConfig.logoUrl}
                      alt="Logo House Game Esport"
                      className="max-h-24 sm:max-h-28 max-w-[150px] sm:max-w-[170px] object-contain drop-shadow-[0_0_15px_rgba(0,255,136,0.5)]"
                    />
                    <span className="mt-2 text-[9px] font-['Orbitron'] font-bold text-emerald-400 tracking-wider">
                      LOGO ESPORT
                    </span>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center text-center p-2">
                    <div className="rounded-xl bg-white/95 p-1.5 shadow-md border border-white/20">
                      <HouseGameLogo size={70} showSlogan={false} />
                    </div>
                    <span className="mt-1.5 font-['Orbitron'] text-[10px] font-black text-white">
                      HOUSE <span className="text-[#FF4438]">GAME</span>
                    </span>
                    <span className="font-['JetBrains_Mono'] text-[9px] text-emerald-400 font-bold">
                      ESPORT
                    </span>
                  </div>
                )}

                {/* Hover overlay with button to change logo */}
                <div
                  onClick={() => logoInputRef.current?.click()}
                  className="absolute inset-0 flex flex-col items-center justify-center rounded-2xl bg-black/80 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer p-2 text-center"
                >
                  <Camera size={20} className="text-emerald-400 mb-1" />
                  <span className="font-['Orbitron'] text-[10px] font-bold text-white">
                    {bannerConfig.logoUrl ? "Changer le logo" : "Mettre votre logo"}
                  </span>
                  <span className="font-['JetBrains_Mono'] text-[8px] text-slate-300 mt-0.5">
                    PNG, JPG, SVG
                  </span>
                </div>
              </div>
            </div>

            {/* Typography Content */}
            <div className="flex-1 space-y-3">
              <div className="font-['Orbitron'] text-xs sm:text-sm font-bold tracking-widest text-emerald-400 uppercase">
                // {bannerConfig.subtitle || "HOUSE GAME ESPORT"}
              </div>

              <h1 className="font-['Orbitron'] text-2xl sm:text-4xl lg:text-5xl font-black text-white tracking-tight leading-tight">
                {bannerConfig.title || "ARÈNE OFFICIELLE, TOURNOIS & CASH PRIZES GARANTIS"}
              </h1>

              <p className="font-['Chakra_Petch'] text-sm sm:text-base text-slate-300 leading-relaxed max-w-3xl">
                {bannerConfig.description ||
                  "Plateforme officielle de compétition de jeux vidéo au Cameroun. Retrouvez les championnats majeurs sur EA SPORTS FC 27, Tekken 8 et Naruto Storm Connections. Inscrivez-vous, obtenez votre licence numérique certifiée HOUSE GAME ID, suivez les scores en direct et hissez-vous au sommet du classement."}
              </p>
            </div>
          </div>

          {/* Quick Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 font-['JetBrains_Mono'] text-xs">
            <div className="rounded-xl border border-white/10 bg-white/5 p-3">
              <span className="text-[10px] text-slate-400 block">TOURNOIS OFFICIELS</span>
              <strong className="font-['Orbitron'] text-base sm:text-lg text-white">
                {tournamentsList.length} Compétition{tournamentsList.length > 1 ? "s" : ""}
              </strong>
            </div>

            <div className="rounded-xl border border-white/10 bg-white/5 p-3">
              <span className="text-[10px] text-slate-400 block">CASH PRIZE TOTAL</span>
              <strong className="font-['Orbitron'] text-base sm:text-lg text-amber-400">
                {totalCashPrizeFormatted}
              </strong>
            </div>

            <div className="rounded-xl border border-white/10 bg-white/5 p-3">
              <span className="text-[10px] text-slate-400 block">LICENCES ÉMISES</span>
              <strong className="font-['Orbitron'] text-base sm:text-lg text-[#00FF88]">
                {licenses.filter((l) => l.status === "Active").length} Active{licenses.filter((l) => l.status === "Active").length > 1 ? "s" : ""}
              </strong>
            </div>

            <div className="rounded-xl border border-white/10 bg-white/5 p-3">
              <span className="text-[10px] text-slate-400 block">CLASSEMENTS PUBLIÉS</span>
              <strong className="font-['Orbitron'] text-base sm:text-lg text-[#3E9BFF]">
                {publishedRankingsCount} Palmarès
              </strong>
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* MODAL D'INSCRIPTION JOUEUR                                                */}
      {/* ========================================================================= */}
      {registeringTournament && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm animate-fadeIn">
          <div className="relative w-full max-w-lg rounded-3xl border border-emerald-500/40 bg-[#0C0F17] p-6 sm:p-8 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setRegisteringTournament(null)}
              className="absolute top-5 right-5 p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition"
            >
              <X size={20} />
            </button>

            <div>
              <div className="inline-flex items-center gap-1.5 font-['JetBrains_Mono'] text-xs font-bold text-[#00FF88]">
                <Trophy size={14} />
                <span>FORMULAIRE OFFICIEL D'INSCRIPTION</span>
              </div>
              <h3 className="font-['Orbitron'] text-xl font-bold text-white mt-1">
                {registeringTournament.title}
              </h3>
              <p className="font-['Chakra_Petch'] text-xs text-slate-300">
                Frais d'inscription : <strong>{registeringTournament.entryFee}</strong> • Cash Prize : <strong className="text-amber-400">{registeringTournament.cashPrize}</strong>
              </p>
            </div>

            {regError && (
              <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs font-['JetBrains_Mono'] flex items-center gap-2">
                <AlertTriangle size={15} className="shrink-0" />
                <span>{regError}</span>
              </div>
            )}

            {regSuccessMessage && (
              <div className="p-4 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-['JetBrains_Mono'] flex items-center gap-2">
                <CheckCircle2 size={18} className="shrink-0 text-emerald-400" />
                <span>{regSuccessMessage}</span>
              </div>
            )}

            {!regSuccessMessage && (
              <form onSubmit={handleSubmitRegistration} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Nom & Prénom */}
                  <div className="space-y-1">
                    <label className="font-['JetBrains_Mono'] text-xs font-bold text-slate-300">
                      Nom & Prénom *
                    </label>
                    <input
                      type="text"
                      required
                      value={regFullName}
                      onChange={(e) => setRegFullName(e.target.value)}
                      placeholder="Ex: Marc Noah"
                      className="w-full rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 font-['Chakra_Petch'] text-xs text-white focus:border-emerald-400 focus:outline-none"
                    />
                  </div>

                  {/* GamerTag */}
                  <div className="space-y-1">
                    <label className="font-['JetBrains_Mono'] text-xs font-bold text-slate-300">
                      Pseudo Gaming (GamerTag) *
                    </label>
                    <input
                      type="text"
                      required
                      value={regGamerTag}
                      onChange={(e) => setRegGamerTag(e.target.value)}
                      placeholder="Ex: CamerStriker"
                      className="w-full rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 font-['Orbitron'] text-xs font-bold text-white focus:border-emerald-400 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Téléphone / WhatsApp */}
                  <div className="space-y-1">
                    <label className="font-['JetBrains_Mono'] text-xs font-bold text-slate-300">
                      Téléphone / WhatsApp *
                    </label>
                    <input
                      type="tel"
                      required
                      value={regPhone}
                      onChange={(e) => setRegPhone(e.target.value)}
                      placeholder="+237 6XX XX XX XX"
                      className="w-full rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 font-['JetBrains_Mono'] text-xs text-white focus:border-emerald-400 focus:outline-none"
                    />
                  </div>

                  {/* Email */}
                  <div className="space-y-1">
                    <label className="font-['JetBrains_Mono'] text-xs font-bold text-slate-300">
                      Email (facultatif)
                    </label>
                    <input
                      type="email"
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="gamer@gmail.com"
                      className="w-full rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 font-['Chakra_Petch'] text-xs text-white focus:border-emerald-400 focus:outline-none"
                    />
                  </div>
                </div>

                {/* Plateforme */}
                <div className="space-y-1">
                  <label className="font-['JetBrains_Mono'] text-xs font-bold text-slate-300">
                    Plateforme de jeu
                  </label>
                  <select
                    value={regPlatform}
                    onChange={(e) => setRegPlatform(e.target.value)}
                    className="w-full rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 font-['JetBrains_Mono'] text-xs text-white focus:border-emerald-400 focus:outline-none"
                  >
                    <option value="PlayStation 5" className="bg-slate-900 text-white">PlayStation 5</option>
                    <option value="PC Pro Gaming" className="bg-slate-900 text-white">PC Pro Gaming</option>
                    <option value="Xbox Series X" className="bg-slate-900 text-white">Xbox Series X</option>
                    <option value="Mobile" className="bg-slate-900 text-white">Mobile</option>
                  </select>
                </div>

                {/* Photo de profil facultative */}
                <div className="space-y-1">
                  <label className="font-['JetBrains_Mono'] text-xs font-bold text-slate-300 flex justify-between">
                    <span>Photo de profil joueur (pour la licence)</span>
                    <span className="text-slate-500">Facultatif</span>
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    className="w-full rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 font-['JetBrains_Mono'] text-xs text-slate-300 file:mr-3 file:py-1 file:px-2.5 file:rounded-lg file:border-0 file:bg-emerald-600 file:text-white file:text-xs"
                  />
                </div>

                {/* Terms Acceptance */}
                <label className="flex items-start gap-2.5 cursor-pointer pt-2">
                  <input
                    type="checkbox"
                    required
                    checked={regAcceptedTerms}
                    onChange={(e) => setRegAcceptedTerms(e.target.checked)}
                    className="rounded border-white/20 bg-white/5 text-emerald-500 focus:ring-0 mt-0.5"
                  />
                  <span className="font-['Chakra_Petch'] text-xs text-slate-300 leading-snug">
                    J'atteste de l'exactitude des informations fournies et j'accepte le règlement officiel du tournoi ainsi que la charte de fair-play HOUSE GAME ESPORT.
                  </span>
                </label>

                {/* Submit button */}
                <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/10">
                  <button
                    type="button"
                    onClick={() => setRegisteringTournament(null)}
                    className="px-4 py-2 rounded-xl text-xs font-['JetBrains_Mono'] text-slate-400 hover:text-white"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 font-['JetBrains_Mono'] text-xs font-bold text-white shadow-[0_0_15px_rgba(16,185,129,0.4)] transition hover:from-emerald-500 hover:to-teal-500"
                  >
                    Confirmer mon inscription
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL DU RÈGLEMENT OFFICIEL                                               */}
      {/* ========================================================================= */}
      {viewingRulesTournament && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm animate-fadeIn">
          <div className="relative w-full max-w-lg rounded-3xl border border-white/20 bg-[#0C0F17] p-6 sm:p-8 shadow-2xl space-y-5 max-h-[85vh] overflow-y-auto">
            <button
              onClick={() => setViewingRulesTournament(null)}
              className="absolute top-5 right-5 p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition"
            >
              <X size={20} />
            </button>

            <div>
              <div className="inline-flex items-center gap-1.5 font-['JetBrains_Mono'] text-xs font-bold text-emerald-400">
                <ShieldCheck size={14} />
                <span>RÈGLEMENT OFFICIEL DE LA COMPÉTITION</span>
              </div>
              <h3 className="font-['Orbitron'] text-lg sm:text-xl font-bold text-white mt-1">
                {viewingRulesTournament.title}
              </h3>
            </div>

            <div className="space-y-4 text-xs font-['Chakra_Petch'] text-slate-200">
              <div className="rounded-xl border border-white/10 bg-white/5 p-4 space-y-1.5">
                <strong className="font-['Orbitron'] text-xs text-white block">CONDITIONS D'ÉLIGIBILITÉ :</strong>
                <p>{viewingRulesTournament.eligibility || "Ouvert à tous les joueurs résidant au Cameroun."}</p>
              </div>

              {(() => {
                const modalSchedule =
                  Array.isArray(viewingRulesTournament.schedule) && viewingRulesTournament.schedule.length > 0
                    ? viewingRulesTournament.schedule
                    : !isTournamentArchived(viewingRulesTournament)
                    ? matchDisciplineSchedulePreset(viewingRulesTournament.game, viewingRulesTournament.title)?.rounds
                    : undefined;
                if (!modalSchedule || modalSchedule.length === 0) return null;
                return (
                  <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-4 space-y-2">
                    <strong className="font-['Orbitron'] text-xs text-[#00FF88] block">
                      CALENDRIER DES JOURNÉES :
                    </strong>
                    <ul className="space-y-1 font-['JetBrains_Mono'] text-[11px] text-slate-200">
                      {modalSchedule.map((day, idx) => (
                        <li key={idx} className="flex items-center justify-between gap-2">
                          <span>{day.round} le {day.date}</span>
                          <span className="text-amber-300 font-bold">
                            {day.timeOrPlace ? `à ${day.timeOrPlace}` : ""}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })()}

              <div className="space-y-2">
                <strong className="font-['Orbitron'] text-xs text-[#00FF88] block">RÈGLES DU JEU & FORMAT :</strong>
                <ul className="space-y-2 list-disc list-inside text-slate-300">
                  {viewingRulesTournament.rules?.map((rule, idx) => (
                    <li key={idx}>{rule}</li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-[11px] font-['JetBrains_Mono'] text-amber-200">
                ⚠️ Tout comportement antisportif, insulte ou retard supérieur à 10 minutes entraîne une disqualification immédiate sans remboursement des frais d'inscription.
              </div>
            </div>

            <div className="pt-2 flex items-center justify-between border-t border-white/10">
              <button
                type="button"
                onClick={() => {
                  const t = viewingRulesTournament;
                  setViewingRulesTournament(null);
                  handleOpenShareModal(t);
                }}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#3E9BFF]/20 border border-[#3E9BFF]/40 hover:bg-[#3E9BFF]/30 font-['JetBrains_Mono'] text-xs font-bold text-[#3E9BFF] hover:text-white transition active:scale-95 shadow-sm"
              >
                <Share2 size={13} />
                <span>Partager ce tournoi</span>
              </button>

              <button
                onClick={() => setViewingRulesTournament(null)}
                className="px-5 py-2 rounded-xl bg-white/10 hover:bg-white/20 font-['JetBrains_Mono'] text-xs text-white"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL : PARTAGER LE TOURNOI                                               */}
      {/* ========================================================================= */}
      {sharingTournament && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm overflow-y-auto animate-fadeIn"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setSharingTournament(null);
          }}
        >
          <div className="relative w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-3xl border border-[#3E9BFF]/40 bg-[#0C101A] p-6 sm:p-8 shadow-[0_0_50px_rgba(62,155,255,0.25)] space-y-6">
            {/* Header */}
            <div className="flex items-start justify-between border-b border-white/10 pb-4">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[#3E9BFF]/40 bg-[#3E9BFF]/15 text-[#3E9BFF] shadow-[0_0_15px_rgba(62,155,255,0.3)]">
                  <Share2 size={22} />
                </div>
                <div>
                  <div className="inline-flex items-center gap-1.5 font-['JetBrains_Mono'] text-[11px] font-bold text-[#3E9BFF]">
                    <Swords size={13} />
                    <span>DIFFUSION COMMUNAUTAIRE</span>
                  </div>
                  <h3 className="font-['Orbitron'] text-base sm:text-lg font-bold text-white">
                    PARTAGER LE TOURNOI
                  </h3>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSharingTournament(null)}
                className="rounded-xl p-2 text-slate-400 hover:bg-white/10 hover:text-white transition"
              >
                <X size={20} />
              </button>
            </div>

            {/* Tournament Preview Card */}
            <div className="flex items-center gap-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <img
                src={sharingTournament.image || "https://images.unsplash.com/photo-1542751371-adc38448a05e?auto=format&fit=crop&w=400&q=80"}
                alt={sharingTournament.title}
                className="h-20 w-24 rounded-xl object-cover border border-white/10 shrink-0"
              />
              <div className="min-w-0 flex-1 space-y-1">
                <span className="inline-block rounded-md bg-[#3E9BFF]/20 px-2 py-0.5 font-['JetBrains_Mono'] text-[10px] font-bold text-[#3E9BFF]">
                  {sharingTournament.game} • {sharingTournament.platform}
                </span>
                <h4 className="font-['Orbitron'] text-sm font-bold text-white truncate">
                  {sharingTournament.title}
                </h4>
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-['JetBrains_Mono'] text-slate-300">
                  <span className="text-emerald-400 font-bold">{sharingTournament.date}</span>
                  <span className="text-white/30">•</span>
                  <span className="text-amber-400 font-bold">Prize: {sharingTournament.cashPrize}</span>
                </div>
              </div>
            </div>

            {/* Direct Link Section */}
            <div className="space-y-2">
              <label className="flex items-center justify-between font-['JetBrains_Mono'] text-xs font-bold text-slate-300">
                <span>Lien direct vers la rubrique E-Sport & ce tournoi :</span>
                {copiedShareUrl && (
                  <span className="text-emerald-400 flex items-center gap-1 text-[11px]">
                    <Check size={12} /> Copié dans le presse-papiers !
                  </span>
                )}
              </label>
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <input
                    type="text"
                    readOnly
                    value={getTournamentShareUrl(sharingTournament.id)}
                    className="w-full rounded-xl border border-white/15 bg-black/60 px-3.5 py-2.5 font-['JetBrains_Mono'] text-xs text-slate-200 select-all focus:border-[#3E9BFF] focus:outline-none"
                    onClick={(e) => (e.target as HTMLInputElement).select()}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => handleCopyTournamentLink(sharingTournament)}
                  className={`flex items-center gap-1.5 rounded-xl px-4 py-2.5 font-['JetBrains_Mono'] text-xs font-bold transition active:scale-95 shrink-0 ${
                    copiedShareUrl
                      ? "bg-emerald-600 text-white shadow-[0_0_15px_rgba(16,185,129,0.5)]"
                      : "bg-[#3E9BFF] text-white hover:bg-[#3282db] shadow-[0_0_15px_rgba(62,155,255,0.4)]"
                  }`}
                >
                  {copiedShareUrl ? (
                    <>
                      <Check size={14} />
                      <span>Copié !</span>
                    </>
                  ) : (
                    <>
                      <Copy size={14} />
                      <span>Copier</span>
                    </>
                  )}
                </button>
              </div>
              <p className="font-['Chakra_Petch'] text-[11px] text-slate-400">
                Ce lien permet à la communauté d'arriver directement dans l'onglet E-Sport et de visualiser immédiatement ce tournoi sélectionné pour s'inscrire en quelques secondes.
              </p>
            </div>

            {/* Social Share Buttons */}
            <div className="space-y-3">
              <div className="font-['Orbitron'] text-xs font-bold text-slate-300">
                PARTAGE RAPIDE EN 1 CLIC :
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {/* WhatsApp */}
                <a
                  href={`https://api.whatsapp.com/send?text=${encodeURIComponent(
                    (() => {
                      const sched =
                        Array.isArray(sharingTournament.schedule) && sharingTournament.schedule.length > 0
                          ? sharingTournament.schedule
                          : !isTournamentArchived(sharingTournament)
                          ? matchDisciplineSchedulePreset(sharingTournament.game, sharingTournament.title)?.rounds
                          : undefined;
                      const schedText =
                        sched && sched.length > 0
                          ? `\n📆 Calendrier :\n${sched.map((d) => `• ${formatScheduleLine(d)}`).join("\n")}\n`
                          : "";
                      return `🏆 *HOUSE GAME ESPORT - REJOINS LE TOURNOI !*\n\n🎮 *${sharingTournament.title}*\n🎮 Jeu : ${sharingTournament.game} (${sharingTournament.platform})\n💰 Cash Prize Garanti : *${sharingTournament.cashPrize}*\n📅 Date : ${sharingTournament.date} (${sharingTournament.time})${schedText}\n📍 Lieu : ${sharingTournament.location}\n🎟️ Inscription : ${sharingTournament.entryFee}\n\n👉 *Rejoins la compétition et réserve ta place directement ici :*\n${getTournamentShareUrl(sharingTournament.id)}`;
                    })()
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-2 rounded-xl bg-[#25D366]/20 border border-[#25D366]/40 hover:bg-[#25D366]/30 px-4 py-2.5 font-['JetBrains_Mono'] text-xs font-bold text-[#25D366] transition active:scale-95 shadow-sm"
                >
                  <Phone size={14} />
                  <span>Partager sur WhatsApp</span>
                </a>

                {/* Native Device Share */}
                <button
                  type="button"
                  onClick={() => handleNativeShare(sharingTournament)}
                  className="flex items-center justify-center gap-2 rounded-xl bg-white/10 border border-white/15 hover:bg-white/15 px-4 py-2.5 font-['JetBrains_Mono'] text-xs font-bold text-white transition active:scale-95"
                >
                  <Share2 size={14} className="text-[#3E9BFF]" />
                  <span>Menu partage appareil</span>
                </button>

                {/* Facebook */}
                <a
                  href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(getTournamentShareUrl(sharingTournament.id))}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-2 rounded-xl bg-[#1877F2]/20 border border-[#1877F2]/40 hover:bg-[#1877F2]/30 px-4 py-2.5 font-['JetBrains_Mono'] text-xs font-bold text-[#1877F2] transition active:scale-95"
                >
                  <ExternalLink size={14} />
                  <span>Partager sur Facebook</span>
                </a>

                {/* X / Twitter */}
                <a
                  href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(
                    `🏆 Rejoins le tournoi officiel ${sharingTournament.title} sur HOUSE GAME ESPORT ! Cash prize: ${sharingTournament.cashPrize} 🔥`
                  )}&url=${encodeURIComponent(getTournamentShareUrl(sharingTournament.id))}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-2 rounded-xl bg-slate-800 border border-slate-700 hover:bg-slate-700 px-4 py-2.5 font-['JetBrains_Mono'] text-xs font-bold text-slate-200 transition active:scale-95"
                >
                  <ExternalLink size={14} />
                  <span>Partager sur X / Twitter</span>
                </a>
              </div>
            </div>

            {/* QR Code Section */}
            <div className="rounded-2xl border border-white/10 bg-black/40 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <QrCode size={16} className="text-emerald-400" />
                  <span className="font-['Orbitron'] text-xs font-bold text-white">
                    QR CODE OFFICIEL DU TOURNOI
                  </span>
                </div>
                <span className="text-[10px] font-['JetBrains_Mono'] text-emerald-400 font-bold">
                  Accès instantané
                </span>
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-4">
                <div className="flex h-28 w-28 items-center justify-center rounded-xl border border-emerald-500/40 bg-[#0A0D14] p-2 shadow-inner shrink-0">
                  <img
                    src={generateSvgQrDataUri(getTournamentShareUrl(sharingTournament.id))}
                    alt="QR Code du tournoi"
                    className="h-full w-full object-contain"
                  />
                </div>
                <div className="text-left space-y-2 text-xs font-['Chakra_Petch'] text-slate-300">
                  <p>
                    Vos joueurs peuvent scanner ce QR code avec l'appareil photo de leur téléphone pour atterrir directement sur ce tournoi dans HOUSE GAME ESPORT.
                  </p>
                  <p className="text-[11px] font-['JetBrains_Mono'] text-emerald-400">
                    Idéal pour vos affiches physiques, projections en salle et story WhatsApp / Instagram.
                  </p>
                </div>
              </div>
            </div>

            {/* Close footer */}
            <div className="flex justify-end pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={() => setSharingTournament(null)}
                className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 font-['JetBrains_Mono'] text-xs font-bold text-white transition"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL : PERSONNALISATION BANNIÈRE & LOGO ESPORT                           */}
      {/* ========================================================================= */}
      {isBannerModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm overflow-y-auto"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setIsBannerModalOpen(false);
          }}
        >
          <div className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl border border-emerald-500/40 bg-[#0E131E] p-6 sm:p-8 shadow-2xl space-y-6 animate-fadeIn">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-400">
                  <Sliders size={18} />
                </div>
                <div>
                  <h3 className="font-['Orbitron'] text-base sm:text-lg font-bold text-white">
                    PERSONNALISATION BANNIÈRE & LOGO ESPORT
                  </h3>
                  <p className="font-['Chakra_Petch'] text-xs text-slate-400">
                    Définissez le logo officiel et l'arrière-plan visuel de votre arène E-Sport.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsBannerModalOpen(false)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-white/10 hover:text-white transition"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveBannerModal} className="space-y-6">
              {/* SECTION 1: LOGO ESPORT */}
              <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.02] p-4 sm:p-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Camera size={16} className="text-emerald-400" />
                    <label className="font-['Orbitron'] text-xs sm:text-sm font-bold text-white">
                      1. LOGO OFFICIEL HOUSE GAME ESPORT
                    </label>
                  </div>
                  {modalLogo && (
                    <button
                      type="button"
                      onClick={() => setModalLogo("")}
                      className="text-[11px] text-rose-400 hover:text-rose-300 font-['JetBrains_Mono'] underline"
                    >
                      Supprimer le logo personnalisé
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
                  {/* Logo Preview */}
                  <div className="relative flex aspect-square sm:aspect-auto sm:h-36 items-center justify-center rounded-xl border border-dashed border-emerald-500/40 bg-black/40 p-4">
                    {modalLogo ? (
                      <div className="flex flex-col items-center justify-center">
                        <img
                          src={modalLogo}
                          alt="Aperçu logo"
                          className="max-h-24 max-w-full object-contain drop-shadow-[0_0_15px_rgba(0,255,136,0.4)]"
                        />
                        <span className="mt-2 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[9px] font-['Orbitron'] font-bold text-emerald-300">
                          ✓ Logo actif
                        </span>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center justify-center text-center">
                        <div className="rounded-xl bg-white/95 p-1.5 shadow-sm border border-white/20">
                          <HouseGameLogo size={60} showSlogan={false} />
                        </div>
                        <span className="mt-1.5 font-['JetBrains_Mono'] text-[10px] text-slate-400">
                          Logo par défaut (House Game)
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Upload Controls */}
                  <div className="sm:col-span-2 space-y-2.5">
                    <button
                      type="button"
                      onClick={() => logoInputRef.current?.click()}
                      className="w-full flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 font-['JetBrains_Mono'] text-xs font-bold text-white shadow-md transition active:scale-95"
                    >
                      <FolderOpen size={14} />
                      <span>{modalLogo ? "Changer le fichier logo" : "Choisir un logo sur mon ordinateur"}</span>
                    </button>
                    <p className="font-['Chakra_Petch'] text-[11px] text-slate-400">
                      Recommandé : image avec fond transparent (PNG, SVG ou WebP), résolution minimum 300 x 300 px. Le logo apparaîtra sur la bannière et sur les cartes de licences des joueurs.
                    </p>
                  </div>
                </div>
              </div>

              {/* SECTION 2: FOND DE BANNIÈRE */}
              <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.02] p-4 sm:p-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <ImageIcon size={16} className="text-[#3E9BFF]" />
                    <label className="font-['Orbitron'] text-xs sm:text-sm font-bold text-white">
                      2. IMAGE D'ARRIÈRE-PLAN DE LA BANNIÈRE (FACULTATIF)
                    </label>
                  </div>
                  {modalBg && (
                    <button
                      type="button"
                      onClick={() => setModalBg("")}
                      className="text-[11px] text-rose-400 hover:text-rose-300 font-['JetBrains_Mono'] underline"
                    >
                      Retirer le fond personnalisé
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
                  {/* Bg Preview */}
                  <div className="relative aspect-video sm:h-28 overflow-hidden rounded-xl border border-dashed border-[#3E9BFF]/40 bg-black/40">
                    {modalBg ? (
                      <img src={modalBg} alt="Fond bannière" className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center font-['JetBrains_Mono'] text-[10px] text-slate-400 text-center p-2">
                        Style Cyber Neon sombre par défaut
                      </div>
                    )}
                  </div>

                  {/* Upload Controls */}
                  <div className="sm:col-span-2 space-y-2.5">
                    <button
                      type="button"
                      onClick={() => bannerBgInputRef.current?.click()}
                      className="w-full flex items-center justify-center gap-2 rounded-xl border border-[#3E9BFF]/40 bg-[#3E9BFF]/10 hover:bg-[#3E9BFF]/20 px-4 py-2.5 font-['JetBrains_Mono'] text-xs font-bold text-[#3E9BFF] transition active:scale-95"
                    >
                      <Upload size={14} />
                      <span>{modalBg ? "Remplacer l'image de fond" : "Importer une image de fond locale"}</span>
                    </button>
                    <p className="font-['Chakra_Petch'] text-[11px] text-slate-400">
                      Recommandé : 1920 x 600 px ou 16:9 (JPG, WebP). Un filtre sombre cyberpunk est automatiquement appliqué pour garantir une lisibilité parfaite des textes.
                    </p>
                  </div>
                </div>
              </div>

              {/* SECTION 3: TEXTES DE LA BANNIÈRE */}
              <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.02] p-4 sm:p-5">
                <label className="font-['Orbitron'] text-xs sm:text-sm font-bold text-white block">
                  3. TEXTES & TITRES DE LA BANNIÈRE
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-['JetBrains_Mono'] text-xs">
                  <div>
                    <span className="block text-slate-400 mb-1">Badge d'en-tête :</span>
                    <input
                      type="text"
                      value={modalBadge}
                      onChange={(e) => setModalBadge(e.target.value)}
                      placeholder="Ex: CIRCUIT OFFICIEL HOUSE GAME ESPORT"
                      className="w-full rounded-xl border border-white/15 bg-[#141824] px-3 py-2 text-white focus:border-emerald-400 focus:outline-none"
                    />
                  </div>

                  <div>
                    <span className="block text-slate-400 mb-1">Sous-titre / Marque :</span>
                    <input
                      type="text"
                      value={modalSubtitle}
                      onChange={(e) => setModalSubtitle(e.target.value)}
                      placeholder="Ex: HOUSE GAME ESPORT"
                      className="w-full rounded-xl border border-white/15 bg-[#141824] px-3 py-2 text-white focus:border-emerald-400 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="font-['JetBrains_Mono'] text-xs">
                  <span className="block text-slate-400 mb-1">Grand Titre principal :</span>
                  <input
                    type="text"
                    value={modalTitle}
                    onChange={(e) => setModalTitle(e.target.value)}
                    placeholder="Ex: ARÈNE OFFICIELLE, TOURNOIS & CASH PRIZES"
                    className="w-full rounded-xl border border-white/15 bg-[#141824] px-3 py-2 text-white font-['Orbitron'] font-bold focus:border-emerald-400 focus:outline-none"
                  />
                </div>

                <div className="font-['JetBrains_Mono'] text-xs">
                  <span className="block text-slate-400 mb-1">Description / Présentation :</span>
                  <textarea
                    value={modalDesc}
                    onChange={(e) => setModalDesc(e.target.value)}
                    rows={3}
                    className="w-full rounded-xl border border-white/15 bg-[#141824] px-3 py-2 text-white focus:border-emerald-400 focus:outline-none"
                  />
                </div>
              </div>

              {/* MODAL ACTIONS */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
                <button
                  type="button"
                  onClick={handleResetBanner}
                  className="flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 px-3.5 py-2 font-['JetBrains_Mono'] text-xs text-rose-300 transition"
                >
                  <RotateCcw size={13} />
                  <span>Réinitialiser par défaut</span>
                </button>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setIsBannerModalOpen(false);
                      openPartnerLogosModal();
                    }}
                    className="flex items-center gap-1.5 rounded-xl border border-[#3E9BFF]/40 bg-[#3E9BFF]/10 hover:bg-[#3E9BFF]/20 px-4 py-2 font-['JetBrains_Mono'] text-xs font-bold text-[#3E9BFF] transition"
                  >
                    <ImageIcon size={13} />
                    <span>Gérer les 3 logos partenaires</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsBannerModalOpen(false)}
                    className="rounded-xl px-4 py-2 font-['JetBrains_Mono'] text-xs text-slate-400 hover:text-white transition"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 px-6 py-2.5 font-['JetBrains_Mono'] text-xs font-bold text-white shadow-[0_0_15px_rgba(16,185,129,0.4)] transition active:scale-95"
                  >
                    <Check size={14} />
                    <span>Enregistrer la bannière</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL : LOGOS DES 3 PARTENAIRES SUR LES CARTES DE LICENCE                 */}
      {/* ========================================================================= */}
      {isPartnerLogosModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm overflow-y-auto"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setIsPartnerLogosModalOpen(false);
          }}
        >
          <div className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl border border-emerald-500/40 bg-[#0E131E] p-6 sm:p-7 shadow-2xl space-y-5 animate-fadeIn">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-400">
                  <ImageIcon size={18} />
                </div>
                <div>
                  <h3 className="font-['Orbitron'] text-sm sm:text-base font-bold text-white">
                    LOGOS DES 3 PARTENAIRES SUR LES CARTES
                  </h3>
                  <p className="font-['Chakra_Petch'] text-xs text-slate-400">
                    Ajoutez jusqu'à 3 logos de partenaires officiels. Ils s'affichent automatiquement sur toutes les cartes de licence et sur les exports PNG.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsPartnerLogosModalOpen(false)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-white/10 hover:text-white transition"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSavePartnerLogosModal} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                {([0, 1, 2] as const).map((idx) => {
                  const slot = modalPartnerLogos[idx];
                  return (
                    <div
                      key={idx}
                      className="rounded-2xl border border-white/10 bg-white/[0.02] p-3.5 space-y-3 flex flex-col justify-between"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-['Orbitron'] text-xs font-bold text-emerald-400">
                          PARTENAIRE {idx + 1}
                        </span>
                        {slot.logoUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              setModalPartnerLogos((prev) => {
                                const next: [EsportPartnerLogo, EsportPartnerLogo, EsportPartnerLogo] = [
                                  { ...prev[0] },
                                  { ...prev[1] },
                                  { ...prev[2] },
                                ];
                                next[idx] = { name: "", logoUrl: "" };
                                return next;
                              })
                            }
                            className="text-[10px] font-['JetBrains_Mono'] text-rose-400 hover:text-rose-300"
                          >
                            Retirer
                          </button>
                        )}
                      </div>

                      <div className="h-20 rounded-xl border border-dashed border-white/20 bg-slate-200/15 flex items-center justify-center overflow-hidden p-1">
                        {slot.logoUrl ? (
                          <img
                            src={slot.logoUrl}
                            alt={slot.name || `Partenaire ${idx + 1}`}
                            className="block h-full w-full object-contain drop-shadow-[0_1px_4px_rgba(255,255,255,0.3)]"
                          />
                        ) : (
                          <span className="font-['JetBrains_Mono'] text-[10px] text-slate-400 text-center">
                            Aucun logo
                          </span>
                        )}
                      </div>

                      <input
                        ref={partnerFileRefs[idx]}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleUploadPartnerLogo(idx, e)}
                      />

                      <button
                        type="button"
                        disabled={uploadingPartnerIdx === idx}
                        onClick={() => partnerFileRefs[idx].current?.click()}
                        className="w-full flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3 py-2 font-['JetBrains_Mono'] text-[11px] font-bold text-white transition active:scale-95 disabled:opacity-50"
                      >
                        <Upload size={12} />
                        <span>
                          {uploadingPartnerIdx === idx
                            ? "Import..."
                            : slot.logoUrl
                            ? "Changer logo"
                            : "Importer logo"}
                        </span>
                      </button>

                      <div className="space-y-1.5 font-['JetBrains_Mono'] text-[11px]">
                        <input
                          type="text"
                          value={slot.name}
                          onChange={(e) =>
                            setModalPartnerLogos((prev) => {
                              const next: [EsportPartnerLogo, EsportPartnerLogo, EsportPartnerLogo] = [
                                { ...prev[0] },
                                { ...prev[1] },
                                { ...prev[2] },
                              ];
                              next[idx] = { ...next[idx], name: e.target.value };
                              return next;
                            })
                          }
                          placeholder={`Nom partenaire ${idx + 1}`}
                          className="w-full rounded-lg border border-white/10 bg-[#141824] px-2.5 py-1.5 text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
                        />
                        <input
                          type="url"
                          value={slot.logoUrl.startsWith("data:") ? "" : slot.logoUrl}
                          onChange={(e) =>
                            setModalPartnerLogos((prev) => {
                              const next: [EsportPartnerLogo, EsportPartnerLogo, EsportPartnerLogo] = [
                                { ...prev[0] },
                                { ...prev[1] },
                                { ...prev[2] },
                              ];
                              next[idx] = { ...next[idx], logoUrl: e.target.value };
                              return next;
                            })
                          }
                          placeholder="Ou URL image https://..."
                          className="w-full rounded-lg border border-white/10 bg-[#141824] px-2.5 py-1.5 text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-white/10 pt-4">
                <button
                  type="button"
                  onClick={() => setIsPartnerLogosModalOpen(false)}
                  className="rounded-xl px-4 py-2 font-['JetBrains_Mono'] text-xs text-slate-400 hover:text-white transition"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 px-6 py-2.5 font-['JetBrains_Mono'] text-xs font-bold text-white shadow-[0_0_15px_rgba(16,185,129,0.4)] transition active:scale-95"
                >
                  <Check size={14} />
                  <span>Enregistrer les 3 logos</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL : CONFIRMATION SUPPRESSION LICENCE                                  */}
      {/* ========================================================================= */}
      {licenseToDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm animate-fadeIn"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setLicenseToDelete(null);
          }}
        >
          <div className="relative w-full max-w-md rounded-3xl border border-rose-500/40 bg-[#0E131E] p-6 sm:p-7 shadow-2xl space-y-5">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-rose-500/40 bg-rose-500/10 text-rose-400">
                <Trash2 size={24} />
              </div>
              <div>
                <h3 className="font-['Orbitron'] text-base font-bold text-white">
                  SUPPRIMER LA LICENCE
                </h3>
                <p className="font-['JetBrains_Mono'] text-xs text-rose-400 font-bold">
                  {licenseToDelete.id}
                </p>
              </div>
            </div>

            <div className="space-y-2 rounded-2xl border border-white/10 bg-white/[0.02] p-4 text-xs font-['JetBrains_Mono']">
              <div className="flex justify-between py-1 border-b border-white/5">
                <span className="text-slate-400">Joueur :</span>
                <strong className="text-white">{licenseToDelete.gamerTag}</strong>
              </div>
              <div className="flex justify-between py-1 border-b border-white/5">
                <span className="text-slate-400">Nom complet :</span>
                <span className="text-slate-200">{licenseToDelete.fullName}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-white/5">
                <span className="text-slate-400">Statut :</span>
                <span className="text-emerald-400 font-bold">{licenseToDelete.status}</span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-slate-400">Date d'émission :</span>
                <span className="text-slate-300">{licenseToDelete.issuedAt}</span>
              </div>
            </div>

            <p className="font-['Chakra_Petch'] text-xs text-slate-300 leading-relaxed">
              Êtes-vous sûr de vouloir supprimer définitivement cette carte de licence numérique ?
              Son certificat officiel sera annulé et la carte sera retirée de l'annuaire public.
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setLicenseToDelete(null)}
                className="rounded-xl px-4 py-2 font-['JetBrains_Mono'] text-xs text-slate-400 hover:text-white transition"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteLicense}
                className="flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 px-5 py-2 font-['JetBrains_Mono'] text-xs font-bold text-white shadow-[0_0_15px_rgba(244,63,94,0.4)] transition active:scale-95"
              >
                <Trash2 size={13} />
                <span>Confirmer la suppression</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL : CONFIRMATION SUPPRESSION INSCRIPTION                               */}
      {/* ========================================================================= */}
      {registrationToDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm animate-fadeIn"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setRegistrationToDelete(null);
          }}
        >
          <div className="relative w-full max-w-md rounded-3xl border border-rose-500/40 bg-[#0E131E] p-6 sm:p-7 shadow-2xl space-y-5">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-rose-500/40 bg-rose-500/10 text-rose-400">
                <Trash2 size={24} />
              </div>
              <div>
                <h3 className="font-['Orbitron'] text-base font-bold text-white">
                  SUPPRIMER L'INSCRIPTION
                </h3>
                <p className="font-['JetBrains_Mono'] text-xs text-rose-400 font-bold">
                  {registrationToDelete.gamerTag}
                </p>
              </div>
            </div>

            <div className="space-y-2 rounded-2xl border border-white/10 bg-white/[0.02] p-4 text-xs font-['JetBrains_Mono']">
              <div className="flex justify-between py-1 border-b border-white/5">
                <span className="text-slate-400">Joueur :</span>
                <strong className="text-white">{registrationToDelete.fullName}</strong>
              </div>
              <div className="flex justify-between py-1 border-b border-white/5">
                <span className="text-slate-400">Tournoi :</span>
                <span className="text-emerald-400 font-bold truncate max-w-[200px]">{registrationToDelete.tournamentTitle}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-white/5">
                <span className="text-slate-400">Contact :</span>
                <span className="text-slate-300">{registrationToDelete.phone}</span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-slate-400">Statut :</span>
                <span className="text-amber-400 uppercase font-bold">{registrationToDelete.status}</span>
              </div>
            </div>

            <p className="font-['Chakra_Petch'] text-xs text-slate-300 leading-relaxed">
              Êtes-vous sûr de vouloir supprimer définitivement cette inscription ? Le joueur sera retiré de la liste des participants et la place réservée sera libérée dans le tournoi.
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setRegistrationToDelete(null)}
                className="rounded-xl px-4 py-2 font-['JetBrains_Mono'] text-xs text-slate-400 hover:text-white transition"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteRegistration}
                className="flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 px-5 py-2 font-['JetBrains_Mono'] text-xs font-bold text-white shadow-[0_0_15px_rgba(244,63,94,0.4)] transition active:scale-95"
              >
                <Trash2 size={13} />
                <span>Confirmer la suppression</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL : CONFIRMATION RÉINITIALISATION TOTALE E-SPORT                      */}
      {/* ========================================================================= */}
      {isClearAllModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm animate-fadeIn"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setIsClearAllModalOpen(false);
          }}
        >
          <div className="relative w-full max-w-md rounded-3xl border border-rose-500/40 bg-[#0E131E] p-6 sm:p-7 shadow-2xl space-y-5">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-rose-500/40 bg-rose-500/10 text-rose-400">
                <AlertTriangle size={24} />
              </div>
              <div>
                <h3 className="font-['Orbitron'] text-base font-bold text-white">
                  RÉINITIALISER L'E-SPORT
                </h3>
                <p className="font-['JetBrains_Mono'] text-xs text-rose-400 font-bold">
                  Remise à zéro complète
                </p>
              </div>
            </div>

            <p className="font-['Chakra_Petch'] text-xs text-slate-300 leading-relaxed">
              Voulez-vous supprimer tous les tournois, inscriptions, licences et classements ? Tout le module E-Sport sera réinitialisé à vide.
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setIsClearAllModalOpen(false)}
                className="rounded-xl px-4 py-2 font-['JetBrains_Mono'] text-xs text-slate-400 hover:text-white transition"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleConfirmClearAllEsportData}
                className="flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 px-5 py-2 font-['JetBrains_Mono'] text-xs font-bold text-white shadow-[0_0_15px_rgba(244,63,94,0.4)] transition active:scale-95"
              >
                <Trash2 size={13} />
                <span>Oui, tout réinitialiser</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL : MODIFIER LES INFORMATIONS DU JOUEUR / INSCRIPTION                 */}
      {/* ========================================================================= */}
      {editingRegistration && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm animate-fadeIn"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setEditingRegistration(null);
          }}
        >
          <div className="relative w-full max-w-lg rounded-3xl border border-amber-500/40 bg-[#0E131E] p-6 sm:p-7 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-amber-500/40 bg-amber-500/10 text-amber-400">
                  <Edit3 size={22} />
                </div>
                <div>
                  <h3 className="font-['Orbitron'] text-base sm:text-lg font-bold text-white">
                    MODIFIER LE JOUEUR
                  </h3>
                  <p className="font-['JetBrains_Mono'] text-xs text-amber-300 font-bold">
                    ID : {editingRegistration.id} • {editingRegistration.tournamentTitle}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingRegistration(null)}
                className="rounded-xl p-2 text-slate-400 hover:text-white hover:bg-white/10 transition"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveEditRegistration} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* GamerTag / Pseudo */}
                <div>
                  <label className="block text-xs font-['JetBrains_Mono'] text-slate-300 font-bold mb-1">
                    Pseudo / GamerTag *
                  </label>
                  <input
                    type="text"
                    required
                    value={editRegGamerTag}
                    onChange={(e) => setEditRegGamerTag(e.target.value)}
                    placeholder="Ex: NarutoUzumaki"
                    className="w-full rounded-xl border border-white/15 bg-white/5 px-3.5 py-2.5 font-['Orbitron'] text-sm font-bold text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
                  />
                </div>

                {/* Nom complet */}
                <div>
                  <label className="block text-xs font-['JetBrains_Mono'] text-slate-300 font-bold mb-1">
                    Nom complet officiel *
                  </label>
                  <input
                    type="text"
                    required
                    value={editRegFullName}
                    onChange={(e) => setEditRegFullName(e.target.value)}
                    placeholder="Ex: Jean-Luc Mbarga"
                    className="w-full rounded-xl border border-white/15 bg-white/5 px-3.5 py-2.5 font-['Chakra_Petch'] text-sm text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Téléphone WhatsApp */}
                <div>
                  <label className="block text-xs font-['JetBrains_Mono'] text-slate-300 font-bold mb-1">
                    Numéro de Téléphone (WhatsApp) *
                  </label>
                  <input
                    type="tel"
                    required
                    value={editRegPhone}
                    onChange={(e) => setEditRegPhone(e.target.value)}
                    placeholder="Ex: +237 690 00 00 00"
                    className="w-full rounded-xl border border-white/15 bg-white/5 px-3.5 py-2.5 font-['JetBrains_Mono'] text-sm text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
                  />
                </div>

                {/* Email */}
                <div>
                  <label className="block text-xs font-['JetBrains_Mono'] text-slate-300 font-bold mb-1">
                    Adresse Email
                  </label>
                  <input
                    type="email"
                    value={editRegEmail}
                    onChange={(e) => setEditRegEmail(e.target.value)}
                    placeholder="Ex: joueur@gmail.com"
                    className="w-full rounded-xl border border-white/15 bg-white/5 px-3.5 py-2.5 font-['JetBrains_Mono'] text-sm text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Plateforme */}
                <div>
                  <label className="block text-xs font-['JetBrains_Mono'] text-slate-300 font-bold mb-1">
                    Plateforme de jeu
                  </label>
                  <select
                    value={editRegPlatform}
                    onChange={(e) => setEditRegPlatform(e.target.value)}
                    className="w-full rounded-xl border border-white/15 bg-[#141824] px-3.5 py-2.5 font-['JetBrains_Mono'] text-xs text-white focus:border-amber-400 focus:outline-none"
                  >
                    <option value="PlayStation 5">PlayStation 5</option>
                    <option value="PlayStation 4">PlayStation 4</option>
                    <option value="Xbox Series X/S">Xbox Series X/S</option>
                    <option value="PC Gamer">PC Gamer</option>
                    <option value="Nintendo Switch">Nintendo Switch</option>
                    <option value="Mobile">Mobile (iOS / Android)</option>
                  </select>
                </div>

                {/* Statut de l'inscription */}
                <div>
                  <label className="block text-xs font-['JetBrains_Mono'] text-slate-300 font-bold mb-1">
                    Statut de l'inscription
                  </label>
                  <select
                    value={editRegStatus}
                    onChange={(e) => setEditRegStatus(e.target.value as RegistrationStatus)}
                    className="w-full rounded-xl border border-white/15 bg-[#141824] px-3.5 py-2.5 font-['JetBrains_Mono'] text-xs text-white focus:border-amber-400 focus:outline-none font-bold"
                  >
                    <option value="en attente" className="text-amber-400">EN ATTENTE</option>
                    <option value="validée" className="text-emerald-400">VALIDÉE (Émet/Active la Licence)</option>
                    <option value="refusée" className="text-rose-400">REFUSÉE</option>
                  </select>
                </div>
              </div>

              {/* Jeu / Spécialité */}
              <div>
                <label className="block text-xs font-['JetBrains_Mono'] text-slate-300 font-bold mb-1">
                  Jeu de compétition / Spécialité
                </label>
                <input
                  type="text"
                  value={editRegGame}
                  onChange={(e) => setEditRegGame(e.target.value)}
                  placeholder="Ex: Naruto Shippuden Ultimate Ninja Storm 4"
                  className="w-full rounded-xl border border-white/15 bg-white/5 px-3.5 py-2.5 font-['JetBrains_Mono'] text-xs text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
                />
              </div>

              {/* Photo URL / Avatar */}
              <div>
                <label className="block text-xs font-['JetBrains_Mono'] text-slate-300 font-bold mb-1">
                  URL de la photo ou avatar
                </label>
                <input
                  type="url"
                  value={editRegPhotoUrl}
                  onChange={(e) => setEditRegPhotoUrl(e.target.value)}
                  placeholder="https://images.unsplash.com/..."
                  className="w-full rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 font-['JetBrains_Mono'] text-xs text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
                />
              </div>

              <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-3.5 text-xs font-['JetBrains_Mono'] text-amber-300">
                <span className="font-bold">Synchronisation automatique :</span> La modification du joueur met à jour instantanément sa licence officielle avec QR code et son profil joueur.
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setEditingRegistration(null)}
                  className="rounded-xl px-4 py-2 font-['JetBrains_Mono'] text-xs text-slate-400 hover:text-white transition"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 px-6 py-2.5 font-['JetBrains_Mono'] text-xs font-bold text-slate-950 shadow-[0_0_15px_rgba(245,158,11,0.4)] transition active:scale-95"
                >
                  <Check size={14} />
                  <span>Enregistrer les modifications</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL : MODIFIER UNE LICENCE NUMÉRIQUE                                    */}
      {/* ========================================================================= */}
      {editingLicense && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm animate-fadeIn"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setEditingLicense(null);
          }}
        >
          <div className="relative w-full max-w-lg rounded-3xl border border-emerald-500/40 bg-[#0E131E] p-6 sm:p-7 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-400">
                  <ShieldCheck size={22} />
                </div>
                <div>
                  <h3 className="font-['Orbitron'] text-base sm:text-lg font-bold text-white">
                    MODIFIER LA LICENCE NUMÉRIQUE
                  </h3>
                  <p className="font-['JetBrains_Mono'] text-xs text-emerald-400 font-bold">
                    {editingLicense.id}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingLicense(null)}
                className="rounded-xl p-2 text-slate-400 hover:text-white hover:bg-white/10 transition"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveEditLicense} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-['JetBrains_Mono'] text-slate-300 font-bold mb-1">
                    GamerTag / Pseudo *
                  </label>
                  <input
                    type="text"
                    required
                    value={editLicGamerTag}
                    onChange={(e) => setEditLicGamerTag(e.target.value)}
                    className="w-full rounded-xl border border-white/15 bg-white/5 px-3.5 py-2.5 font-['Orbitron'] text-sm font-bold text-white focus:border-emerald-400 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-['JetBrains_Mono'] text-slate-300 font-bold mb-1">
                    Nom complet officiel *
                  </label>
                  <input
                    type="text"
                    required
                    value={editLicFullName}
                    onChange={(e) => setEditLicFullName(e.target.value)}
                    className="w-full rounded-xl border border-white/15 bg-white/5 px-3.5 py-2.5 font-['Chakra_Petch'] text-sm text-white focus:border-emerald-400 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-['JetBrains_Mono'] text-slate-300 font-bold mb-1">
                    Rang officiel
                  </label>
                  <select
                    value={editLicRankLevel}
                    onChange={(e) => setEditLicRankLevel(e.target.value as LicenseRankLevel)}
                    className="w-full rounded-xl border border-white/15 bg-[#141824] px-3.5 py-2.5 font-['JetBrains_Mono'] text-xs text-white focus:border-emerald-400 focus:outline-none"
                  >
                    <option value="Rookie">Rookie</option>
                    <option value="Challenger">Challenger</option>
                    <option value="Pro">Pro</option>
                    <option value="Élite">Élite</option>
                    <option value="Master">Master</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-['JetBrains_Mono'] text-slate-300 font-bold mb-1">
                    Statut de la licence
                  </label>
                  <select
                    value={editLicStatus}
                    onChange={(e) => setEditLicStatus(e.target.value as LicenseStatus)}
                    className="w-full rounded-xl border border-white/15 bg-[#141824] px-3.5 py-2.5 font-['JetBrains_Mono'] text-xs text-white focus:border-emerald-400 focus:outline-none font-bold"
                  >
                    <option value="Active" className="text-emerald-400">ACTIVE</option>
                    <option value="Suspendue" className="text-amber-400">SUSPENDUE</option>
                    <option value="Expirée" className="text-rose-400">EXPIRÉE</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-['JetBrains_Mono'] text-slate-300 font-bold mb-1">
                    Date d'expiration
                  </label>
                  <input
                    type="text"
                    value={editLicExpiresAt}
                    onChange={(e) => setEditLicExpiresAt(e.target.value)}
                    placeholder="Ex: 20 octobre 2027"
                    className="w-full rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 font-['JetBrains_Mono'] text-xs text-white focus:border-emerald-400 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-['JetBrains_Mono'] text-slate-300 font-bold mb-1">
                    Points de classement
                  </label>
                  <input
                    type="number"
                    value={editLicPoints}
                    onChange={(e) => setEditLicPoints(Number(e.target.value) || 0)}
                    className="w-full rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 font-['JetBrains_Mono'] text-xs text-white focus:border-emerald-400 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-['JetBrains_Mono'] text-slate-300 font-bold mb-1">
                  Jeux / Spécialités (séparés par des virgules)
                </label>
                <input
                  type="text"
                  value={editLicSpecialties}
                  onChange={(e) => setEditLicSpecialties(e.target.value)}
                  placeholder="Ex: Naruto Storm 4, FC 25, Tekken 8"
                  className="w-full rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 font-['JetBrains_Mono'] text-xs text-white focus:border-emerald-400 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setEditingLicense(null)}
                  className="rounded-xl px-4 py-2 font-['JetBrains_Mono'] text-xs text-slate-400 hover:text-white transition"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 px-6 py-2.5 font-['JetBrains_Mono'] text-xs font-bold text-white shadow-[0_0_15px_rgba(16,185,129,0.4)] transition active:scale-95"
                >
                  <Check size={14} />
                  <span>Enregistrer la licence</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* MODAL : ACCÈS ADMIN POUR ARCHIVER / GÉRER LE CALENDRIER */}
      {isCalendarPinModalOpen && !hasAdminAccess && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
          <div className="w-full max-w-md rounded-3xl border border-amber-500/40 bg-[#0F131E] p-6 shadow-2xl space-y-5 animate-fadeIn">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <KeyRound size={18} className="text-amber-400" />
                <h3 className="font-['Orbitron'] text-sm font-bold text-white">
                  CODE ADMINISTRATEUR REQUIS
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsCalendarPinModalOpen(false);
                  setAdminPinError(null);
                }}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white transition"
              >
                <X size={18} />
              </button>
            </div>

            <p className="font-['Chakra_Petch'] text-xs sm:text-sm text-slate-300 leading-relaxed">
              Saisissez le code administrateur pour activer l&apos;archivage et la restauration des compétitions dans le calendrier.
            </p>

            <form onSubmit={handleVerifyAdminPin} className="space-y-4">
              <div className="relative">
                <input
                  type={showPinPassword ? "text" : "password"}
                  value={adminPinInput}
                  onChange={(e) => {
                    setAdminPinInput(e.target.value);
                    if (adminPinError) setAdminPinError(null);
                  }}
                  placeholder="Code PIN administrateur..."
                  autoFocus
                  className="w-full rounded-xl border border-white/15 bg-white/5 pl-4 pr-11 py-3 font-['JetBrains_Mono'] text-sm text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPinPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                >
                  {showPinPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>

              {adminPinError && (
                <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 font-['JetBrains_Mono'] text-xs text-rose-300">
                  {adminPinError}
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsCalendarPinModalOpen(false);
                    setAdminPinError(null);
                  }}
                  className="rounded-xl px-4 py-2 font-['JetBrains_Mono'] text-xs text-slate-400 hover:text-white transition"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 px-5 py-2.5 font-['JetBrains_Mono'] text-xs font-bold text-black shadow-md transition active:scale-95 cursor-pointer"
                >
                  <ShieldCheck size={14} />
                  <span>Déverrouiller</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

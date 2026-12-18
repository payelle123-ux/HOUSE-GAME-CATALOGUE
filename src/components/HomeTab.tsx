import React, { useState, useRef, useEffect } from "react";
import {
  ArrowRight,
  Award,
  ExternalLink,
  Edit3,
  Maximize2,
  Upload,
  X,
  Database,
  CheckCircle2,
  Loader2,
  Image as ImageIcon,
  Plus,
  Trash2,
  Globe,
  Share2,
  Link as LinkIcon,
  ShieldCheck,
  Video,
  Film,
  Play,
  Pause,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  HomeContent,
  HomePartner,
  ShopInfo,
  NavTabId,
  SocialPlatforms,
} from "../types";
import {
  compressLogoPreservingAlpha,
  DEFAULT_ESPORT_BANNER_CONFIG,
  EsportBannerConfig,
  EsportPartnerLogo,
  loadEsportBannerConfig,
  normalizePartnerLogos,
  processPartnerLogoNoWhiteBg,
  saveEsportBannerConfigCloud,
  subscribeToEsportBannerConfig,
} from "../services/esportService";
import { AnimatedCounter } from "./AnimatedCounter";
import { ScrollReveal } from "./ScrollReveal";
import { sfx } from "../services/soundEffects";

interface HomeTabProps {
  homeContent: HomeContent;
  shopInfo: ShopInfo;
  isAdmin: boolean;
  adminToken?: string | null;
  onOpenEditHome: () => void;
  onNavigateTab: (tabId: NavTabId) => void;
  onUpdateBannerImage?: (newUrl: string) => Promise<void> | void;
  onUpdateBannerVideo?: (newVideoUrl: string) => Promise<void> | void;
  onSaveHomeContent?: (updated: HomeContent) => Promise<void> | void;
}

type ParsedBannerVideo =
  | { kind: "video"; videoUrl: string; originalUrl: string }
  | { kind: "iframe"; embedUrl: string; originalUrl: string; provider: "youtube" | "vimeo" };

function parseBannerVideoSource(raw?: string): ParsedBannerVideo | null {
  const url = (raw || "").trim();
  if (!url) return null;

  // YouTube watch / short / share / embed links
  const ytMatch = url.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{6,})/i
  );
  if (ytMatch && ytMatch[1]) {
    const id = ytMatch[1];
    return {
      kind: "iframe",
      provider: "youtube",
      embedUrl: `https://www.youtube.com/embed/${id}?autoplay=1&mute=1&loop=1&playlist=${id}&rel=0&modestbranding=1&playsinline=1`,
      originalUrl: url,
    };
  }

  // Vimeo links
  const vimeoMatch = url.match(/(?:player\.)?vimeo\.com\/(?:video\/)?(\d{5,})/i);
  if (vimeoMatch && vimeoMatch[1]) {
    const id = vimeoMatch[1];
    return {
      kind: "iframe",
      provider: "vimeo",
      embedUrl: `https://player.vimeo.com/video/${id}?autoplay=1&muted=1&loop=1`,
      originalUrl: url,
    };
  }

  return {
    kind: "video",
    videoUrl: url,
    originalUrl: url,
  };
}

const formatOfficialPartnerName = (rawName: string, index: number): string => {
  const withoutExt = (rawName || "")
    .trim()
    .replace(/\.(png|jpe?g|webp|svg|gif)$/i, "")
    .trim();
  const withoutLogoPrefix = withoutExt.replace(/^logo[\s_-]+/i, "").trim();
  if (
    !withoutLogoPrefix ||
    /^(photo|img|image|capture|screenshot|sans[\s_-]*titre|untitled)[\s_-]*[\d_-]*$/i.test(
      withoutLogoPrefix
    )
  ) {
    return `Partenaire Officiel 0${index + 1}`;
  }
  return withoutLogoPrefix;
};

const OfficialPartnerLogoFrame: React.FC<{
  logoUrl: string;
  displayName: string;
  className?: string;
}> = ({ logoUrl, displayName, className = "w-full h-28 sm:h-36 p-4" }) => {
  const [processedSrc, setProcessedSrc] = useState(logoUrl);
  const [isDarkInk, setIsDarkInk] = useState(false);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setHasError(false);
    setProcessedSrc(logoUrl);
    setIsDarkInk(false);
    if (logoUrl) {
      processPartnerLogoNoWhiteBg(logoUrl).then((res) => {
        if (!cancelled) {
          setProcessedSrc(res.src || logoUrl);
          setIsDarkInk(res.isDarkInk);
        }
      });
    }
    return () => {
      cancelled = true;
    };
  }, [logoUrl]);

  return (
    <div
      className={`rounded-xl border border-white/10 bg-gradient-to-br from-slate-200/[0.06] via-slate-300/[0.03] to-transparent flex items-center justify-center overflow-hidden ${className}`}
    >
      {!hasError && processedSrc ? (
        <img
          src={processedSrc}
          alt={`Logo ${displayName} - Partenaire officiel HOUSE GAME`}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setHasError(true)}
          className={`max-h-full max-w-full w-auto h-auto object-contain transition-transform duration-200 group-hover:scale-105 ${
            isDarkInk
              ? "drop-shadow-[0_0_8px_rgba(255,255,255,0.75)]"
              : "drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)]"
          }`}
        />
      ) : (
        <div className="flex flex-col items-center gap-1.5 text-slate-400">
          <Award size={28} />
          <span className="font-['Orbitron'] text-xs font-bold">{displayName}</span>
        </div>
      )}
    </div>
  );
};

const normalizeExternalUrl = (url?: string): string => {
  const trimmed = (url || "").trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
};

const FacebookIcon: React.FC<{ className?: string }> = ({ className = "w-6 h-6" }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M22.675 0H1.325C.593 0 0 .593 0 1.325v21.351C0 23.407.593 24 1.325 24H12.82v-9.294H9.692v-3.622h3.128V8.413c0-3.1 1.893-4.788 4.659-4.788 1.325 0 2.463.099 2.795.143v3.24l-1.918.001c-1.504 0-1.795.715-1.795 1.763v2.313h3.587l-.467 3.622h-3.12V24h6.116c.73 0 1.323-.593 1.323-1.325V1.325C24 .593 23.407 0 22.675 0z" />
  </svg>
);

const InstagramIcon: React.FC<{ className?: string }> = ({ className = "w-6 h-6" }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
  </svg>
);

const TikTokIcon: React.FC<{ className?: string }> = ({ className = "w-6 h-6" }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z" />
  </svg>
);

const YouTubeIcon: React.FC<{ className?: string }> = ({ className = "w-6 h-6" }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
  </svg>
);

export const HomeTab: React.FC<HomeTabProps> = ({
  homeContent,
  isAdmin,
  adminToken,
  onOpenEditHome,
  onNavigateTab,
  onUpdateBannerVideo,
  onSaveHomeContent,
}) => {
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [isBannerModalOpen, setIsBannerModalOpen] = useState(false);
  const [customBannerVideoUrl, setCustomBannerVideoUrl] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const [isSavingCloud, setIsSavingCloud] = useState(false);
  const [syncSuccess, setSyncSuccess] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isVideoMuted, setIsVideoMuted] = useState(true);
  const [isVideoPlaying, setIsVideoPlaying] = useState(true);
  const [videoPlaybackError, setVideoPlaybackError] = useState(false);
  const [serverBannerVideoUrl, setServerBannerVideoUrl] = useState("");
  const videoFileInputRef = useRef<HTMLInputElement>(null);
  const bannerVideoElRef = useRef<HTMLVideoElement>(null);

  // Partner Modal State
  const [isPartnerModalOpen, setIsPartnerModalOpen] = useState(false);
  const [editingPartnerIdx, setEditingPartnerIdx] = useState<number | null>(null);
  const [partnerForm, setPartnerForm] = useState<HomePartner>({
    name: "",
    category: "",
    logo: "",
    tagline: "",
    websiteUrl: "",
  });
  const [partnerSaving, setPartnerSaving] = useState(false);
  const [partnerError, setPartnerError] = useState<string | null>(null);
  const [partnerToDeleteIdx, setPartnerToDeleteIdx] = useState<number | null>(null);
  const partnerLogoInputRef = useRef<HTMLInputElement>(null);

  // Official License Partners synced with Esport player licenses
  const [esportBannerConfig, setEsportBannerConfig] = useState<EsportBannerConfig>(() =>
    loadEsportBannerConfig()
  );
  const [isLicensePartnersModalOpen, setIsLicensePartnersModalOpen] = useState(false);
  const [modalLicensePartners, setModalLicensePartners] = useState<
    [EsportPartnerLogo, EsportPartnerLogo, EsportPartnerLogo]
  >(() => normalizePartnerLogos(loadEsportBannerConfig().partnerLogos));
  const [licensePartnersSaving, setLicensePartnersSaving] = useState(false);
  const [uploadingLicensePartnerIdx, setUploadingLicensePartnerIdx] = useState<number | null>(null);
  const licensePartnerFileRefs = [
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null),
  ];

  useEffect(() => {
    const unsub = subscribeToEsportBannerConfig((cfg) => {
      setEsportBannerConfig(cfg);
    });
    return () => unsub();
  }, []);

  // Fallback recover banner video URL from server disk metadata if Firestore cache has none yet
  useEffect(() => {
    let cancelled = false;
    if (!homeContent.bannerVideoUrl) {
      fetch("/api/home/banner-video")
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!cancelled && data?.ok && typeof data.bannerVideoUrl === "string" && data.bannerVideoUrl.trim()) {
            setServerBannerVideoUrl(data.bannerVideoUrl.trim());
          }
        })
        .catch(() => {
          // ignore network errors
        });
    } else {
      setServerBannerVideoUrl("");
    }
    return () => {
      cancelled = true;
    };
  }, [homeContent.bannerVideoUrl]);

  // Social Links Modal State
  const [isSocialModalOpen, setIsSocialModalOpen] = useState(false);
  const [socialForm, setSocialForm] = useState<SocialPlatforms>({
    facebook: "",
    instagram: "",
    tiktok: "",
    youtube: "",
  });
  const [socialSaving, setSocialSaving] = useState(false);
  const [socialSavedMsg, setSocialSavedMsg] = useState(false);

  const currentBannerVideo = (homeContent.bannerVideoUrl || serverBannerVideoUrl || "").trim();
  const parsedBannerVideo = parseBannerVideoSource(currentBannerVideo);

  useEffect(() => {
    setVideoPlaybackError(false);
  }, [currentBannerVideo]);

  const partners = Array.isArray(homeContent.partners) ? homeContent.partners : [];
  const customHomePartners = partners.filter(
    (p) => Boolean(p?.logo && !p.logo.includes("images.unsplash.com"))
  );
  const officialLicensePartners = normalizePartnerLogos(esportBannerConfig.partnerLogos)
    .map((slot, index) => ({ ...slot, slotIndex: index }))
    .filter((slot) => Boolean(slot.logoUrl && slot.logoUrl.trim()));
  const socialLinks = homeContent.socialLinks || {};

  const saveBannerVideoUrl = async (videoUrl: string) => {
    try {
      setIsSavingCloud(true);
      setSyncError(null);
      if (onUpdateBannerVideo) {
        await onUpdateBannerVideo(videoUrl);
      } else if (onSaveHomeContent) {
        await onSaveHomeContent({
          ...homeContent,
          bannerImage: "",
          bannerVideoUrl: videoUrl,
        });
      }
      setServerBannerVideoUrl(videoUrl);
      setSyncSuccess(true);
      setTimeout(() => {
        setSyncSuccess(false);
        setIsBannerModalOpen(false);
      }, 1200);
    } catch (err) {
      console.error("Erreur de synchronisation Firestore (bannière vidéo) :", err);
      setSyncError("Erreur lors de l'enregistrement de la bannière vidéo.");
    } finally {
      setIsSavingCloud(false);
    }
  };

  const handleVideoFileProcess = async (file: File) => {
    const allowedExt = /\.(mp4|webm|mov|m4v|ogv)$/i;
    if (!file.type.startsWith("video/") && !allowedExt.test(file.name)) {
      setSyncError("Veuillez sélectionner un fichier vidéo valide (MP4, WebM, MOV).");
      return;
    }
    if (file.size > 60 * 1024 * 1024) {
      setSyncError("La vidéo dépasse 60 Mo. Compressez-la légèrement ou utilisez un lien URL.");
      return;
    }

    try {
      setIsUploading(true);
      setSyncError(null);
      const headers: Record<string, string> = {
        "Content-Type": file.type || "video/mp4",
        "X-Filename": file.name || "banner.mp4",
      };
      if (adminToken) {
        headers["Authorization"] = `Bearer ${adminToken}`;
      }
      const resp = await fetch("/api/home/banner-video", {
        method: "POST",
        headers,
        body: file,
      });
      const json = await resp.json().catch(() => null);
      if (!resp.ok || !json?.ok || !json?.bannerVideoUrl) {
        throw new Error(json?.error || "Échec de l'envoi de la vidéo au serveur.");
      }
      await saveBannerVideoUrl(json.bannerVideoUrl);
    } catch (err: any) {
      console.error("Error uploading banner video:", err);
      setSyncError(err?.message || "Erreur lors de l'importation de la vidéo.");
    } finally {
      setIsUploading(false);
    }
  };

  const handleVideoFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await handleVideoFileProcess(file);
    if (videoFileInputRef.current) {
      videoFileInputRef.current.value = "";
    }
  };

  const handleDropVideo = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      await handleVideoFileProcess(file);
    }
  };

  const handleSaveVideoUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = customBannerVideoUrl.trim();
    if (!cleaned) return;
    await saveBannerVideoUrl(cleaned);
    setCustomBannerVideoUrl("");
  };

  const handleRemoveBannerVideo = async () => {
    try {
      setIsSavingCloud(true);
      setSyncError(null);
      if (currentBannerVideo.startsWith("/api/media/banner-video/")) {
        const headers: Record<string, string> = {};
        if (adminToken) {
          headers["Authorization"] = `Bearer ${adminToken}`;
        }
        await fetch("/api/home/banner-video", { method: "DELETE", headers }).catch(() => null);
      }
      await saveBannerVideoUrl("");
    } finally {
      setIsSavingCloud(false);
    }
  };

  const handleTogglePlayPause = () => {
    const v = bannerVideoElRef.current;
    if (!v) return;
    if (v.paused) {
      void v.play().catch(() => {});
      setIsVideoPlaying(true);
    } else {
      v.pause();
      setIsVideoPlaying(false);
    }
  };

  const handleToggleMute = () => {
    const v = bannerVideoElRef.current;
    const nextMuted = !isVideoMuted;
    setIsVideoMuted(nextMuted);
    if (v) {
      v.muted = nextMuted;
    }
  };

  // ==================== PARTNER HANDLERS ====================
  const openAddPartnerModal = () => {
    setEditingPartnerIdx(null);
    setPartnerForm({
      id: "part_" + Date.now(),
      name: "",
      category: "",
      logo: "",
      tagline: "",
      websiteUrl: "",
    });
    setPartnerError(null);
    setIsPartnerModalOpen(true);
  };

  const openEditPartnerModal = (partner: HomePartner, idx: number) => {
    setEditingPartnerIdx(idx);
    setPartnerForm({
      id: partner.id || `part_${idx}_${Date.now()}`,
      name: partner.name || "",
      category: partner.category || "",
      logo: partner.logo || "",
      tagline: partner.tagline || "",
      websiteUrl: partner.websiteUrl || "",
    });
    setPartnerError(null);
    setIsPartnerModalOpen(true);
  };

  const handlePartnerLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setPartnerError("Veuillez sélectionner une image valide (PNG, SVG, JPG, WEBP).");
      return;
    }
    try {
      setPartnerError(null);
      const compressed = await compressLogoPreservingAlpha(file, 450);
      setPartnerForm((prev) => ({ ...prev, logo: compressed }));
    } catch {
      setPartnerError("Impossible de charger ce logo. Essayez un autre fichier.");
    } finally {
      if (partnerLogoInputRef.current) partnerLogoInputRef.current.value = "";
    }
  };

  const handleSavePartner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!partnerForm.name.trim()) {
      setPartnerError("Veuillez saisir le nom du partenaire.");
      return;
    }
    if (!partnerForm.logo.trim()) {
      setPartnerError("Veuillez importer un logo ou coller son URL.");
      return;
    }
    if (!onSaveHomeContent) return;

    setPartnerSaving(true);
    setPartnerError(null);
    try {
      const cleaned: HomePartner = {
        id: partnerForm.id || "part_" + Date.now(),
        name: partnerForm.name.trim(),
        category: partnerForm.category?.trim() || "Partenaire Officiel",
        logo: partnerForm.logo.trim(),
        tagline: partnerForm.tagline?.trim() || "",
        websiteUrl: partnerForm.websiteUrl?.trim() || "",
      };

      const updatedPartners =
        editingPartnerIdx !== null
          ? partners.map((p, i) => (i === editingPartnerIdx ? cleaned : p))
          : [...partners, cleaned];

      await onSaveHomeContent({
        ...homeContent,
        partners: updatedPartners,
      });
      setIsPartnerModalOpen(false);
    } catch {
      setPartnerError("Erreur lors de l'enregistrement du partenaire.");
    } finally {
      setPartnerSaving(false);
    }
  };

  const handleConfirmDeletePartner = async () => {
    if (partnerToDeleteIdx === null || !onSaveHomeContent) return;
    const updatedPartners = partners.filter((_, i) => i !== partnerToDeleteIdx);
    await onSaveHomeContent({
      ...homeContent,
      partners: updatedPartners,
    });
    setPartnerToDeleteIdx(null);
  };

  const openLicensePartnersModal = () => {
    sfx.playClick();
    setModalLicensePartners(normalizePartnerLogos(esportBannerConfig.partnerLogos));
    setIsLicensePartnersModalOpen(true);
  };

  const handleUploadLicensePartnerLogo = async (
    slotIdx: 0 | 1 | 2,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLicensePartnerIdx(slotIdx);
    try {
      const dataUri = await compressLogoPreservingAlpha(file, 480);
      setModalLicensePartners((prev) => {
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
    } catch {
      // ignore invalid file
    } finally {
      setUploadingLicensePartnerIdx(null);
      if (licensePartnerFileRefs[slotIdx]?.current) {
        licensePartnerFileRefs[slotIdx].current!.value = "";
      }
    }
  };

  const handleSaveLicensePartners = async (e: React.FormEvent) => {
    e.preventDefault();
    setLicensePartnersSaving(true);
    try {
      const updated: EsportBannerConfig = {
        ...DEFAULT_ESPORT_BANNER_CONFIG,
        ...esportBannerConfig,
        partnerLogos: normalizePartnerLogos(modalLicensePartners),
      };
      setEsportBannerConfig(updated);
      await saveEsportBannerConfigCloud(updated);
      sfx.playSuccess();
      setIsLicensePartnersModalOpen(false);
    } finally {
      setLicensePartnersSaving(false);
    }
  };

  // ==================== SOCIAL LINKS HANDLERS ====================
  const openSocialLinksModal = () => {
    setSocialForm({
      facebook: socialLinks.facebook || "",
      instagram: socialLinks.instagram || "",
      tiktok: socialLinks.tiktok || "",
      youtube: socialLinks.youtube || "",
    });
    setSocialSavedMsg(false);
    setIsSocialModalOpen(true);
  };

  const handleSaveSocialLinks = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveHomeContent) return;
    setSocialSaving(true);
    try {
      await onSaveHomeContent({
        ...homeContent,
        socialLinks: {
          facebook: (socialForm.facebook || "").trim(),
          instagram: (socialForm.instagram || "").trim(),
          tiktok: (socialForm.tiktok || "").trim(),
          youtube: (socialForm.youtube || "").trim(),
        },
      });
      setSocialSavedMsg(true);
      setTimeout(() => {
        setSocialSavedMsg(false);
        setIsSocialModalOpen(false);
      }, 900);
    } finally {
      setSocialSaving(false);
    }
  };

  const platformCards = [
    {
      id: "facebook" as const,
      name: "Facebook",
      handle: "Page Officielle HOUSE GAME",
      desc: "Actualités, directs, nouveautés boutique et albums événements.",
      url: normalizeExternalUrl(socialLinks.facebook),
      icon: FacebookIcon,
      accentBorder: "border-[#1877F2]/40 hover:border-[#1877F2]",
      accentBg: "from-[#1877F2]/20 via-[#1877F2]/5 to-transparent",
      iconWrap: "bg-[#1877F2]/15 text-[#4A9EFF] border-[#1877F2]/40",
      badgeText: "text-[#4A9EFF]",
      ctaLabel: "Suivre sur Facebook",
    },
    {
      id: "instagram" as const,
      name: "Instagram",
      handle: "@housegame_officiel",
      desc: "Reels gaming, setups VIP, arrivages consoles & stories arène.",
      url: normalizeExternalUrl(socialLinks.instagram),
      icon: InstagramIcon,
      accentBorder: "border-pink-500/40 hover:border-pink-400",
      accentBg: "from-pink-500/20 via-amber-500/5 to-transparent",
      iconWrap: "bg-gradient-to-br from-pink-500/20 to-amber-500/20 text-pink-400 border-pink-500/40",
      badgeText: "text-pink-400",
      ctaLabel: "Suivre sur Instagram",
    },
    {
      id: "tiktok" as const,
      name: "TikTok",
      handle: "@housegame.tv",
      desc: "Clips tournois, moments forts e-sport et défis de la communauté.",
      url: normalizeExternalUrl(socialLinks.tiktok),
      icon: TikTokIcon,
      accentBorder: "border-cyan-400/40 hover:border-cyan-300",
      accentBg: "from-cyan-400/20 via-rose-500/5 to-transparent",
      iconWrap: "bg-cyan-500/15 text-cyan-300 border-cyan-400/40",
      badgeText: "text-cyan-300",
      ctaLabel: "Suivre sur TikTok",
    },
    {
      id: "youtube" as const,
      name: "YouTube",
      handle: "Chaîne HOUSE GAME TV",
      desc: "Rediffusions tournois, lives e-sport, tests matériels & vlogs arène.",
      url: normalizeExternalUrl(socialLinks.youtube),
      icon: YouTubeIcon,
      accentBorder: "border-red-500/40 hover:border-red-400",
      accentBg: "from-red-600/20 via-red-500/5 to-transparent",
      iconWrap: "bg-red-500/15 text-red-400 border-red-500/40",
      badgeText: "text-red-400",
      ctaLabel: "Voir sur YouTube",
    },
  ];

  return (
    <div id="home-tab-view" className="space-y-8 pb-10 animate-fadeIn">
      {/* Admin Action Ribbon */}
      {isAdmin && (
        <div
          id="admin-home-banner"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-200"
        >
          <div className="flex items-center gap-2">
            <span className="flex h-2 w-2 rounded-full bg-amber-400 animate-ping" />
            <span className="font-['JetBrains_Mono'] font-bold">
              ESPACE PRO ACTIF : Ajoutez votre bannière vidéo, gérez les partenaires et nos liens sociaux depuis l'accueil.
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => {
                setSyncSuccess(false);
                setSyncError(null);
                setIsBannerModalOpen(true);
              }}
              id="admin-change-banner-ribbon-btn"
              className="flex items-center gap-1.5 rounded-lg border border-[#3E9BFF]/50 bg-[#3E9BFF]/20 px-3 py-1.5 font-['JetBrains_Mono'] font-bold text-[#3E9BFF] hover:bg-[#3E9BFF]/30 transition cursor-pointer"
            >
              <Video size={13} />
              <span>{parsedBannerVideo ? "Changer la vidéo" : "Ajouter une vidéo"}</span>
            </button>
            <button
              onClick={openAddPartnerModal}
              id="admin-add-partner-ribbon-btn"
              className="flex items-center gap-1.5 rounded-lg border border-emerald-400/50 bg-emerald-500/20 px-3 py-1.5 font-['JetBrains_Mono'] font-bold text-emerald-300 hover:bg-emerald-500/30 transition cursor-pointer"
            >
              <Plus size={13} />
              <span>+ Partenaire</span>
            </button>
            <button
              onClick={openSocialLinksModal}
              id="admin-edit-socials-ribbon-btn"
              className="flex items-center gap-1.5 rounded-lg border border-pink-400/50 bg-pink-500/20 px-3 py-1.5 font-['JetBrains_Mono'] font-bold text-pink-300 hover:bg-pink-500/30 transition cursor-pointer"
            >
              <Share2 size={13} />
              <span>Nos Plateformes</span>
            </button>
            <button
              onClick={onOpenEditHome}
              id="admin-edit-home-btn"
              className="flex items-center gap-1.5 rounded-lg border border-amber-400/50 bg-amber-500/20 px-3.5 py-1.5 font-['JetBrains_Mono'] font-bold text-amber-300 hover:bg-amber-500/30 transition shadow-[0_0_10px_rgba(245,158,11,0.2)] cursor-pointer"
            >
              <Edit3 size={14} />
              <span>Modifier l'accueil</span>
            </button>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* ESPACE BANNIÈRE VIDÉO OFFICIELLE GRAND FORMAT */}
      {/* ========================================================= */}
      <section
        id="official-banner-showcase"
        className="group relative overflow-hidden rounded-2xl border border-white/15 bg-[#0A0D14] shadow-[0_0_35px_rgba(62,155,255,0.12)] transition-all hover:border-[#3E9BFF]/60 hover:shadow-[0_0_50px_rgba(62,155,255,0.22)] hud-box"
      >
        {parsedBannerVideo && !videoPlaybackError ? (
          <div className="relative w-full aspect-video max-h-[540px] bg-black overflow-hidden flex items-center justify-center">
            {parsedBannerVideo.kind === "iframe" ? (
              <iframe
                src={parsedBannerVideo.embedUrl}
                title="Bannière vidéo officielle HOUSE GAME"
                allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
                allowFullScreen
                className="w-full h-full border-0"
              />
            ) : (
              <video
                ref={bannerVideoElRef}
                src={parsedBannerVideo.videoUrl}
                autoPlay
                muted={isVideoMuted}
                loop
                playsInline
                preload="metadata"
                onPlay={() => setIsVideoPlaying(true)}
                onPause={() => setIsVideoPlaying(false)}
                onError={() => setVideoPlaybackError(true)}
                className="w-full h-full object-cover"
              />
            )}

            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />

            {/* Video Playback Controls (Direct Video) */}
            {parsedBannerVideo.kind === "video" && (
              <div className="absolute bottom-3 left-3 flex items-center gap-2 z-20">
                <button
                  type="button"
                  onClick={handleTogglePlayPause}
                  className="gaming-btn flex items-center gap-1.5 rounded-lg border border-white/20 bg-black/75 backdrop-blur-md px-3 py-1.5 font-['JetBrains_Mono'] text-xs font-bold text-white hover:bg-[#3E9BFF] hover:border-[#3E9BFF] transition cursor-pointer"
                  title={isVideoPlaying ? "Mettre en pause" : "Lire la vidéo"}
                >
                  {isVideoPlaying ? <Pause size={13} /> : <Play size={13} />}
                  <span className="hidden sm:inline">{isVideoPlaying ? "Pause" : "Lire"}</span>
                </button>
                <button
                  type="button"
                  onClick={handleToggleMute}
                  className="gaming-btn flex items-center gap-1.5 rounded-lg border border-white/20 bg-black/75 backdrop-blur-md px-3 py-1.5 font-['JetBrains_Mono'] text-xs font-bold text-white hover:bg-[#3E9BFF] hover:border-[#3E9BFF] transition cursor-pointer"
                  title={isVideoMuted ? "Activer le son" : "Couper le son"}
                >
                  {isVideoMuted ? <VolumeX size={13} /> : <Volume2 size={13} />}
                  <span className="hidden sm:inline">{isVideoMuted ? "Son coupé" : "Son actif"}</span>
                </button>
              </div>
            )}

            <div className="absolute top-3 right-3 flex items-center gap-2 z-20">
              <button
                type="button"
                onClick={() => setIsLightboxOpen(true)}
                id="btn-zoom-banner"
                className="gaming-btn flex items-center gap-1.5 rounded-lg border border-white/20 bg-black/70 backdrop-blur-md px-3 py-1.5 font-['JetBrains_Mono'] text-xs font-bold text-white shadow-lg hover:bg-[#3E9BFF] hover:border-[#3E9BFF] transition-all cursor-pointer"
                title="Agrandir en plein écran"
              >
                <Maximize2 size={13} />
                <span className="hidden sm:inline">Plein écran</span>
              </button>

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setSyncSuccess(false);
                    setSyncError(null);
                    setIsBannerModalOpen(true);
                  }}
                  id="btn-change-banner"
                  className="gaming-btn flex items-center gap-1.5 rounded-lg border border-amber-400/50 bg-black/80 backdrop-blur-md px-3 py-1.5 font-['JetBrains_Mono'] text-xs font-bold text-amber-300 shadow-lg hover:bg-amber-500 hover:text-black hover:border-amber-400 transition-all cursor-pointer"
                  title="Changer ou supprimer la vidéo de la bannière"
                >
                  <Video size={13} className="text-emerald-400" />
                  <span>Changer la vidéo</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="relative w-full min-h-[240px] sm:min-h-[320px] bg-gradient-to-br from-[#0F172A] via-[#0B0F1A] to-[#131122] px-6 py-12 flex flex-col items-center justify-center text-center space-y-4 overflow-hidden">
            <div className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-[#3E9BFF]/15 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-24 -left-24 h-64 w-64 rounded-full bg-amber-500/10 blur-3xl" />

            <div className="relative z-10 flex h-16 w-16 items-center justify-center rounded-2xl border border-[#3E9BFF]/40 bg-[#3E9BFF]/15 text-[#3E9BFF] shadow-[0_0_25px_rgba(62,155,255,0.25)]">
              <Film size={30} />
            </div>

            <div className="relative z-10 space-y-1.5 max-w-xl">
              <div className="inline-flex items-center gap-1.5 font-['JetBrains_Mono'] text-[11px] font-bold text-amber-300 uppercase tracking-wider">
                <Video size={13} />
                <span>BANNIÈRE VIDÉO OFFICIELLE HOUSE GAME</span>
              </div>
              <h2 className="font-['Orbitron'] text-lg sm:text-2xl font-black text-white">
                {videoPlaybackError
                  ? "Vidéo indisponible — Veuillez importer une nouvelle vidéo"
                  : isAdmin
                  ? "Ajoutez votre vidéo sur la bannière d'accueil"
                  : "Gaming Center • Boutique • eSport • Divertissement"}
              </h2>
              <p className="font-['Chakra_Petch'] text-xs sm:text-sm text-slate-300">
                {isAdmin
                  ? "Importez une vidéo MP4 / WebM / MOV depuis votre appareil ou collez un lien YouTube, Vimeo ou MP4 direct."
                  : "HOUSE GAME Yaoundé — Découvrez nos tournois eSport officiels, nos partenaires et notre boutique gaming."}
              </p>
            </div>

            {isAdmin && (
              <div className="relative z-10 flex flex-wrap items-center justify-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setSyncSuccess(false);
                    setSyncError(null);
                    setIsBannerModalOpen(true);
                  }}
                  id="btn-add-banner-video"
                  className="gaming-btn flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#3E9BFF] to-blue-600 px-5 py-3 font-['JetBrains_Mono'] text-xs font-bold text-white shadow-[0_0_22px_rgba(62,155,255,0.35)] hover:brightness-110 transition cursor-pointer"
                >
                  <Upload size={15} />
                  <span>+ Ajouter une vidéo</span>
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* ========================================================= */}
      {/* SECTION : NOS PARTENAIRES OFFICIELS (LICENCES JOUEURS)    */}
      {/* ========================================================= */}
      <section id="home-partners-section">
        <ScrollReveal direction="up" delay={50}>
          <div className="rounded-2xl border border-amber-400/30 bg-gradient-to-b from-[#131826] via-[#0E121B] to-[#0B0E17] p-6 sm:p-8 space-y-6 shadow-[0_14px_40px_rgba(0,0,0,0.45)] hud-box">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-white/10 pb-5">
              <div className="space-y-1.5 max-w-2xl">
                <div className="inline-flex items-center gap-2 font-['JetBrains_Mono'] text-xs text-amber-400 font-bold">
                  <Award size={16} />
                  <span>PARTENAIRES OFFICIELS HOUSE GAME</span>
                </div>
                <h2 className="font-['Orbitron'] text-xl sm:text-2xl lg:text-3xl font-bold text-white text-balance">
                  Nos Partenaires Officiels
                </h2>
                <p className="font-['Chakra_Petch'] text-sm text-slate-300 leading-relaxed">
                  Les marques et partenaires officiels qui soutiennent HOUSE GAME et figurent sur l'ensemble des licences numériques certifiées de nos joueurs.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    sfx.playClick();
                    onNavigateTab("esport");
                  }}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 font-['JetBrains_Mono'] text-xs font-bold text-white hover:border-[#3E9BFF]/60 hover:bg-[#3E9BFF]/15 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ShieldCheck size={15} className="text-emerald-400" />
                  <span>Voir les licences joueurs</span>
                </button>

                {isAdmin && (
                  <>
                    <button
                      type="button"
                      onClick={openLicensePartnersModal}
                      id="home-manage-official-partners-btn"
                      className="gaming-btn flex items-center gap-2 rounded-xl border border-amber-400/50 bg-amber-500/15 px-4 py-2.5 font-['JetBrains_Mono'] text-xs font-bold text-amber-300 hover:bg-amber-500 hover:text-black transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Edit3 size={14} />
                      <span>Gérer les logos officiels</span>
                    </button>
                    <button
                      type="button"
                      onClick={openAddPartnerModal}
                      id="home-add-partner-btn"
                      className="gaming-btn flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2.5 font-['JetBrains_Mono'] text-xs font-bold text-slate-200 hover:border-amber-400/50 hover:text-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Plus size={14} />
                      <span>Autre partenaire</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {officialLicensePartners.length === 0 && customHomePartners.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/15 bg-[#12151E]/60 p-8 text-center space-y-3">
                <Award size={30} className="mx-auto text-amber-400/70" />
                <p className="font-['Orbitron'] text-sm font-bold text-white">
                  Partenaires officiels en cours de synchronisation
                </p>
                <p className="font-['Chakra_Petch'] text-xs text-[#7C8798] max-w-md mx-auto">
                  Les logos des partenaires officiels présents sur les licences des joueurs apparaîtront ici automatiquement.
                </p>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={openLicensePartnersModal}
                    className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 font-['JetBrains_Mono'] text-xs font-bold text-black hover:bg-amber-400 transition cursor-pointer"
                  >
                    <Plus size={14} />
                    <span>Configurer les partenaires officiels</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
                {officialLicensePartners.map((partner) => {
                  const displayName = formatOfficialPartnerName(
                    partner.name,
                    partner.slotIndex
                  );
                  return (
                    <div
                      key={`official-license-partner-${partner.slotIndex}`}
                      className="group relative rounded-xl border border-amber-400/25 bg-[#151B29] p-3 flex flex-col items-center text-center transition-all duration-200 hover:-translate-y-0.5 hover:border-amber-400/70 hover:shadow-[0_10px_22px_rgba(245,158,11,0.14)]"
                    >
                      <OfficialPartnerLogoFrame
                        logoUrl={partner.logoUrl}
                        displayName={displayName}
                        className="w-16 h-16 sm:w-20 sm:h-20 p-2 shrink-0"
                      />

                      <h3 className="mt-2.5 font-['Orbitron'] text-xs font-bold text-white tracking-wide line-clamp-1">
                        {displayName}
                      </h3>

                      <p className="mt-0.5 font-['JetBrains_Mono'] text-[10px] text-amber-300/90 line-clamp-1">
                        Officiel · Licences
                      </p>
                    </div>
                  );
                })}

                {partners.map((partner, pIdx) => {
                  if (!partner?.logo || partner.logo.includes("images.unsplash.com")) {
                    return null;
                  }
                  const partnerUrl = normalizeExternalUrl(partner.websiteUrl);
                  return (
                    <div
                      key={partner.id || `${partner.name}-${pIdx}`}
                      className="group relative rounded-xl border border-white/10 bg-[#141824] p-3 flex flex-col items-center text-center transition-all duration-200 hover:-translate-y-0.5 hover:border-amber-400/50 card-gaming-interactive"
                    >
                      {isAdmin && (
                        <div className="absolute top-1.5 right-1.5 flex items-center gap-1 z-10 opacity-90 group-hover:opacity-100">
                          <button
                            type="button"
                            onClick={() => openEditPartnerModal(partner, pIdx)}
                            title="Modifier ce partenaire"
                            className="p-1 rounded-md bg-[#0B0E17]/90 border border-white/15 text-[#3E9BFF] hover:bg-[#3E9BFF] hover:text-white transition cursor-pointer"
                          >
                            <Edit3 size={11} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setPartnerToDeleteIdx(pIdx)}
                            title="Supprimer ce partenaire"
                            className="p-1 rounded-md bg-[#0B0E17]/90 border border-white/15 text-red-400 hover:bg-red-500 hover:text-white transition cursor-pointer"
                          >
                            <Trash2 size={11} />
                          </button>
                        </div>
                      )}

                      <OfficialPartnerLogoFrame
                        logoUrl={partner.logo}
                        displayName={partner.name}
                        className="w-16 h-16 sm:w-20 sm:h-20 p-2 shrink-0"
                      />

                      <span className="mt-2.5 font-['Orbitron'] text-xs font-bold text-white line-clamp-1">
                        {partner.name}
                      </span>

                      {partner.category && (
                        <span className="text-[10px] font-['JetBrains_Mono'] text-amber-300/90 line-clamp-1 mt-0.5">
                          {partner.category}
                        </span>
                      )}

                      {partnerUrl && (
                        <a
                          href={partnerUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-['JetBrains_Mono'] text-[#3E9BFF] hover:text-white transition"
                        >
                          <Globe size={10} />
                          <span>Visiter</span>
                        </a>
                      )}
                    </div>
                  );
                })}

                {isAdmin && (
                  <button
                    type="button"
                    onClick={openAddPartnerModal}
                    id="home-grid-add-partner-btn"
                    className="rounded-xl border border-dashed border-amber-400/35 bg-amber-500/[0.04] p-3 flex flex-col items-center justify-center text-center min-h-[132px] text-amber-300 hover:border-amber-400 hover:bg-amber-500/10 transition cursor-pointer"
                  >
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-amber-400/40 bg-amber-500/15 mb-2">
                      <Plus size={18} />
                    </div>
                    <span className="font-['JetBrains_Mono'] text-[11px] font-bold">
                      Ajouter un partenaire
                    </span>
                  </button>
                )}
              </div>
            )}
          </div>
        </ScrollReveal>
      </section>

      {/* Stats Counter Bar */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        {homeContent.stats?.map((stat, idx) => (
          <ScrollReveal key={idx} delay={idx * 80} direction="up">
            <div
              onMouseEnter={() => sfx.playHover()}
              className="group relative overflow-hidden rounded-xl border border-white/10 bg-[#0E121B] p-4 sm:p-5 transition-all duration-300 hover:border-[#3E9BFF]/60 hover:bg-[#121723] hover:-translate-y-1 hover:shadow-[0_8px_25px_rgba(62,155,255,0.2)] hud-box h-full flex flex-col justify-between"
            >
              <div className="font-['Orbitron'] text-2xl sm:text-3xl font-black text-white group-hover:text-[#3E9BFF] transition-colors tabular-nums">
                <AnimatedCounter value={stat.value} />
              </div>
              <div className="font-['JetBrains_Mono'] text-xs font-bold text-[#FF4438] mt-1">
                {stat.label}
              </div>
              <div className="text-[11px] text-[#7C8798] mt-0.5 font-['Chakra_Petch']">
                {stat.desc}
              </div>
            </div>
          </ScrollReveal>
        ))}
      </section>

      {/* ========================================================= */}
      {/* SECTION : NOS PLATEFORMES (FACEBOOK • INSTAGRAM • TIKTOK) */}
      {/* ========================================================= */}
      <section id="home-platforms-section">
        <ScrollReveal direction="up" delay={100}>
          <div className="rounded-2xl border border-white/10 bg-[#0E121B] p-6 sm:p-8 space-y-6 hud-box">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/10 pb-5">
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-2 font-['JetBrains_Mono'] text-xs text-[#3E9BFF] font-bold">
                  <Share2 size={16} />
                  <span>NOS PLATEFORMES</span>
                </div>
                <h2 className="font-['Orbitron'] text-xl sm:text-2xl font-bold text-white">
                  Rejoignez la communauté HOUSE GAME en ligne
                </h2>
                <p className="font-['Chakra_Petch'] text-xs sm:text-sm text-[#7C8798]">
                  Suivez nos lives, arrivages consoles, temps forts e-sport et contenus exclusifs sur nos réseaux officiels.
                </p>
              </div>

              {isAdmin && (
                <button
                  onClick={openSocialLinksModal}
                  id="home-edit-socials-btn"
                  className="gaming-btn flex items-center gap-2 rounded-xl border border-[#3E9BFF]/50 bg-[#3E9BFF]/15 px-4 py-2.5 font-['JetBrains_Mono'] text-xs font-bold text-[#3E9BFF] hover:bg-[#3E9BFF] hover:text-white transition cursor-pointer shrink-0"
                >
                  <LinkIcon size={14} />
                  <span>Configurer nos plateformes</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {platformCards.map((plat) => {
                const Icon = plat.icon;
                const hasLink = Boolean(plat.url);

                const cardInner = (
                  <div
                    className={`relative h-full overflow-hidden rounded-xl border ${plat.accentBorder} bg-gradient-to-br ${plat.accentBg} bg-[#141824] p-5 flex flex-col justify-between gap-4 transition-all duration-300 ${
                      hasLink ? "hover:-translate-y-1 hover:shadow-xl cursor-pointer" : ""
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className={`flex h-12 w-12 items-center justify-center rounded-xl border ${plat.iconWrap}`}>
                        <Icon className="w-6 h-6" />
                      </div>
                      {hasLink ? (
                        <span className={`inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 font-['JetBrains_Mono'] text-[10px] font-bold ${plat.badgeText}`}>
                          <span>Actif</span>
                          <ExternalLink size={11} />
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-full border border-white/10 bg-white/5 px-2.5 py-1 font-['JetBrains_Mono'] text-[10px] text-[#7C8798]">
                          À configurer
                        </span>
                      )}
                    </div>

                    <div className="space-y-1">
                      <h3 className="font-['Orbitron'] text-base font-bold text-white">
                        {plat.name}
                      </h3>
                      <p className={`font-['JetBrains_Mono'] text-[11px] font-bold ${plat.badgeText}`}>
                        {plat.handle}
                      </p>
                      <p className="font-['Chakra_Petch'] text-xs text-[#A0AEC0] leading-relaxed pt-1">
                        {plat.desc}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-white/10 flex items-center justify-between font-['JetBrains_Mono'] text-xs font-bold">
                      {hasLink ? (
                        <>
                          <span className="text-white">{plat.ctaLabel}</span>
                          <ArrowRight size={14} className={plat.badgeText} />
                        </>
                      ) : isAdmin ? (
                        <button
                          type="button"
                          onClick={openSocialLinksModal}
                          className="w-full flex items-center justify-between text-amber-300 hover:text-amber-200 transition cursor-pointer"
                        >
                          <span>Ajouter le lien {plat.name}</span>
                          <Plus size={14} />
                        </button>
                      ) : (
                        <span className="text-[#7C8798] font-normal text-[11px]">
                          Lien officiel bientôt disponible
                        </span>
                      )}
                    </div>
                  </div>
                );

                return hasLink ? (
                  <a
                    key={plat.id}
                    href={plat.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    id={`home-social-link-${plat.id}`}
                    className="block h-full"
                  >
                    {cardInner}
                  </a>
                ) : (
                  <div key={plat.id} id={`home-social-card-${plat.id}`} className="h-full">
                    {cardInner}
                  </div>
                );
              })}
            </div>
          </div>
        </ScrollReveal>
      </section>

      {/* ========================================================= */}
      {/* MODAL 1 : LIGHTBOX PLEIN ÉCRAN POUR LA BANNIÈRE VIDÉO */}
      {/* ========================================================= */}
      {isLightboxOpen && parsedBannerVideo && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-3 sm:p-6 backdrop-blur-md animate-fadeIn"
          onClick={() => setIsLightboxOpen(false)}
        >
          <div
            className="relative max-w-5xl w-full max-h-[95vh] overflow-hidden rounded-2xl border border-white/20 bg-[#0B0E17] p-2 sm:p-4 shadow-2xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3 mb-3 px-2">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-[#3E9BFF] animate-pulse" />
                <h3 className="font-['Orbitron'] text-sm sm:text-base font-bold text-white">
                  BANNIÈRE VIDÉO OFFICIELLE HOUSE GAME
                </h3>
              </div>
              <button
                onClick={() => setIsLightboxOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white transition"
              >
                <X size={20} />
              </button>
            </div>

            <div className="flex-1 overflow-hidden flex items-center justify-center bg-black rounded-xl aspect-video max-h-[75vh]">
              {parsedBannerVideo.kind === "iframe" ? (
                <iframe
                  src={parsedBannerVideo.embedUrl.replace("mute=1", "mute=0").replace("muted=1", "muted=0")}
                  title="Bannière vidéo HOUSE GAME"
                  allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
                  allowFullScreen
                  className="w-full h-full border-0"
                />
              ) : (
                <video
                  src={parsedBannerVideo.videoUrl}
                  controls
                  autoPlay
                  loop
                  playsInline
                  className="max-h-[75vh] w-full h-full object-contain rounded-lg"
                />
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 px-2 text-xs">
              <div className="text-slate-400 font-['Chakra_Petch']">
                House Game • Hub Gaming &amp; Esport Officiel
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={parsedBannerVideo.originalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/5 px-3 py-1.5 font-['JetBrains_Mono'] text-white hover:bg-white/10 transition"
                >
                  <ExternalLink size={13} />
                  <span>Ouvrir dans un onglet</span>
                </a>
                <button
                  onClick={() => setIsLightboxOpen(false)}
                  className="rounded-lg bg-[#3E9BFF] px-4 py-1.5 font-['JetBrains_Mono'] font-bold text-white hover:bg-[#3282db] transition"
                >
                  Fermer
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 2 : AJOUTER / MODIFIER LA BANNIÈRE VIDÉO & BDD */}
      {/* ========================================================= */}
      {isBannerModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm animate-fadeIn"
          onClick={() => {
            if (!isSavingCloud && !isUploading) setIsBannerModalOpen(false);
          }}
        >
          <div
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl border border-amber-500/40 bg-[#12151E] p-6 shadow-2xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2.5 text-amber-400 font-bold font-['Orbitron'] text-sm">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500/20 text-amber-400">
                  <Video size={16} />
                </div>
                <div>
                  <span className="block text-white font-bold">BANNIÈRE VIDÉO D&apos;ACCUEIL</span>
                  <span className="text-[10px] text-amber-300/80 font-['JetBrains_Mono'] tracking-normal">
                    IMPORT VIDÉO OU LIEN DIRECT SYNCHRONISÉ
                  </span>
                </div>
              </div>
              <button
                disabled={isSavingCloud || isUploading}
                onClick={() => setIsBannerModalOpen(false)}
                className="text-slate-400 hover:text-white disabled:opacity-40 transition"
              >
                <X size={20} />
              </button>
            </div>

            {syncSuccess && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/20 p-3 text-xs text-emerald-200 font-['JetBrains_Mono'] animate-fadeIn">
                <CheckCircle2 size={16} className="text-emerald-400 flex-shrink-0" />
                <span>Bannière vidéo enregistrée avec succès !</span>
              </div>
            )}

            {syncError && (
              <div className="flex items-center gap-2 rounded-xl border border-red-500/40 bg-red-500/20 p-3 text-xs text-red-200 font-['JetBrains_Mono'] animate-fadeIn">
                <X size={16} className="text-red-400 flex-shrink-0" />
                <span>{syncError}</span>
              </div>
            )}

            <div className="space-y-1.5 font-['JetBrains_Mono'] text-xs">
              <label className="block text-slate-300 font-bold text-[11px]">
                Aperçu actuel :
              </label>
              <div className="relative overflow-hidden rounded-xl border border-white/10 bg-black/70 aspect-video flex items-center justify-center">
                {parsedBannerVideo ? (
                  parsedBannerVideo.kind === "iframe" ? (
                    <iframe
                      src={parsedBannerVideo.embedUrl}
                      title="Aperçu vidéo"
                      allow="autoplay; encrypted-media; fullscreen"
                      className="w-full h-full border-0"
                    />
                  ) : (
                    <video
                      src={parsedBannerVideo.videoUrl}
                      controls
                      muted
                      playsInline
                      className="w-full h-full object-contain"
                    />
                  )
                ) : (
                  <div className="flex flex-col items-center gap-2 text-slate-400 p-4 text-center">
                    <Film size={28} className="text-[#3E9BFF]/80" />
                    <span className="text-[11px]">Aucune vidéo ajoutée pour le moment</span>
                  </div>
                )}

                {(isSavingCloud || isUploading) && (
                  <div className="absolute inset-0 bg-black/80 backdrop-blur-xs flex flex-col items-center justify-center gap-2 z-10 text-white font-['JetBrains_Mono'] text-xs">
                    <Loader2 size={24} className="animate-spin text-amber-400" />
                    <span>{isUploading ? "Téléversement de la vidéo en cours..." : "Synchronisation en cours..."}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-4 font-['JetBrains_Mono'] text-xs">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDropVideo}
                className={`rounded-xl border transition-all p-4 space-y-3 ${
                  isDragging
                    ? "border-[#3E9BFF] bg-[#3E9BFF]/15 ring-2 ring-[#3E9BFF]/30"
                    : "border-white/10 bg-[#0E1119]"
                }`}
              >
                <div className="flex items-center justify-between">
                  <label className="text-slate-300 font-bold flex items-center gap-2">
                    <Film size={14} className="text-[#3E9BFF]" />
                    <span>OPTION 1 : Importer une vidéo (appareil)</span>
                  </label>
                  <span className="text-[10px] text-slate-400">MP4, WebM, MOV • max 60 Mo</span>
                </div>

                <input
                  type="file"
                  ref={videoFileInputRef}
                  accept="video/mp4,video/webm,video/quicktime,video/x-m4v,video/*"
                  onChange={handleVideoFileUpload}
                  className="hidden"
                />

                <button
                  type="button"
                  disabled={isUploading || isSavingCloud}
                  onClick={() => videoFileInputRef.current?.click()}
                  className="w-full flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#3E9BFF]/40 bg-[#3E9BFF]/10 py-5 px-4 text-[#3E9BFF] hover:bg-[#3E9BFF]/20 hover:border-[#3E9BFF] transition cursor-pointer disabled:opacity-50"
                >
                  {isUploading ? (
                    <>
                      <Loader2 size={22} className="animate-spin text-[#3E9BFF]" />
                      <span className="font-bold">Envoi de la vidéo en cours...</span>
                    </>
                  ) : (
                    <>
                      <Upload size={22} className="text-[#3E9BFF]" />
                      <span className="font-bold text-white">
                        Glissez une vidéo ici ou cliquez pour sélectionner
                      </span>
                    </>
                  )}
                </button>
              </div>

              <form onSubmit={handleSaveVideoUrl} className="rounded-xl border border-white/10 bg-[#0E1119] p-4 space-y-3">
                <label className="block text-slate-300 font-bold">
                  OPTION 2 : Ou coller un lien vidéo (MP4 direct, YouTube ou Vimeo)
                </label>
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={customBannerVideoUrl}
                    onChange={(e) => setCustomBannerVideoUrl(e.target.value)}
                    placeholder="https://www.youtube.com/watch?v=... ou https://.../video.mp4"
                    disabled={isSavingCloud || isUploading}
                    className="flex-1 rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-white placeholder-slate-500 focus:border-[#3E9BFF] focus:outline-none disabled:opacity-50"
                  />
                  <button
                    type="submit"
                    disabled={!customBannerVideoUrl.trim() || isSavingCloud || isUploading}
                    className="rounded-lg bg-[#3E9BFF] px-4 py-2 font-bold text-white hover:bg-[#3282db] transition disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5"
                  >
                    {isSavingCloud ? <Loader2 size={13} className="animate-spin" /> : <Database size={13} />}
                    <span>Appliquer</span>
                  </button>
                </div>
              </form>

              <div className="pt-3 flex flex-wrap items-center justify-between gap-3 border-t border-white/10">
                {parsedBannerVideo ? (
                  <button
                    type="button"
                    disabled={isSavingCloud || isUploading}
                    onClick={handleRemoveBannerVideo}
                    className="flex items-center gap-1.5 text-xs text-rose-400 hover:text-rose-300 transition cursor-pointer disabled:opacity-40"
                  >
                    <Trash2 size={13} />
                    <span>Retirer la vidéo actuelle</span>
                  </button>
                ) : (
                  <span className="text-[11px] text-slate-500">
                    Lecture automatique en boucle (muette par défaut)
                  </span>
                )}

                <button
                  type="button"
                  disabled={isSavingCloud || isUploading}
                  onClick={() => setIsBannerModalOpen(false)}
                  className="rounded-lg border border-white/15 px-4 py-1.5 text-slate-300 hover:text-white hover:bg-white/5 transition cursor-pointer"
                >
                  Fermer
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 3 : AJOUTER / MODIFIER UN PARTENAIRE */}
      {/* ========================================================= */}
      {isPartnerModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm animate-fadeIn"
          onClick={() => {
            if (!partnerSaving) setIsPartnerModalOpen(false);
          }}
        >
          <div
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-amber-500/40 bg-[#12151E] p-6 shadow-2xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <Award size={18} className="text-amber-400" />
                <h3 className="font-['Orbitron'] text-sm sm:text-base font-bold text-white">
                  {editingPartnerIdx !== null ? "MODIFIER LE PARTENAIRE" : "AJOUTER UN PARTENAIRE"}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsPartnerModalOpen(false)}
                className="text-slate-400 hover:text-white transition"
              >
                <X size={20} />
              </button>
            </div>

            {partnerError && (
              <div className="rounded-lg border border-red-500/40 bg-red-500/15 p-3 font-['JetBrains_Mono'] text-xs text-red-200">
                {partnerError}
              </div>
            )}

            <form onSubmit={handleSavePartner} className="space-y-4 font-['JetBrains_Mono'] text-xs">
              <div>
                <label className="block text-[#A0AEC0] mb-1">Nom du partenaire * :</label>
                <input
                  type="text"
                  value={partnerForm.name}
                  onChange={(e) => setPartnerForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Ex: Sony PlayStation, Red Bull, MTN Cameroon..."
                  className="w-full rounded-lg border border-white/15 bg-[#141824] px-3 py-2.5 text-white focus:border-amber-400 focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="block text-[#A0AEC0] mb-1">Logo du partenaire * :</label>
                <div className="flex items-center gap-3">
                  <div className="w-16 h-16 rounded-xl bg-[#141824] border border-white/20 p-1.5 flex items-center justify-center shrink-0 overflow-hidden">
                    {partnerForm.logo ? (
                      <OfficialPartnerLogoFrame
                        logoUrl={partnerForm.logo}
                        displayName={partnerForm.name || "Aperçu"}
                        className="w-full h-full p-0.5 border-0 bg-transparent"
                      />
                    ) : (
                      <ImageIcon size={22} className="text-slate-400" />
                    )}
                  </div>
                  <div className="flex-1 space-y-2">
                    <input
                      ref={partnerLogoInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      onChange={handlePartnerLogoUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => partnerLogoInputRef.current?.click()}
                      className="w-full flex items-center justify-center gap-2 rounded-lg border border-amber-400/50 bg-amber-500/15 px-3 py-2 text-amber-300 font-bold hover:bg-amber-500/25 transition cursor-pointer"
                    >
                      <Upload size={14} />
                      <span>Importer le logo (PNG / SVG / JPG)</span>
                    </button>
                    <input
                      type="text"
                      value={partnerForm.logo}
                      onChange={(e) => setPartnerForm((p) => ({ ...p, logo: e.target.value }))}
                      placeholder="Ou coller l'URL du logo..."
                      className="w-full rounded-lg border border-white/15 bg-[#141824] px-3 py-2 text-white focus:border-amber-400 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#A0AEC0] mb-1">Catégorie (optionnel) :</label>
                  <input
                    type="text"
                    value={partnerForm.category || ""}
                    onChange={(e) => setPartnerForm((p) => ({ ...p, category: e.target.value }))}
                    placeholder="Ex: Sponsor Officiel"
                    className="w-full rounded-lg border border-white/15 bg-[#141824] px-3 py-2 text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[#A0AEC0] mb-1">Lien site web (optionnel) :</label>
                  <input
                    type="text"
                    value={partnerForm.websiteUrl || ""}
                    onChange={(e) => setPartnerForm((p) => ({ ...p, websiteUrl: e.target.value }))}
                    placeholder="https://..."
                    className="w-full rounded-lg border border-white/15 bg-[#141824] px-3 py-2 text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[#A0AEC0] mb-1">Description courte (optionnel) :</label>
                <input
                  type="text"
                  value={partnerForm.tagline || ""}
                  onChange={(e) => setPartnerForm((p) => ({ ...p, tagline: e.target.value }))}
                  placeholder="Ex: Fournisseur officiel de consoles et périphériques"
                  className="w-full rounded-lg border border-white/15 bg-[#141824] px-3 py-2 text-white focus:border-amber-400 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setIsPartnerModalOpen(false)}
                  className="rounded-lg px-4 py-2 text-[#7C8798] hover:text-white"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={partnerSaving}
                  className="flex items-center gap-2 rounded-lg bg-amber-500 px-5 py-2.5 font-bold text-black hover:bg-amber-400 transition disabled:opacity-50 cursor-pointer"
                >
                  {partnerSaving && <Loader2 size={14} className="animate-spin" />}
                  <span>{editingPartnerIdx !== null ? "Mettre à jour" : "Ajouter"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 4 : CONFIRMATION SUPPRESSION PARTENAIRE */}
      {/* ========================================================= */}
      {partnerToDeleteIdx !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => setPartnerToDeleteIdx(null)}
        >
          <div
            className="w-full max-w-sm rounded-xl border border-red-500/30 bg-[#12151E] p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-['Orbitron'] text-base font-bold text-white">
              SUPPRIMER CE PARTENAIRE ?
            </h3>
            <p className="font-['Chakra_Petch'] text-xs text-[#A0AEC0]">
              Retirer <strong className="text-white">"{partners[partnerToDeleteIdx]?.name}"</strong> de la liste des partenaires sur la page d'accueil ?
            </p>
            <div className="flex justify-end gap-3 font-['JetBrains_Mono'] text-xs font-bold">
              <button
                type="button"
                onClick={() => setPartnerToDeleteIdx(null)}
                className="rounded-lg px-4 py-2 text-[#7C8798] hover:text-white"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleConfirmDeletePartner}
                className="rounded-lg bg-red-600 px-4 py-2 text-white hover:bg-red-500 transition cursor-pointer"
              >
                Supprimer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 5 : CONFIGURER NOS PLATEFORMES SOCIALES */}
      {/* ========================================================= */}
      {isSocialModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm animate-fadeIn"
          onClick={() => {
            if (!socialSaving) setIsSocialModalOpen(false);
          }}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-[#3E9BFF]/40 bg-[#12151E] p-6 shadow-2xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <Share2 size={18} className="text-[#3E9BFF]" />
                <h3 className="font-['Orbitron'] text-sm sm:text-base font-bold text-white">
                  CONFIGURER NOS PLATEFORMES
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsSocialModalOpen(false)}
                className="text-slate-400 hover:text-white transition"
              >
                <X size={20} />
              </button>
            </div>

            {socialSavedMsg && (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/20 p-3 font-['JetBrains_Mono'] text-xs text-emerald-200">
                <CheckCircle2 size={15} className="text-emerald-400" />
                <span>Liens enregistrés et publiés avec succès !</span>
              </div>
            )}

            <form onSubmit={handleSaveSocialLinks} className="space-y-4 font-['JetBrains_Mono'] text-xs">
              <div>
                <label className="flex items-center gap-2 text-[#4A9EFF] font-bold mb-1.5">
                  <FacebookIcon className="w-4 h-4" />
                  <span>Lien Facebook :</span>
                </label>
                <input
                  type="text"
                  value={socialForm.facebook || ""}
                  onChange={(e) => setSocialForm((s) => ({ ...s, facebook: e.target.value }))}
                  placeholder="https://www.facebook.com/votrepage"
                  className="w-full rounded-lg border border-white/15 bg-[#141824] px-3 py-2.5 text-white focus:border-[#3E9BFF] focus:outline-none"
                />
              </div>

              <div>
                <label className="flex items-center gap-2 text-pink-400 font-bold mb-1.5">
                  <InstagramIcon className="w-4 h-4" />
                  <span>Lien Instagram :</span>
                </label>
                <input
                  type="text"
                  value={socialForm.instagram || ""}
                  onChange={(e) => setSocialForm((s) => ({ ...s, instagram: e.target.value }))}
                  placeholder="https://www.instagram.com/votrecompte"
                  className="w-full rounded-lg border border-white/15 bg-[#141824] px-3 py-2.5 text-white focus:border-pink-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="flex items-center gap-2 text-cyan-300 font-bold mb-1.5">
                  <TikTokIcon className="w-4 h-4" />
                  <span>Lien TikTok :</span>
                </label>
                <input
                  type="text"
                  value={socialForm.tiktok || ""}
                  onChange={(e) => setSocialForm((s) => ({ ...s, tiktok: e.target.value }))}
                  placeholder="https://www.tiktok.com/@votrecompte"
                  className="w-full rounded-lg border border-white/15 bg-[#141824] px-3 py-2.5 text-white focus:border-cyan-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="flex items-center gap-2 text-red-400 font-bold mb-1.5">
                  <YouTubeIcon className="w-4 h-4" />
                  <span>Lien YouTube :</span>
                </label>
                <input
                  type="text"
                  value={socialForm.youtube || ""}
                  onChange={(e) => setSocialForm((s) => ({ ...s, youtube: e.target.value }))}
                  placeholder="https://www.youtube.com/@votrechaine"
                  className="w-full rounded-lg border border-white/15 bg-[#141824] px-3 py-2.5 text-white focus:border-red-500 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setIsSocialModalOpen(false)}
                  className="rounded-lg px-4 py-2 text-[#7C8798] hover:text-white"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={socialSaving}
                  className="flex items-center gap-2 rounded-lg bg-[#3E9BFF] px-5 py-2.5 font-bold text-white hover:bg-[#3282db] transition disabled:opacity-50 cursor-pointer"
                >
                  {socialSaving && <Loader2 size={14} className="animate-spin" />}
                  <span>Enregistrer les liens</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 6 : GÉRER LES 3 PARTENAIRES OFFICIELS DES LICENCES   */}
      {/* ========================================================= */}
      {isLicensePartnersModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm animate-fadeIn overflow-y-auto"
          onClick={() => {
            if (!licensePartnersSaving) setIsLicensePartnersModalOpen(false);
          }}
        >
          <div
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-amber-400/40 bg-[#12151E] p-6 shadow-2xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2.5">
                <Award size={18} className="text-amber-400" />
                <div>
                  <h3 className="font-['Orbitron'] text-sm sm:text-base font-bold text-white">
                    PARTENAIRES OFFICIELS (ACCUEIL & LICENCES)
                  </h3>
                  <p className="font-['Chakra_Petch'] text-xs text-slate-400">
                    Synchronisés automatiquement entre la page d'accueil et toutes les cartes de licences des joueurs.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={licensePartnersSaving}
                onClick={() => setIsLicensePartnersModalOpen(false)}
                className="text-slate-400 hover:text-white transition"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveLicensePartners} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                {([0, 1, 2] as const).map((idx) => {
                  const slot = modalLicensePartners[idx];
                  return (
                    <div
                      key={idx}
                      className="rounded-xl border border-white/10 bg-[#161B26] p-3.5 space-y-3 flex flex-col justify-between"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-['Orbitron'] text-xs font-bold text-amber-300">
                          PARTENAIRE {idx + 1}
                        </span>
                        {slot.logoUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              setModalLicensePartners((prev) => {
                                const next: [
                                  EsportPartnerLogo,
                                  EsportPartnerLogo,
                                  EsportPartnerLogo
                                ] = [{ ...prev[0] }, { ...prev[1] }, { ...prev[2] }];
                                next[idx] = { name: "", logoUrl: "" };
                                return next;
                              })
                            }
                            className="text-[10px] font-['JetBrains_Mono'] text-rose-400 hover:text-rose-300 cursor-pointer"
                          >
                            Retirer
                          </button>
                        )}
                      </div>

                      <div className="h-24 rounded-lg border border-dashed border-white/20 bg-[#0F131C] flex items-center justify-center overflow-hidden p-2">
                        {slot.logoUrl ? (
                          <OfficialPartnerLogoFrame
                            logoUrl={slot.logoUrl}
                            displayName={slot.name || `Partenaire ${idx + 1}`}
                            className="w-full h-full p-1 border-0 bg-transparent"
                          />
                        ) : (
                          <span className="font-['JetBrains_Mono'] text-[10px] text-slate-500 text-center">
                            Aucun logo
                          </span>
                        )}
                      </div>

                      <input
                        ref={licensePartnerFileRefs[idx]}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleUploadLicensePartnerLogo(idx, e)}
                      />

                      <button
                        type="button"
                        disabled={uploadingLicensePartnerIdx === idx}
                        onClick={() => licensePartnerFileRefs[idx].current?.click()}
                        className="w-full flex items-center justify-center gap-1.5 rounded-lg bg-amber-500/20 border border-amber-400/40 hover:bg-amber-500 hover:text-black px-3 py-2 font-['JetBrains_Mono'] text-[11px] font-bold text-amber-300 transition cursor-pointer disabled:opacity-50"
                      >
                        <Upload size={12} />
                        <span>
                          {uploadingLicensePartnerIdx === idx
                            ? "Import..."
                            : slot.logoUrl
                            ? "Changer logo"
                            : "Importer logo"}
                        </span>
                      </button>

                      <input
                        type="text"
                        value={slot.name}
                        onChange={(e) =>
                          setModalLicensePartners((prev) => {
                            const next: [
                              EsportPartnerLogo,
                              EsportPartnerLogo,
                              EsportPartnerLogo
                            ] = [{ ...prev[0] }, { ...prev[1] }, { ...prev[2] }];
                            next[idx] = { ...next[idx], name: e.target.value };
                            return next;
                          })
                        }
                        placeholder={`Nom partenaire ${idx + 1}`}
                        className="w-full rounded-lg border border-white/10 bg-[#0F131C] px-2.5 py-2 font-['JetBrains_Mono'] text-xs text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
                      />
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-white/10 pt-4">
                <button
                  type="button"
                  disabled={licensePartnersSaving}
                  onClick={() => setIsLicensePartnersModalOpen(false)}
                  className="rounded-lg px-4 py-2 font-['JetBrains_Mono'] text-xs text-slate-400 hover:text-white"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={licensePartnersSaving}
                  className="flex items-center gap-2 rounded-lg bg-amber-500 px-5 py-2.5 font-['JetBrains_Mono'] text-xs font-bold text-black hover:bg-amber-400 transition disabled:opacity-50 cursor-pointer"
                >
                  {licensePartnersSaving && <Loader2 size={14} className="animate-spin" />}
                  <span>Enregistrer & Synchroniser</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

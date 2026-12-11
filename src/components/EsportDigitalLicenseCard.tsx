import React, { useEffect, useRef, useState } from "react";
import { EsportLicense } from "../types";
import {
  ShieldCheck,
  QrCode,
  Download,
  Award,
  CheckCircle2,
  AlertTriangle,
  Copy,
  Check,
  Gamepad2,
  Trash2,
  Edit3,
  Plus,
} from "lucide-react";
import {
  EsportPartnerLogo,
  generateSvgQrDataUri,
  processPartnerLogoNoWhiteBg,
} from "../services/esportService";

interface EsportDigitalLicenseCardProps {
  license: EsportLicense;
  showActions?: boolean;
  onVerifyClick?: () => void;
  customLogoUrl?: string;
  partnerLogos?: EsportPartnerLogo[];
  onManagePartners?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
}

const PartnerLogoTile: React.FC<{
  partner: EsportPartnerLogo;
  index: number;
}> = ({ partner, index }) => {
  const [fitMode, setFitMode] = useState<"cover" | "contain">("contain");
  const [hasError, setHasError] = useState(false);
  const [processedSrc, setProcessedSrc] = useState(partner.logoUrl);

  useEffect(() => {
    let cancelled = false;
    setHasError(false);
    setProcessedSrc(partner.logoUrl);
    if (partner.logoUrl) {
      processPartnerLogoNoWhiteBg(partner.logoUrl).then((res) => {
        if (!cancelled) {
          setProcessedSrc(res.src || partner.logoUrl);
        }
      });
    }
    return () => {
      cancelled = true;
    };
  }, [partner.logoUrl]);

  const handleLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    if (img.naturalWidth > 0 && img.naturalHeight > 0) {
      const ratio = img.naturalWidth / img.naturalHeight;
      // Wide logos fill the slot edge-to-edge; square/tall logos stay fully visible without cropping
      setFitMode(ratio >= 1.45 && ratio <= 3.6 ? "cover" : "contain");
    }
  };

  return (
    <div
      title={partner.name || `Partenaire ${index + 1}`}
      className="h-14 w-full rounded-xl border border-white/20 bg-gradient-to-br from-slate-200/20 via-slate-300/15 to-slate-200/20 backdrop-blur-sm shadow-[0_3px_12px_rgba(0,0,0,0.45)] overflow-hidden flex items-center justify-center"
    >
      {!hasError ? (
        <img
          src={processedSrc}
          alt={partner.name || `Logo partenaire ${index + 1}`}
          onLoad={handleLoad}
          onError={() => setHasError(true)}
          className={`block h-full w-full ${
            fitMode === "cover" ? "object-cover" : "object-contain p-0.5"
          } drop-shadow-[0_1px_5px_rgba(255,255,255,0.35)]`}
        />
      ) : (
        <span className="px-2 text-center font-['JetBrains_Mono'] text-[10px] font-bold text-slate-100 truncate">
          {partner.name || `Partenaire ${index + 1}`}
        </span>
      )}
    </div>
  );
};

export const EsportDigitalLicenseCard: React.FC<EsportDigitalLicenseCardProps> = ({
  license,
  showActions = true,
  onVerifyClick,
  customLogoUrl,
  partnerLogos,
  onManagePartners,
  onEdit,
  onDelete,
}) => {
  const [copied, setCopied] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);

  const qrUri = license.qrCodeData.startsWith("data:")
    ? license.qrCodeData
    : generateSvgQrDataUri(license.qrCodeData || license.id);

  const normalizedPartners: EsportPartnerLogo[] = [0, 1, 2].map((i) => ({
    name: partnerLogos?.[i]?.name || "",
    logoUrl: partnerLogos?.[i]?.logoUrl || "",
  }));
  const activePartners = normalizedPartners.filter((p) => Boolean(p.logoUrl && p.logoUrl.trim()));
  const hasAnyPartner = activePartners.length > 0;

  const categoryEntries: [string, number][] = (() => {
    const raw =
      license.categoryPoints && typeof license.categoryPoints === "object"
        ? Object.entries(license.categoryPoints).filter(([cat]) => Boolean(cat && cat.trim()))
        : [];
    if (raw.length > 0) {
      return raw.sort((a, b) => (Number(b[1]) || 0) - (Number(a[1]) || 0));
    }
    const fallbackCat =
      (Array.isArray(license.gameSpecialties) && license.gameSpecialties[0]) ||
      "Catégorie Principale";
    return [[fallbackCat, Number(license.totalPoints) || 0]];
  })();

  const computedTotalPoints = categoryEntries.reduce(
    (sum, [, pts]) => sum + (Number(pts) || 0),
    0
  );

  const extraSpecialties = (Array.isArray(license.gameSpecialties) ? license.gameSpecialties : []).filter(
    (spec) =>
      !categoryEntries.some(([cat]) => cat.trim().toLowerCase() === spec.trim().toLowerCase())
  );

  const handleCopyId = () => {
    navigator.clipboard.writeText(license.id);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const loadImageForCanvas = (src: string): Promise<HTMLImageElement | null> =>
    new Promise((resolve) => {
      if (!src) {
        resolve(null);
        return;
      }
      const img = new Image();
      if (!src.startsWith("data:")) {
        img.crossOrigin = "anonymous";
      }
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });

  const handleDownloadImage = async () => {
    if (!cardRef.current) return;
    setIsExporting(true);

    try {
      const width = 660;
      const height = 450;
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");

      if (!ctx) {
        setIsExporting(false);
        return;
      }

      // Draw background cyberpunk gradient
      const bgGrad = ctx.createLinearGradient(0, 0, width, height);
      bgGrad.addColorStop(0, "#080B11");
      bgGrad.addColorStop(0.5, "#0E1422");
      bgGrad.addColorStop(1, "#070A0F");
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // Border with neon accent
      ctx.lineWidth = 3;
      const borderGrad = ctx.createLinearGradient(0, 0, width, 0);
      borderGrad.addColorStop(0, "#00FF88");
      borderGrad.addColorStop(0.5, "#3E9BFF");
      borderGrad.addColorStop(1, "#FF007A");
      ctx.strokeStyle = borderGrad;
      ctx.strokeRect(4, 4, width - 8, height - 8);

      // Top Header + Custom Logo
      let titleX = 30;
      if (customLogoUrl) {
        const brandImg = await loadImageForCanvas(customLogoUrl);
        if (brandImg && brandImg.width > 0 && brandImg.height > 0) {
          ctx.fillStyle = "rgba(0,0,0,0.65)";
          ctx.fillRect(28, 22, 48, 48);
          const pad = 4;
          const scale = Math.min((48 - pad * 2) / brandImg.width, (48 - pad * 2) / brandImg.height);
          const dw = brandImg.width * scale;
          const dh = brandImg.height * scale;
          ctx.drawImage(brandImg, 28 + (48 - dw) / 2, 22 + (48 - dh) / 2, dw, dh);
          titleX = 88;
        }
      }

      ctx.fillStyle = "#00FF88";
      ctx.font = "bold 14px Orbitron, sans-serif";
      ctx.fillText("HOUSE GAME ESPORT • LICENCE OFFICIELLE", titleX, 46);

      // Status
      ctx.fillStyle = license.status === "Active" ? "#10B981" : "#F59E0B";
      ctx.font = "bold 12px sans-serif";
      ctx.fillText(`STATUT : ${(license.status || "ACTIVE").toUpperCase()}`, width - 175, 46);

      // GamerTag & Full Name
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "bold 26px Orbitron, sans-serif";
      ctx.fillText(license.gamerTag, 30, 108);

      ctx.fillStyle = "#A0AEC0";
      ctx.font = "14px sans-serif";
      ctx.fillText(`Nom : ${license.fullName}  •  Rang : ${license.rankLevel}`, 30, 136);

      const categoryPtsSummary = categoryEntries
        .map(([cat, pts]) => `${cat} : ${pts} pts`)
        .join("  |  ");
      ctx.fillStyle = "#00FF88";
      ctx.font = "bold 14px sans-serif";
      ctx.fillText(`Catégorie(s) : ${categoryPtsSummary}`, 30, 164);

      // License Number
      ctx.fillStyle = "#3E9BFF";
      ctx.font = "bold 16px monospace";
      ctx.fillText(`N° LICENCE : ${license.id}`, 30, 204);

      // Validity
      ctx.fillStyle = "#718096";
      ctx.font = "12px sans-serif";
      ctx.fillText(`Émise le : ${license.issuedAt}  •  Expire le : ${license.expiresAt}`, 30, 232);

      // Partner logos strip on exported PNG (full-bleed, zero white margin)
      if (hasAnyPartner) {
        ctx.fillStyle = "#94A3B8";
        ctx.font = "bold 10px monospace";
        ctx.fillText("PARTENAIRES OFFICIELS :", 30, 282);

        const loadedImgs = await Promise.all(
          activePartners.slice(0, 3).map((p) => loadImageForCanvas(p.logoUrl))
        );
        let xCursor = 30;
        const boxW = 136;
        const boxH = 56;
        const boxY = 296;
        const radius = 10;
        loadedImgs.forEach((img, idx) => {
          ctx.save();
          ctx.beginPath();
          if (typeof ctx.roundRect === "function") {
            ctx.roundRect(xCursor, boxY, boxW, boxH, radius);
          } else {
            ctx.rect(xCursor, boxY, boxW, boxH);
          }
          ctx.clip();

          // Subtle neutral frosted backdrop so dark or light transparent logos are always legible without white borders
          ctx.fillStyle = "rgba(226, 232, 240, 0.16)";
          ctx.fillRect(xCursor, boxY, boxW, boxH);

          if (img && img.width > 0 && img.height > 0) {
            const imgRatio = img.width / img.height;
            const scale =
              imgRatio >= 1.45 && imgRatio <= 3.6
                ? Math.max(boxW / img.width, boxH / img.height)
                : Math.min((boxW - 4) / img.width, (boxH - 4) / img.height);
            const dw = img.width * scale;
            const dh = img.height * scale;
            ctx.drawImage(img, xCursor + (boxW - dw) / 2, boxY + (boxH - dh) / 2, dw, dh);
          } else {
            ctx.fillStyle = "rgba(15, 23, 42, 0.9)";
            ctx.fillRect(xCursor, boxY, boxW, boxH);
            ctx.fillStyle = "#E2E8F0";
            ctx.font = "bold 11px sans-serif";
            ctx.fillText(activePartners[idx]?.name || `Partenaire ${idx + 1}`, xCursor + 10, boxY + 32);
          }
          ctx.restore();

          ctx.strokeStyle = "rgba(255,255,255,0.18)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          if (typeof ctx.roundRect === "function") {
            ctx.roundRect(xCursor, boxY, boxW, boxH, radius);
          } else {
            ctx.rect(xCursor, boxY, boxW, boxH);
          }
          ctx.stroke();

          xCursor += boxW + 14;
        });
      }

      // Security watermark
      ctx.fillStyle = "#475569";
      ctx.font = "10px monospace";
      ctx.fillText("CERTIFIÉ PAR HOUSE GAME SARL • YAOUNDÉ CAMEROUN • REPRODUCTION INTERDITE", 30, 422);

      // Export to PNG
      const link = document.createElement("a");
      link.download = `Licence-HouseGame-${license.gamerTag}-${license.id}.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
    } catch (err) {
      console.error("Export license card error:", err);
    } finally {
      setIsExporting(false);
    }
  };

  const getRankBadgeColor = (rank: string) => {
    switch (rank) {
      case "Master":
        return "bg-gradient-to-r from-amber-400 to-yellow-600 text-slate-950 border-amber-300 shadow-[0_0_10px_rgba(245,158,11,0.45)]";
      case "Élite":
        return "bg-gradient-to-r from-purple-500 to-indigo-600 text-white border-purple-400 shadow-[0_0_10px_rgba(168,85,247,0.45)]";
      case "Pro":
        return "bg-gradient-to-r from-[#00FF88] to-emerald-600 text-slate-950 border-[#00FF88] shadow-[0_0_10px_rgba(0,255,136,0.45)]";
      case "Challenger":
        return "bg-gradient-to-r from-[#3E9BFF] to-blue-700 text-white border-[#3E9BFF] shadow-[0_0_10px_rgba(62,155,255,0.45)]";
      default:
        return "bg-slate-800 text-slate-200 border-slate-600";
    }
  };

  return (
    <div className="flex flex-col justify-between space-y-2 w-full max-w-md mx-auto">
      {/* CARD BODY */}
      <div
        ref={cardRef}
        className="relative flex-1 flex flex-col justify-between overflow-hidden rounded-2xl border border-emerald-500/40 bg-gradient-to-br from-[#090D15] via-[#0F1626] to-[#07090F] p-3.5 sm:p-4 shadow-[0_14px_40px_rgba(0,0,0,0.75)] backdrop-blur-xl transition hover:border-emerald-400/80 hover:shadow-[0_18px_46px_rgba(0,255,136,0.16)]"
      >
        {/* Futuristic Glowing Grid & Ambient Lights */}
        <div className="pointer-events-none absolute -top-20 -left-20 h-44 w-44 rounded-full bg-[#00FF88]/12 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 -right-20 h-44 w-44 rounded-full bg-[#3E9BFF]/12 blur-3xl" />
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(#ffffff07_1px,transparent_1px)] [background-size:14px_14px] opacity-40" />

        {/* Card Header */}
        <div className="relative z-10 flex items-center justify-between gap-2 border-b border-white/10 pb-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            {customLogoUrl ? (
              <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-emerald-400/60 bg-black/75 p-1 shadow-[0_0_16px_rgba(0,255,136,0.22)]">
                <img src={customLogoUrl} alt="Logo Esport" className="h-full w-full object-contain" />
              </div>
            ) : (
              <div className="flex h-10 w-12 shrink-0 items-center justify-center rounded-lg border border-amber-400/60 bg-gradient-to-br from-amber-300/40 via-yellow-500/20 to-amber-600/40 shadow-inner">
                <div className="grid grid-cols-2 gap-0.5 opacity-80">
                  <div className="h-2 w-2.5 rounded-[2px] border border-amber-300/70" />
                  <div className="h-2 w-2.5 rounded-[2px] border border-amber-300/70" />
                  <div className="h-2 w-2.5 rounded-[2px] border border-amber-300/70" />
                  <div className="h-2 w-2.5 rounded-[2px] border border-amber-300/70" />
                </div>
              </div>
            )}

            <div className="min-w-0">
              <div className="flex items-center gap-1 font-['Orbitron'] text-[10px] font-black tracking-wider text-[#00FF88] truncate">
                <ShieldCheck size={12} className="shrink-0" />
                <span className="truncate">HOUSE GAME ESPORT</span>
              </div>
              <div className="font-['JetBrains_Mono'] text-[9px] text-slate-400 truncate">
                LICENCE OFFICIELLE
              </div>
            </div>
          </div>

          {/* Status Badge & Delete Icon */}
          <div className="flex items-center gap-1.5 shrink-0">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-['JetBrains_Mono'] text-[9px] font-bold border ${
                license.status === "Active"
                  ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/50"
                  : license.status === "Suspendue"
                  ? "bg-amber-500/20 text-amber-300 border-amber-500/50"
                  : "bg-rose-500/20 text-rose-300 border-rose-500/50"
              }`}
            >
              {license.status === "Active" ? (
                <CheckCircle2 size={10} className="text-emerald-400" />
              ) : (
                <AlertTriangle size={10} className="text-amber-400" />
              )}
              <span>{(license.status || "ACTIVE").toUpperCase()}</span>
            </span>

            {onDelete && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete();
                }}
                title="Supprimer cette carte de licence"
                className="p-1 rounded-md border border-rose-500/30 bg-rose-500/10 text-rose-400 hover:bg-rose-500/25 hover:text-rose-200 transition"
              >
                <Trash2 size={11} />
              </button>
            )}
          </div>
        </div>

        {/* Card Main Info */}
        <div className="relative z-10 py-3 flex items-start gap-3">
          {/* Avatar / Photo + Rank */}
          <div className="flex flex-col items-center shrink-0">
            <div className="relative h-16 w-16 rounded-xl overflow-hidden border-2 border-emerald-400/60 bg-[#121624] shadow-[0_0_14px_rgba(0,255,136,0.2)]">
              {license.photoUrl ? (
                <img
                  src={license.photoUrl}
                  alt={license.gamerTag || "Joueur"}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center font-['Orbitron'] text-lg font-bold text-emerald-400 bg-gradient-to-br from-emerald-950 to-slate-900">
                  {(license.gamerTag || "HG").slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />
            </div>

            <div className="mt-1.5">
              <span
                className={`inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 font-['Orbitron'] text-[8px] font-black border uppercase tracking-wider ${getRankBadgeColor(
                  license.rankLevel
                )}`}
              >
                <Award size={9} />
                <span>{license.rankLevel}</span>
              </span>
            </div>
          </div>

          {/* Player details */}
          <div className="min-w-0 flex-1 space-y-1.5">
            <div>
              <div
                className="font-['Orbitron'] text-base sm:text-lg font-black text-white tracking-tight truncate"
                title={license.gamerTag}
              >
                {license.gamerTag}
              </div>
              <div
                className="font-['Chakra_Petch'] text-xs font-semibold text-slate-300 truncate"
                title={license.fullName}
              >
                {license.fullName}
              </div>
            </div>

            {/* Points par Catégorie (Synchronisés en direct avec les classements) */}
            <div className="rounded-xl border border-emerald-500/25 bg-white/[0.04] px-2.5 py-2 space-y-1 font-['JetBrains_Mono']">
              <div className="flex items-center justify-between gap-2 text-[8px] text-slate-400 uppercase tracking-wider">
                <span>
                  {categoryEntries.length > 1 ? "POINTS PAR CATÉGORIE" : "POINTS CATÉGORIE"}
                </span>
                {categoryEntries.length > 1 && (
                  <span className="text-emerald-300 font-bold">
                    Total : {computedTotalPoints} pts
                  </span>
                )}
              </div>

              <div className="space-y-1">
                {categoryEntries.slice(0, 3).map(([cat, pts]) => (
                  <div
                    key={cat}
                    className="flex items-center justify-between gap-2 rounded-lg bg-black/35 border border-white/5 px-2 py-1"
                  >
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#3E9BFF] truncate min-w-0">
                      <Gamepad2 size={10} className="shrink-0" />
                      <span className="truncate">{cat}</span>
                    </span>
                    <strong className="text-[#00FF88] font-['Orbitron'] text-[11px] font-black shrink-0 tabular-nums">
                      {pts} pts
                    </strong>
                  </div>
                ))}
                {categoryEntries.length > 3 && (
                  <div className="text-[9px] text-slate-400 text-right">
                    +{categoryEntries.length - 3} autre{categoryEntries.length - 3 > 1 ? "s" : ""} catégorie{categoryEntries.length - 3 > 1 ? "s" : ""}
                  </div>
                )}
              </div>
            </div>

            {/* Extra Game Tags not already listed above */}
            {extraSpecialties.length > 0 && (
              <div className="flex flex-wrap items-center gap-1">
                {extraSpecialties.slice(0, 2).map((game, i) => (
                  <span
                    key={i}
                    className="inline-flex items-center rounded border border-[#3E9BFF]/30 bg-[#3E9BFF]/10 px-1.5 py-0.5 font-['JetBrains_Mono'] text-[9px] text-[#3E9BFF] truncate max-w-full"
                  >
                    <Gamepad2 size={9} className="mr-1 shrink-0" />
                    <span className="truncate">{game}</span>
                  </span>
                ))}
                {extraSpecialties.length > 2 && (
                  <span className="rounded border border-white/10 bg-white/5 px-1.5 py-0.5 font-['JetBrains_Mono'] text-[9px] text-slate-400">
                    +{extraSpecialties.length - 2}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* 3 Official Partners Logos Strip (Larger & Higher Contrast) */}
        {(hasAnyPartner || onManagePartners) && (
          <div className="relative z-10 border-t border-white/10 py-2.5">
            <div className="flex items-center justify-between mb-1.5">
              <span className="font-['JetBrains_Mono'] text-[8px] font-bold tracking-widest text-slate-400 uppercase">
                Partenaires officiels
              </span>
              {onManagePartners && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onManagePartners();
                  }}
                  className="inline-flex items-center gap-0.5 font-['JetBrains_Mono'] text-[8px] font-bold text-emerald-400 hover:text-emerald-300 transition"
                >
                  <Edit3 size={8} />
                  <span>Gérer (3)</span>
                </button>
              )}
            </div>

            {onManagePartners ? (
              <div className="grid grid-cols-3 gap-2">
                {normalizedPartners.map((partner, idx) =>
                  partner.logoUrl ? (
                    <PartnerLogoTile key={`${idx}-${partner.logoUrl.slice(0, 32)}`} partner={partner} index={idx} />
                  ) : (
                    <button
                      key={idx}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onManagePartners();
                      }}
                      className="h-14 w-full rounded-xl border border-dashed border-white/20 bg-white/[0.04] hover:border-emerald-400/50 hover:bg-emerald-500/10 flex items-center justify-center gap-1 font-['JetBrains_Mono'] text-[9px] text-slate-300 hover:text-emerald-300 transition"
                    >
                      <Plus size={11} />
                      <span>Logo {idx + 1}</span>
                    </button>
                  )
                )}
              </div>
            ) : (
              <div
                className={`grid gap-2 ${
                  activePartners.length === 1
                    ? "grid-cols-1"
                    : activePartners.length === 2
                    ? "grid-cols-2"
                    : "grid-cols-3"
                }`}
              >
                {activePartners.slice(0, 3).map((partner, idx) => (
                  <PartnerLogoTile key={`${idx}-${partner.logoUrl.slice(0, 32)}`} partner={partner} index={idx} />
                ))}
              </div>
            )}
          </div>
        )}

        {/* Card Footer: Number & QR Code */}
        <div className="relative z-10 flex items-center justify-between gap-2 border-t border-white/10 pt-2.5">
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-1">
              <span className="font-['JetBrains_Mono'] text-[9px] text-slate-400 shrink-0">ID :</span>
              <span className="font-['Orbitron'] text-[11px] font-black text-white tracking-wide truncate">
                {license.id}
              </span>
              <button
                type="button"
                onClick={handleCopyId}
                className="p-0.5 text-slate-400 hover:text-white transition shrink-0"
                title="Copier le numéro"
              >
                {copied ? <Check size={11} className="text-emerald-400" /> : <Copy size={11} />}
              </button>
            </div>
            <div className="font-['JetBrains_Mono'] text-[9px] text-slate-500 truncate">
              Émise : {license.issuedAt} • Exp : {license.expiresAt}
            </div>
          </div>

          {/* QR Code Container */}
          <div className="shrink-0">
            <div className="h-10 w-10 rounded-lg border border-emerald-500/40 bg-black p-0.5 shadow-md">
              <img
                src={qrUri}
                alt={`QR Code ${license.id}`}
                className="h-full w-full object-contain"
              />
            </div>
          </div>
        </div>
      </div>

      {/* ACTION BUTTONS (Download / Verify / Edit / Delete) */}
      {showActions && (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleDownloadImage}
            disabled={isExporting}
            className="flex flex-1 min-w-[110px] items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 px-2.5 py-1.5 font-['JetBrains_Mono'] text-[10px] font-bold text-white shadow-[0_0_12px_rgba(16,185,129,0.25)] hover:from-emerald-500 hover:to-teal-500 transition active:scale-95 disabled:opacity-50"
          >
            <Download size={12} />
            <span>{isExporting ? "Export..." : "Télécharger PNG"}</span>
          </button>

          {onVerifyClick && (
            <button
              type="button"
              onClick={onVerifyClick}
              className="flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 font-['JetBrains_Mono'] text-[10px] text-slate-300 hover:border-emerald-500/40 hover:bg-emerald-500/10 hover:text-white transition"
            >
              <QrCode size={12} className="text-emerald-400" />
              <span>Vérifier</span>
            </button>
          )}

          {onEdit && (
            <button
              type="button"
              onClick={onEdit}
              title="Modifier les informations de la licence"
              className="flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 px-2 py-1.5 font-['JetBrains_Mono'] text-[10px] font-bold text-amber-300 transition active:scale-95"
            >
              <Edit3 size={12} />
            </button>
          )}

          {onDelete && (
            <button
              type="button"
              onClick={onDelete}
              title="Supprimer définitivement cette licence"
              className="flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 px-2 py-1.5 font-['JetBrains_Mono'] text-[10px] font-bold text-rose-300 hover:text-rose-200 transition active:scale-95"
            >
              <Trash2 size={12} />
            </button>
          )}
        </div>
      )}
    </div>
  );
};


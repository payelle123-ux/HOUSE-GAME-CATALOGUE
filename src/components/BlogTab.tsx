import React, { useState } from "react";
import {
  BookOpen,
  ArrowLeft,
  ArrowRight,
  Clock,
  Tag,
  MapPin,
  HelpCircle,
  ChevronDown,
  Gamepad2,
  ShoppingBag,
  Wrench,
  Trophy,
  Share2,
  Check,
} from "lucide-react";
import { HOUSE_GAME_FAQS, SEO_ARTICLES, SeoArticle } from "../data/seoArticles";
import { NavTabId, ShopInfo } from "../types";
import { getCanonicalPath, SITE_ORIGIN } from "../services/seoService";
import { sfx } from "../services/soundEffects";

interface BlogTabProps {
  shopInfo: ShopInfo;
  selectedSlug: string | null;
  onSelectArticle: (slug: string | null) => void;
  onNavigateTab: (tabId: NavTabId) => void;
}

export const BlogTab: React.FC<BlogTabProps> = ({
  shopInfo,
  selectedSlug,
  onSelectArticle,
  onNavigateTab,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>("Tous");
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const activeArticle: SeoArticle | null = selectedSlug
    ? SEO_ARTICLES.find((a) => a.slug === selectedSlug) || null
    : null;

  const categories = ["Tous", "Gaming Center", "Guides d'achat", "Accessoires", "E-Sport & Communauté"];

  const filteredArticles =
    selectedCategory === "Tous"
      ? SEO_ARTICLES
      : SEO_ARTICLES.filter((a) => a.category === selectedCategory);

  const handleCopyArticleUrl = (slug: string) => {
    const url = `${SITE_ORIGIN}${getCanonicalPath("blog", { articleSlug: slug })}`;
    navigator.clipboard.writeText(url).catch(() => {});
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2000);
  };

  if (activeArticle) {
    const otherArticles = SEO_ARTICLES.filter((a) => a.slug !== activeArticle.slug).slice(0, 3);

    return (
      <div id="blog-article-view" className="mx-auto max-w-4xl space-y-8 pb-12 animate-fadeIn">
        {/* Breadcrumb & Back */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              sfx.playClick();
              onSelectArticle(null);
            }}
            className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-[#12151E] px-4 py-2 font-['JetBrains_Mono'] text-xs font-bold text-[#3E9BFF] hover:border-[#3E9BFF] hover:bg-[#3E9BFF]/15 transition cursor-pointer"
          >
            <ArrowLeft size={14} />
            <span>Tous les guides & actualités</span>
          </button>

          <button
            type="button"
            onClick={() => handleCopyArticleUrl(activeArticle.slug)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#12151E] px-3.5 py-2 font-['JetBrains_Mono'] text-xs text-slate-300 hover:text-white transition cursor-pointer"
          >
            {copiedUrl ? <Check size={14} className="text-emerald-400" /> : <Share2 size={14} className="text-[#3E9BFF]" />}
            <span>{copiedUrl ? "Lien copié !" : "Partager l'article"}</span>
          </button>
        </div>

        {/* Full Article */}
        <article
          itemScope
          itemType="https://schema.org/BlogPosting"
          className="rounded-2xl border border-white/10 bg-[#0E121B] p-6 sm:p-10 shadow-2xl space-y-8 hud-box"
        >
          <header className="space-y-4 border-b border-white/10 pb-6">
            <div className="flex flex-wrap items-center gap-3 font-['JetBrains_Mono'] text-xs">
              <span className="rounded-full border border-[#FF4438]/40 bg-[#FF4438]/15 px-3 py-1 font-bold text-[#FF4438]">
                {activeArticle.category}
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-400">
                <Clock size={13} className="text-[#3E9BFF]" />
                Lecture : {activeArticle.readTime}
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-400">
                <MapPin size={13} className="text-emerald-400" />
                HOUSE GAME Yaoundé • Cameroun
              </span>
            </div>

            <h1
              itemProp="headline"
              className="font-['Orbitron'] text-2xl sm:text-3xl lg:text-4xl font-black text-white leading-tight"
            >
              {activeArticle.title}
            </h1>

            <p className="font-['Chakra_Petch'] text-sm sm:text-base text-[#A0AEC0] leading-relaxed">
              {activeArticle.excerpt}
            </p>
          </header>

          <div itemProp="articleBody" className="space-y-7">
            {activeArticle.sections.map((sec, idx) => (
              <section key={idx} className="space-y-3">
                <h2 className="font-['Orbitron'] text-lg sm:text-xl font-bold text-white flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-[#3E9BFF] shrink-0" />
                  <span>{sec.heading}</span>
                </h2>
                {sec.paragraphs.map((p, pIdx) => (
                  <p key={pIdx} className="font-['Chakra_Petch'] text-sm sm:text-base leading-relaxed text-[#D6DCE6]">
                    {p}
                  </p>
                ))}
                {sec.bullets && sec.bullets.length > 0 && (
                  <ul className="mt-3 space-y-2 rounded-xl border border-white/10 bg-[#12151E] p-4 font-['Chakra_Petch'] text-sm text-[#D6DCE6]">
                    {sec.bullets.map((b, bIdx) => (
                      <li key={bIdx} className="flex items-start gap-2.5">
                        <span className="mt-1 text-[#FF4438] font-bold">▸</span>
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </div>

          {/* Keywords & Local CTA Box */}
          <footer className="space-y-5 border-t border-white/10 pt-6">
            <div className="flex flex-wrap gap-2">
              {activeArticle.keywords.map((kw) => (
                <span
                  key={kw}
                  className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/5 px-2.5 py-1 font-['JetBrains_Mono'] text-[11px] text-slate-300"
                >
                  <Tag size={11} className="text-[#3E9BFF]" />
                  <span>{kw}</span>
                </span>
              ))}
            </div>

            <div className="rounded-xl border border-[#3E9BFF]/30 bg-gradient-to-r from-[#3E9BFF]/15 via-[#12151E] to-[#FF4438]/15 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h3 className="font-['Orbitron'] text-base font-bold text-white">
                  Passez à l'action chez HOUSE GAME Yaoundé
                </h3>
                <p className="font-['Chakra_Petch'] text-xs sm:text-sm text-slate-300">
                  {shopInfo.address || "Derrière Total Jouvence, Yaoundé - Cameroun"} • WhatsApp : {shopInfo.whatsapp || "+237 658 413 269"}
                </p>
              </div>
              <a
                href={getCanonicalPath(activeArticle.ctaTab)}
                onClick={(e) => {
                  e.preventDefault();
                  sfx.playClick();
                  onNavigateTab(activeArticle.ctaTab);
                }}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#FF4438] px-5 py-3 font-['JetBrains_Mono'] text-xs font-bold text-white shadow-[0_0_20px_rgba(255,68,56,0.35)] hover:bg-[#ff6459] transition shrink-0"
              >
                <span>{activeArticle.ctaLabel}</span>
                <ArrowRight size={14} />
              </a>
            </div>
          </footer>
        </article>

        {/* Related Articles */}
        <section className="space-y-4">
          <h2 className="font-['Orbitron'] text-lg font-bold text-white">
            À lire aussi sur HOUSE GAME Cameroun
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {otherArticles.map((art) => (
              <a
                key={art.id}
                href={getCanonicalPath("blog", { articleSlug: art.slug })}
                onClick={(e) => {
                  e.preventDefault();
                  sfx.playClick();
                  onSelectArticle(art.slug);
                }}
                className="group rounded-xl border border-white/10 bg-[#12151E] p-4 hover:border-[#3E9BFF]/60 transition flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <span className="font-['JetBrains_Mono'] text-[10px] font-bold uppercase text-[#3E9BFF]">
                    {art.category}
                  </span>
                  <h3 className="font-['Orbitron'] text-xs sm:text-sm font-bold text-white group-hover:text-[#3E9BFF] transition line-clamp-2">
                    {art.title}
                  </h3>
                </div>
                <span className="inline-flex items-center gap-1 font-['JetBrains_Mono'] text-[11px] text-slate-400 group-hover:text-white">
                  Lire l'article <ArrowRight size={12} />
                </span>
              </a>
            ))}
          </div>
        </section>
      </div>
    );
  }

  return (
    <div id="blog-tab-view" className="mx-auto max-w-7xl space-y-10 pb-12 animate-fadeIn">
      {/* Header Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-[#3E9BFF]/30 bg-gradient-to-r from-[#0B1221] via-[#11192E] to-[#0E121B] p-6 sm:p-10 shadow-2xl hud-box">
        <div className="pointer-events-none absolute inset-0 cyber-grid-pattern opacity-20" />
        <div className="relative z-10 max-w-3xl space-y-4">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#3E9BFF]/40 bg-[#3E9BFF]/15 px-3.5 py-1 font-['JetBrains_Mono'] text-xs font-bold text-[#3E9BFF]">
            <BookOpen size={14} />
            <span>ACTUALITÉS & GUIDES GAMING CAMEROUN</span>
          </div>

          <h1 className="font-['Orbitron'] text-2xl sm:text-4xl font-black text-white tracking-tight">
            GUIDES GAMING, CONSEILS PLAYSTATION & ACTUS ESPORT À YAOUNDÉ
          </h1>

          <p className="font-['Chakra_Petch'] text-sm sm:text-base text-slate-300 leading-relaxed">
            Retrouvez les dossiers pratiques de <strong className="text-white">HOUSE GAME CAMEROUN</strong> pour choisir votre console PS5, PS4 ou PS3, équiper votre setup au meilleur prix, découvrir notre salle de jeux vidéo à Yaoundé et participer aux tournois eSport.
          </p>

          {/* Quick internal SEO navigation links */}
          <div className="flex flex-wrap gap-2.5 pt-2">
            <a
              href="/boutique"
              onClick={(e) => {
                e.preventDefault();
                onNavigateTab("shop");
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#FF4438]/40 bg-[#FF4438]/15 px-3.5 py-2 font-['JetBrains_Mono'] text-xs font-bold text-[#FF4438] hover:bg-[#FF4438] hover:text-white transition"
            >
              <ShoppingBag size={14} />
              <span>Boutique PS5 / PS4</span>
            </a>
            <a
              href="/activites"
              onClick={(e) => {
                e.preventDefault();
                onNavigateTab("activities");
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3.5 py-2 font-['JetBrains_Mono'] text-xs font-bold text-amber-300 hover:bg-amber-500 hover:text-black transition"
            >
              <Gamepad2 size={14} />
              <span>Gaming Center Yaoundé</span>
            </a>
            <a
              href="/reparation-console"
              onClick={(e) => {
                e.preventDefault();
                onNavigateTab("service");
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-3.5 py-2 font-['JetBrains_Mono'] text-xs font-bold text-cyan-300 hover:bg-cyan-500 hover:text-black transition"
            >
              <Wrench size={14} />
              <span>Atelier Réparation</span>
            </a>
            <a
              href="/esport"
              onClick={(e) => {
                e.preventDefault();
                onNavigateTab("esport");
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3.5 py-2 font-['JetBrains_Mono'] text-xs font-bold text-emerald-300 hover:bg-emerald-500 hover:text-black transition"
            >
              <Trophy size={14} />
              <span>Tournois eSport</span>
            </a>
          </div>
        </div>
      </section>

      {/* Category Filter */}
      <div className="flex flex-wrap items-center gap-2">
        {categories.map((cat) => {
          const active = selectedCategory === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`rounded-lg border px-4 py-2 font-['JetBrains_Mono'] text-xs font-bold transition cursor-pointer ${
                active
                  ? "border-[#FF4438] bg-[#FF4438]/15 text-[#FF4438]"
                  : "border-white/10 bg-[#12151E] text-[#7C8798] hover:border-[#3E9BFF]/40 hover:text-white"
              }`}
            >
              {cat}
            </button>
          );
        })}
      </div>

      {/* Articles Grid */}
      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredArticles.map((article) => (
          <article
            key={article.id}
            className="group rounded-2xl border border-white/10 bg-[#12151E] p-6 flex flex-col justify-between gap-4 hover:border-[#3E9BFF]/60 transition-all shadow-lg hud-box"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 font-['JetBrains_Mono'] text-[11px]">
                <span className="rounded border border-[#3E9BFF]/40 bg-[#3E9BFF]/10 px-2.5 py-0.5 font-bold text-[#3E9BFF]">
                  {article.category}
                </span>
                <span className="inline-flex items-center gap-1 text-slate-400">
                  <Clock size={12} />
                  {article.readTime}
                </span>
              </div>

              <h2 className="font-['Orbitron'] text-base sm:text-lg font-bold text-white leading-snug group-hover:text-[#3E9BFF] transition-colors">
                <a
                  href={getCanonicalPath("blog", { articleSlug: article.slug })}
                  onClick={(e) => {
                    e.preventDefault();
                    sfx.playClick();
                    onSelectArticle(article.slug);
                  }}
                >
                  {article.title}
                </a>
              </h2>

              <p className="font-['Chakra_Petch'] text-xs sm:text-sm text-[#A0AEC0] leading-relaxed">
                {article.excerpt}
              </p>
            </div>

            <div className="pt-4 border-t border-white/10 flex items-center justify-between">
              <span className="font-['JetBrains_Mono'] text-[10px] text-slate-500">
                Yaoundé • Cameroun
              </span>
              <a
                href={getCanonicalPath("blog", { articleSlug: article.slug })}
                onClick={(e) => {
                  e.preventDefault();
                  sfx.playClick();
                  onSelectArticle(article.slug);
                }}
                className="inline-flex items-center gap-1.5 font-['JetBrains_Mono'] text-xs font-bold text-[#FF4438] group-hover:text-white transition"
              >
                <span>Lire le guide</span>
                <ArrowRight size={13} />
              </a>
            </div>
          </article>
        ))}
      </section>

      {/* Local FAQ Section (Aligned with FAQPage JSON-LD) */}
      <section
        id="house-game-local-faq"
        className="rounded-2xl border border-white/10 bg-[#0E121B] p-6 sm:p-8 space-y-6 hud-box"
      >
        <div className="space-y-1.5 border-b border-white/10 pb-4">
          <div className="inline-flex items-center gap-2 font-['JetBrains_Mono'] text-xs font-bold text-emerald-400">
            <HelpCircle size={15} />
            <span>QUESTIONS FRÉQUENTES — HOUSE GAME YAOUNDÉ</span>
          </div>
          <h2 className="font-['Orbitron'] text-xl sm:text-2xl font-bold text-white">
            Tout savoir sur notre Gaming Center & Boutique au Cameroun
          </h2>
        </div>

        <div className="space-y-3">
          {HOUSE_GAME_FAQS.map((faq, idx) => {
            const isOpen = openFaqIdx === idx;
            return (
              <div
                key={idx}
                className="rounded-xl border border-white/10 bg-[#12151E] overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="w-full flex items-center justify-between gap-4 p-4 text-left hover:bg-white/[0.03] transition cursor-pointer"
                >
                  <div>
                    <span className="block font-['JetBrains_Mono'] text-[10px] font-bold uppercase text-[#3E9BFF] mb-0.5">
                      {faq.category}
                    </span>
                    <h3 className="font-['Orbitron'] text-xs sm:text-sm font-bold text-white">
                      {faq.question}
                    </h3>
                  </div>
                  <ChevronDown
                    size={18}
                    className={`shrink-0 text-[#7C8798] transition-transform duration-200 ${
                      isOpen ? "rotate-180 text-[#FF4438]" : ""
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-4 pb-4 pt-1 border-t border-white/5 font-['Chakra_Petch'] text-xs sm:text-sm text-[#D6DCE6] leading-relaxed">
                    {faq.answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};

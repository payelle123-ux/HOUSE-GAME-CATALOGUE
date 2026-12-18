import {
  ActivityItem,
  GamingEvent,
  HgEventItem,
  HomeContent,
  NavTabId,
  Product,
  RepairService,
  ShopInfo,
  Tournament,
} from "../types";
import { HOUSE_GAME_FAQS, SEO_ARTICLES, SeoArticle } from "../data/seoArticles";

export const SITE_ORIGIN = "https://housegame237.com";
export const DEFAULT_OG_IMAGE = `${SITE_ORIGIN}/android-chrome-512x512.png`;

export const TAB_CLEAN_PATHS: Record<string, string> = {
  home: "/",
  about: "/qui-sommes-nous",
  shop: "/boutique",
  activities: "/activites",
  events: "/evenements",
  campus: "/campus",
  service: "/reparation-console",
  repair: "/reparation-console",
  esport: "/esport",
  blog: "/actualites",
  "ai-center": "/ai-center",
  stats: "/statistiques",
};

export function slugify(input: string): string {
  return String(input || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 70);
}

export function getCanonicalPath(
  tab: NavTabId,
  options?: {
    articleSlug?: string | null;
    product?: Product | null;
    tournamentId?: string | null;
  }
): string {
  if (tab === "blog" && options?.articleSlug) {
    return `/actualites/${encodeURIComponent(options.articleSlug)}`;
  }
  if (tab === "shop" && options?.product) {
    const pSlug = slugify(options.product.name) || "produit";
    return `/produit/${pSlug}--${encodeURIComponent(options.product.id)}`;
  }
  if (tab === "esport" && options?.tournamentId) {
    return `/esport?tournament=${encodeURIComponent(options.tournamentId)}`;
  }
  return TAB_CLEAN_PATHS[tab] || `/?tab=${encodeURIComponent(tab)}`;
}

export interface ParsedRoute {
  tab: NavTabId;
  tournamentId: string | null;
  articleSlug: string | null;
  productId: string | null;
  searchQuery?: string;
}

export function parseRouteFromLocation(): ParsedRoute {
  try {
    const pathname = (window.location.pathname || "/").replace(/\/+$/, "") || "/";
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get("tab") as NavTabId | null;
    const tournamentParam = params.get("tournament");
    const productParam = params.get("produit") || params.get("product");
    const searchQ = params.get("q") || undefined;
    const hash = window.location.hash || "";

    // 1. Clean blog article URL: /actualites/:slug
    if (pathname.startsWith("/actualites/")) {
      const slug = decodeURIComponent(pathname.slice("/actualites/".length)).replace(/\/+$/, "");
      if (slug) {
        return { tab: "blog", tournamentId: null, articleSlug: slug, productId: null };
      }
    }

    // 2. Clean product URL: /produit/:slug--:id
    if (pathname.startsWith("/produit/")) {
      const rawPart = decodeURIComponent(pathname.slice("/produit/".length)).replace(/\/+$/, "");
      const sepIdx = rawPart.lastIndexOf("--");
      const productId = sepIdx >= 0 ? rawPart.slice(sepIdx + 2) : rawPart;
      if (productId) {
        return { tab: "shop", tournamentId: null, articleSlug: null, productId };
      }
    }

    // 3. Direct clean tab paths
    const pathToTab: Record<string, NavTabId> = {
      "/": "home",
      "/accueil": "home",
      "/qui-sommes-nous": "about",
      "/about": "about",
      "/boutique": "shop",
      "/shop": "shop",
      "/activites": "activities",
      "/activities": "activities",
      "/evenements": "events",
      "/events": "events",
      "/hg-event": "events",
      "/campus": "campus",
      "/hg-campus": "campus",
      "/reparation-console": "service",
      "/reparation": "service",
      "/hg-service": "service",
      "/service": "service",
      "/esport": "esport",
      "/tournois": "esport",
      "/actualites": "blog",
      "/blog": "blog",
      "/ai-center": "ai-center",
      "/statistiques": "stats",
    };

    if (tournamentParam || hash.includes("tournament")) {
      const parsedId =
        tournamentParam ||
        hash.match(/tournament[=-]([a-zA-Z0-9_-]+)/)?.[1] ||
        null;
      return { tab: "esport", tournamentId: parsedId, articleSlug: null, productId: null };
    }

    if (productParam) {
      return { tab: "shop", tournamentId: null, articleSlug: null, productId: productParam, searchQuery: searchQ };
    }

    if (tabParam) {
      const normalizedTab =
        tabParam === "hgevents"
          ? "events"
          : tabParam === "tournaments"
          ? "esport"
          : tabParam === "repairs"
          ? "service"
          : tabParam;
      return { tab: normalizedTab, tournamentId: null, articleSlug: null, productId: null, searchQuery: searchQ };
    }

    const matchedTab = pathToTab[pathname.toLowerCase()];
    if (matchedTab) {
      return { tab: matchedTab, tournamentId: null, articleSlug: null, productId: null, searchQuery: searchQ };
    }

    if (hash) {
      const lower = hash.toLowerCase();
      if (lower.includes("esport")) return { tab: "esport", tournamentId: null, articleSlug: null, productId: null };
      if (lower.includes("about") || lower.includes("qui-sommes-nous"))
        return { tab: "about", tournamentId: null, articleSlug: null, productId: null };
      if (lower.includes("boutique") || lower.includes("shop"))
        return { tab: "shop", tournamentId: null, articleSlug: null, productId: null };
      if (lower.includes("hgevent") || lower.includes("events"))
        return { tab: "events", tournamentId: null, articleSlug: null, productId: null };
      if (lower.includes("campus")) return { tab: "campus", tournamentId: null, articleSlug: null, productId: null };
      if (lower.includes("activities")) return { tab: "activities", tournamentId: null, articleSlug: null, productId: null };
      if (lower.includes("repair") || lower.includes("service"))
        return { tab: "service", tournamentId: null, articleSlug: null, productId: null };
      if (lower.includes("actualites") || lower.includes("blog"))
        return { tab: "blog", tournamentId: null, articleSlug: null, productId: null };
    }
  } catch (err) {
    console.warn("Could not parse route:", err);
  }
  return { tab: "home", tournamentId: null, articleSlug: null, productId: null };
}

export function inferProductBrand(product: Product): string {
  const hay = `${product.name} ${product.description || ""} ${product.category || ""}`.toLowerCase();
  if (hay.includes("ps5") || hay.includes("ps4") || hay.includes("ps3") || hay.includes("playstation") || hay.includes("dualsense") || hay.includes("dualshock") || hay.includes("sony")) {
    return "Sony PlayStation";
  }
  if (hay.includes("xbox")) return "Microsoft Xbox";
  if (hay.includes("nintendo") || hay.includes("switch")) return "Nintendo";
  return "HOUSE GAME";
}

export function getProductSeoMetadata(product: Product, shopInfo: ShopInfo) {
  const brand = inferProductBrand(product);
  const category = product.category || "Gaming";
  const priceNumber = Number(String(product.price || "").replace(/[^0-9]/g, ""));
  const priceLabel = priceNumber > 0 ? `${priceNumber.toLocaleString("fr-FR")} ${shopInfo.currency || "FCFA"}` : String(product.price || "Sur devis");
  const stockText = product.inStock ? "En stock à Yaoundé" : "Disponible sur commande";

  const seoTitle = `${product.name} — ${priceLabel} | Boutique ${category} Yaoundé Cameroun`;
  const altText = `${product.name} (${category}) disponible chez HOUSE GAME Yaoundé Cameroun`;

  const baseDesc = (product.description || "").trim();
  const enrichedDesc = baseDesc
    ? `${baseDesc} Disponible chez HOUSE GAME Cameroun (Derrière Total Jouvence, Yaoundé) — ${stockText} avec garantie.`
    : `${product.name} (${brand} • ${category}) au prix de ${priceLabel} chez HOUSE GAME à Yaoundé, Cameroun. Matériel vérifié avec garantie et commande directe WhatsApp.`;

  const keywords = Array.from(
    new Set([
      product.name,
      `${product.name} Cameroun`,
      `${product.name} Yaoundé`,
      category,
      `${category} Cameroun`,
      brand,
      "Boutique jeux vidéo Cameroun",
      "HOUSE GAME Yaoundé",
    ])
  );

  return {
    brand,
    seoTitle,
    altText,
    metaDescription: enrichedDesc.slice(0, 160),
    detailedSeoCopy: enrichedDesc,
    keywords,
    canonicalUrl: `${SITE_ORIGIN}${getCanonicalPath("shop", { product })}`,
  };
}

function getCategorySeoOverride(category: string) {
  switch (category) {
    case "Consoles de jeux":
      return {
        title: "Vente PS5, PS4, PS3, Xbox & Nintendo au Cameroun | HOUSE GAME Yaoundé",
        description:
          "Achetez votre console PlayStation PS5, PS4, PS3, Xbox ou Nintendo Switch révisée et garantie chez HOUSE GAME à Yaoundé (Derrière Total Jouvence).",
      };
    case "Accessoires":
      return {
        title: "Manettes & Accessoires Gaming Cameroun (PS5, PS4, Xbox) | HOUSE GAME",
        description:
          "Manettes DualSense PS5, DualShock 4, casques gaming, câbles HDMI haute vitesse et accessoires certifiés au Cameroun chez HOUSE GAME Yaoundé.",
      };
    case "Jeux vidéo":
      return {
        title: "Jeux Vidéo PS5, PS4, Xbox & Comptes de Jeux Cameroun | HOUSE GAME",
        description:
          "Découvrez nos jeux vidéo PS5, PS4, Xbox, nouveautés EA Sports FC, Tekken, action-aventure et offres gaming disponibles à Yaoundé chez HOUSE GAME.",
      };
    case "Vente promo":
      return {
        title: "Promotions Consoles & Accessoires Gaming Yaoundé | HOUSE GAME",
        description:
          "Profitez des meilleures offres promo sur les consoles PlayStation, manettes et équipements gaming au Cameroun chez HOUSE GAME Yaoundé.",
      };
    default:
      return null;
  }
}

function upsertMetaTag(attr: "name" | "property", key: string, content: string) {
  if (typeof document === "undefined") return;
  let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function upsertLinkTag(rel: string, href: string) {
  if (typeof document === "undefined") return;
  let el = document.head.querySelector(`link[rel="${rel}"]`) as HTMLLinkElement | null;
  if (!el) {
    el = document.createElement("link");
    el.setAttribute("rel", rel);
    document.head.appendChild(el);
  }
  el.setAttribute("href", href);
}

function upsertDynamicJsonLd(graph: Record<string, any>[]) {
  if (typeof document === "undefined") return;
  const id = "hg-dynamic-jsonld";
  let script = document.getElementById(id) as HTMLScriptElement | null;
  if (!script) {
    script = document.createElement("script");
    script.id = id;
    script.type = "application/ld+json";
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify({
    "@context": "https://schema.org",
    "@graph": graph,
  });
}

function resolvePublicImageUrl(url?: string): string {
  if (!url || url.startsWith("data:") || url.startsWith("blob:")) {
    return DEFAULT_OG_IMAGE;
  }
  if (/^https?:\/\//i.test(url)) return url;
  return `${SITE_ORIGIN}${url.startsWith("/") ? "" : "/"}${url}`;
}

export interface ApplySeoParams {
  activeTab: NavTabId;
  shopInfo: ShopInfo;
  homeContent: HomeContent;
  products: Product[];
  repairServices: RepairService[];
  activities: ActivityItem[];
  events: GamingEvent[];
  hgEvents: HgEventItem[];
  tournaments: Tournament[];
  selectedCategory?: string;
  selectedProduct?: Product | null;
  selectedArticle?: SeoArticle | null;
  customTabTitle?: string;
  customTabDescription?: string;
}

export function applyPageSeo(params: ApplySeoParams) {
  if (typeof document === "undefined") return;

  const {
    activeTab,
    shopInfo,
    homeContent,
    products,
    repairServices,
    activities,
    events,
    hgEvents,
    tournaments,
    selectedCategory,
    selectedProduct,
    selectedArticle,
    customTabTitle,
    customTabDescription,
  } = params;

  const phone = shopInfo.whatsapp || shopInfo.phone || "+237 658 413 269";
  const email = shopInfo.email || "mankolo1974@gmail.com";
  const socialLinks = [
    homeContent.socialLinks?.facebook,
    homeContent.socialLinks?.instagram,
    homeContent.socialLinks?.tiktok,
    homeContent.socialLinks?.youtube,
  ]
    .map((u) => (u || "").trim())
    .filter(Boolean);

  // Determine route SEO title, description, keywords, canonical, ogType, ogImage
  let title = "HOUSE GAME Cameroun – Gaming Center, Boutique, eSport & Divertissement";
  let description =
    "House Game Cameroun à Yaoundé : Gaming Center (PS5, VR, PC), Boutique consoles & accessoires, tournois eSport officiels et Divertissement gaming.";
  let keywords =
    "HOUSE GAME CAMEROUN, GAMING CENTER CAMEROUN, BOUTIQUE GAMING CAMEROUN, ESPORT CAMEROUN, DIVERTISSEMENT YAOUNDÉ, HOUSE GAME YAOUNDÉ, SALLE DE JEUX VIDÉO YAOUNDÉ, VENTE PS5 PS4 CAMEROUN, ACCESSOIRES GAMING, RÉPARATION CONSOLE YAOUNDÉ";
  let canonicalPath = getCanonicalPath(activeTab);
  let robots = "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1";
  let ogType = "website";
  let ogImage = DEFAULT_OG_IMAGE;
  let breadcrumbName = "Accueil";

  if (activeTab === "about") {
    title = "Qui sommes-nous ? Gaming Center & Divertissement | HOUSE GAME Cameroun";
    description =
      "Découvrez HOUSE GAME SARL à Yaoundé : Gaming Center, Boutique consoles, tournois eSport, réparation atelier et espace de Divertissement au Cameroun.";
    keywords =
      "HOUSE GAME Cameroun, Qui sommes-nous HOUSE GAME, Gaming Center Yaoundé, Divertissement Yaoundé Total Jouvence";
    breadcrumbName = "Qui sommes-nous";
  } else if (activeTab === "shop") {
    if (selectedProduct) {
      const pSeo = getProductSeoMetadata(selectedProduct, shopInfo);
      title = pSeo.seoTitle;
      description = pSeo.metaDescription;
      keywords = pSeo.keywords.join(", ");
      canonicalPath = getCanonicalPath("shop", { product: selectedProduct });
      ogType = "product";
      ogImage = resolvePublicImageUrl(selectedProduct.image);
      breadcrumbName = selectedProduct.name;
    } else {
      const catSeo = selectedCategory ? getCategorySeoOverride(selectedCategory) : null;
      title = catSeo?.title || "Boutique Jeux Vidéo Cameroun : PS5, PS4, PS3, Xbox & Accessoires | HOUSE GAME";
      description =
        catSeo?.description ||
        "Achetez vos consoles PS5, PS4, PS3, Xbox, Nintendo, manettes officielles, jeux vidéo et accessoires gaming certifiés à Yaoundé chez HOUSE GAME Cameroun.";
      keywords =
        "Boutique jeux vidéo Cameroun, Vente PS4 au Cameroun, Vente PS5 au Cameroun, Accessoires gaming Cameroun, Manettes PS5 Yaoundé, HOUSE GAME Boutique";
      breadcrumbName = selectedCategory && selectedCategory !== "Tous" ? `Boutique - ${selectedCategory}` : "Boutique";
    }
  } else if (activeTab === "activities") {
    title = "Gaming Center Yaoundé & Divertissement | Salle de Jeux HOUSE GAME Cameroun";
    description =
      "Jouez sur PS5, PS4, PC gaming, réalité virtuelle (VR), rétro gaming et Just Dance dans notre Gaming Center & espace Divertissement à Yaoundé, Cameroun.";
    keywords =
      "Gaming Center Yaoundé, Divertissement Yaoundé, Salle de jeux vidéo à Yaoundé, Gaming Center Cameroun, Réalité virtuelle Yaoundé";
    breadcrumbName = "Nos Activités";
  } else if (activeTab === "events") {
    title = "Divertissement & Événements Gaming Yaoundé (HG Event) | HOUSE GAME Cameroun";
    description =
      "Apéro Gaming, House Game Day, HG Challenge, Afro-Respawn et Fashion Week Otaku : vivez le meilleur du Divertissement gaming au Cameroun avec HOUSE GAME.";
    keywords =
      "Divertissement gaming Cameroun, Événements gaming Cameroun, HG Event Yaoundé, Apéro Gaming Yaoundé, HOUSE GAME Event";
    breadcrumbName = "HG Event";
  } else if (activeTab === "campus") {
    title = "HG Campus : Formation Gaming, Streaming & Métiers Numériques | HOUSE GAME";
    description =
      "Formez-vous aux métiers du jeu vidéo, du streaming, de la gestion eSport et du numérique au Cameroun avec l'académie HG Campus à Yaoundé.";
    keywords =
      "Formation gaming Cameroun, HG Campus Yaoundé, formation streaming eSport Cameroun, HOUSE GAME Campus";
    breadcrumbName = "HG Campus";
  } else if (activeTab === "service" || activeTab === "repair") {
    title = "Réparation Console de Jeux Yaoundé (PS5, PS4, Xbox, Manettes) | HG Service";
    description =
      "Atelier de réparation consoles à Yaoundé (HOUSE GAME) : port HDMI PS5/PS4, sticks anti-drift Hall Effect, nettoyage thermique et garantie 90 jours.";
    keywords =
      "Réparation console de jeux Yaoundé, Réparation PS5 Yaoundé, Réparation PS4 Cameroun, Réparation manette Yaoundé, HG Service";
    canonicalPath = "/reparation-console";
    breadcrumbName = "HG Service & Réparation";
  } else if (activeTab === "esport") {
    title = "Tournois eSport Cameroun, Licences & Classements | HOUSE GAME eSport";
    description =
      "Participez aux tournois eSport officiels au Cameroun (EA Sports FC, Tekken 8, Naruto) chez HOUSE GAME Yaoundé : inscriptions en ligne, cash prizes et classements.";
    keywords =
      "Tournois eSport Cameroun, eSport Cameroun, Tournoi gaming Cameroun, Compétition EA Sports FC Yaoundé, HOUSE GAME Esport";
    breadcrumbName = "Esport & Tournois";
  } else if (activeTab === "blog") {
    if (selectedArticle) {
      title = selectedArticle.seoTitle;
      description = selectedArticle.metaDescription;
      keywords = selectedArticle.keywords.join(", ");
      canonicalPath = getCanonicalPath("blog", { articleSlug: selectedArticle.slug });
      ogType = "article";
      breadcrumbName = selectedArticle.title;
    } else {
      title = "Actualités & Guides Gaming Cameroun (PS5, PS4, eSport, Yaoundé) | HOUSE GAME";
      description =
        "Conseils d'experts HOUSE GAME : où jouer aux jeux vidéo à Yaoundé, comment acheter une PS4/PS5 au Cameroun, meilleurs accessoires et agenda eSport.";
      keywords =
        "Actualités gaming Cameroun, Guide PS4 PS5 Cameroun, Où jouer jeux vidéo Yaoundé, Blog gaming Cameroun, HOUSE GAME";
      breadcrumbName = "Actualités & Guides";
    }
  } else if (activeTab === "ai-center") {
    title = "Administration IA | HOUSE GAME";
    description = "Console d'administration HOUSE GAME AI.";
    robots = "noindex, nofollow";
  } else if (activeTab === "stats") {
    title = "Statistiques Visiteurs | HOUSE GAME";
    description = "Tableau de bord audience et statistiques HOUSE GAME.";
    robots = "noindex, nofollow";
  } else if (customTabTitle) {
    title = `${customTabTitle} | HOUSE GAME Cameroun`;
    description = customTabDescription || description;
    breadcrumbName = customTabTitle;
  }

  const canonicalUrl = `${SITE_ORIGIN}${canonicalPath}`;

  // Apply document title & head tags
  document.title = title;
  upsertMetaTag("name", "description", description);
  upsertMetaTag("name", "keywords", keywords);
  upsertMetaTag("name", "robots", robots);
  upsertLinkTag("canonical", canonicalUrl);

  upsertMetaTag("property", "og:type", ogType);
  upsertMetaTag("property", "og:site_name", "HOUSE GAME CAMEROUN");
  upsertMetaTag("property", "og:locale", "fr_CM");
  upsertMetaTag("property", "og:title", title);
  upsertMetaTag("property", "og:description", description);
  upsertMetaTag("property", "og:url", canonicalUrl);
  upsertMetaTag("property", "og:image", ogImage);

  upsertMetaTag("name", "twitter:card", "summary_large_image");
  upsertMetaTag("name", "twitter:title", title);
  upsertMetaTag("name", "twitter:description", description);
  upsertMetaTag("name", "twitter:image", ogImage);

  // Build Schema.org @graph
  const graph: Record<string, any>[] = [
    {
      "@type": "Organization",
      "@id": `${SITE_ORIGIN}/#organization`,
      name: "HOUSE GAME SARL",
      alternateName: ["HOUSE GAME", "House Game Cameroun", "House Game Yaoundé"],
      url: SITE_ORIGIN,
      description:
        "House Game Cameroun à Yaoundé : Gaming Center, Boutique consoles & accessoires, compétitions eSport officielles, réparation atelier et Divertissement.",
      telephone: phone,
      email,
      logo: {
        "@type": "ImageObject",
        url: DEFAULT_OG_IMAGE,
      },
      address: {
        "@type": "PostalAddress",
        streetAddress: "Derrière Total Jouvence",
        addressLocality: "Yaoundé",
        addressRegion: "Centre",
        addressCountry: "CM",
      },
      ...(socialLinks.length > 0 ? { sameAs: socialLinks } : {}),
    },
    {
      "@type": ["EntertainmentBusiness", "Store"],
      "@id": `${SITE_ORIGIN}/#localbusiness`,
      name: "HOUSE GAME CAMEROUN",
      description:
        "Gaming Center, Boutique gaming (PS5, PS4, Xbox, Nintendo), tournois eSport officiels et espace de Divertissement à Yaoundé, Cameroun.",
      knowsAbout: ["Gaming Center", "Boutique Gaming", "eSport", "Divertissement", "Réparation Consoles"],
      url: SITE_ORIGIN,
      image: DEFAULT_OG_IMAGE,
      telephone: phone,
      email,
      priceRange: "FCFA",
      currenciesAccepted: "XAF",
      areaServed: {
        "@type": "City",
        name: "Yaoundé",
      },
      address: {
        "@type": "PostalAddress",
        streetAddress: "Derrière Total Jouvence",
        addressLocality: "Yaoundé",
        addressRegion: "Centre",
        addressCountry: "CM",
      },
      geo: {
        "@type": "GeoCoordinates",
        latitude: 3.848,
        longitude: 11.5021,
      },
      openingHoursSpecification: [
        {
          "@type": "OpeningHoursSpecification",
          dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
          opens: "08:30",
          closes: "20:00",
        },
      ],
      ...(socialLinks.length > 0 ? { sameAs: socialLinks } : {}),
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_ORIGIN}/#website`,
      url: SITE_ORIGIN,
      name: "HOUSE GAME CAMEROUN",
      description:
        "Portail officiel House Game Cameroun : Gaming Center, Boutique, eSport et Divertissement.",
      inLanguage: "fr-CM",
      publisher: { "@id": `${SITE_ORIGIN}/#organization` },
      potentialAction: {
        "@type": "SearchAction",
        target: `${SITE_ORIGIN}/boutique?q={search_term_string}`,
        "query-input": "required name=search_term_string",
      },
    },
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        {
          "@type": "ListItem",
          position: 1,
          name: "Accueil HOUSE GAME",
          item: `${SITE_ORIGIN}/`,
        },
        ...(activeTab !== "home"
          ? [
              {
                "@type": "ListItem",
                position: 2,
                name: breadcrumbName,
                item: canonicalUrl,
              },
            ]
          : []),
      ],
    },
  ];

  // Product / ItemList Schema on Shop
  if (activeTab === "shop") {
    if (selectedProduct) {
      const pSeo = getProductSeoMetadata(selectedProduct, shopInfo);
      const numericPrice = Number(String(selectedProduct.price || "").replace(/[^0-9]/g, ""));
      graph.push({
        "@type": "Product",
        name: selectedProduct.name,
        description: pSeo.detailedSeoCopy,
        sku: selectedProduct.id,
        category: selectedProduct.category || "Gaming",
        image: resolvePublicImageUrl(selectedProduct.image),
        brand: {
          "@type": "Brand",
          name: pSeo.brand,
        },
        offers: {
          "@type": "Offer",
          url: pSeo.canonicalUrl,
          priceCurrency: "XAF",
          price: numericPrice > 0 ? numericPrice : 0,
          availability: selectedProduct.inStock
            ? "https://schema.org/InStock"
            : "https://schema.org/PreOrder",
          itemCondition:
            selectedProduct.badge === "Occasion Révisée"
              ? "https://schema.org/RefurbishedCondition"
              : "https://schema.org/NewCondition",
          seller: { "@id": `${SITE_ORIGIN}/#organization` },
        },
      });
    } else if (products.length > 0) {
      graph.push({
        "@type": "ItemList",
        name: "Catalogue Boutique HOUSE GAME Cameroun",
        numberOfItems: Math.min(products.length, 24),
        itemListElement: products.slice(0, 24).map((p, idx) => {
          const numericPrice = Number(String(p.price || "").replace(/[^0-9]/g, ""));
          return {
            "@type": "ListItem",
            position: idx + 1,
            item: {
              "@type": "Product",
              name: p.name,
              description: (p.description || `${p.name} chez HOUSE GAME Yaoundé`).slice(0, 200),
              category: p.category || "Gaming",
              image: resolvePublicImageUrl(p.image),
              offers: {
                "@type": "Offer",
                priceCurrency: "XAF",
                price: numericPrice > 0 ? numericPrice : 0,
                availability: p.inStock ? "https://schema.org/InStock" : "https://schema.org/PreOrder",
                url: `${SITE_ORIGIN}${getCanonicalPath("shop", { product: p })}`,
              },
            },
          };
        }),
      });
    }
  }

  // Repair / Gaming Center Service Schema
  if (activeTab === "service" || activeTab === "repair") {
    graph.push({
      "@type": "Service",
      name: "Réparation et Maintenance de Consoles de Jeux à Yaoundé — HG Service",
      serviceType: "Réparation consoles PS5, PS4, Xbox, Nintendo et manettes",
      provider: { "@id": `${SITE_ORIGIN}/#organization` },
      areaServed: { "@type": "City", name: "Yaoundé" },
      hasOfferCatalog: {
        "@type": "OfferCatalog",
        name: "Forfaits Réparation Atelier HOUSE GAME",
        itemListElement: repairServices.slice(0, 12).map((srv) => ({
          "@type": "Offer",
          itemOffered: {
            "@type": "Service",
            name: srv.title,
            description: srv.description,
          },
        })),
      },
    });
  } else if (activeTab === "activities") {
    graph.push({
      "@type": "Service",
      name: "Espace Gaming Center, Réalité Virtuelle & Loisirs à Yaoundé — HOUSE GAME",
      serviceType: "Salle de jeux vidéo, PS5, PC Gaming, VR et Rétro Gaming",
      provider: { "@id": `${SITE_ORIGIN}/#organization` },
      areaServed: { "@type": "City", name: "Yaoundé" },
      hasOfferCatalog: {
        "@type": "OfferCatalog",
        name: "Activités HOUSE GAME Yaoundé",
        itemListElement: activities.slice(0, 12).map((act) => ({
          "@type": "Offer",
          itemOffered: {
            "@type": "Service",
            name: act.title,
            description: act.description,
          },
        })),
      },
    });
  }

  // Event & Esport Tournament Schema
  if (activeTab === "esport" && tournaments.length > 0) {
    tournaments.slice(0, 8).forEach((t) => {
      graph.push({
        "@type": "SportsEvent",
        name: `${t.title} — ${t.game}`,
        description: t.description || `Tournoi eSport ${t.game} organisé par HOUSE GAME au Cameroun. Cash Prize : ${t.cashPrize}.`,
        startDate: t.date || undefined,
        eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
        location: {
          "@type": "Place",
          name: t.location || "HOUSE GAME Arena",
          address: {
            "@type": "PostalAddress",
            streetAddress: "Derrière Total Jouvence",
            addressLocality: "Yaoundé",
            addressCountry: "CM",
          },
        },
        organizer: { "@id": `${SITE_ORIGIN}/#organization` },
      });
    });
  } else if (activeTab === "events") {
    const scheduledHg = hgEvents.filter((h) => h.hasScheduledEvent && h.nextEdition);
    scheduledHg.forEach((h) => {
      graph.push({
        "@type": "Event",
        name: h.nextEdition?.title || h.title,
        description: h.nextEdition?.description || h.definition,
        startDate: h.nextEdition?.date || undefined,
        location: {
          "@type": "Place",
          name: h.nextEdition?.location || "HOUSE GAME, Derrière Total Jouvence, Yaoundé",
          address: {
            "@type": "PostalAddress",
            streetAddress: "Derrière Total Jouvence",
            addressLocality: "Yaoundé",
            addressCountry: "CM",
          },
        },
        organizer: { "@id": `${SITE_ORIGIN}/#organization` },
      });
    });
    events.slice(0, 6).forEach((ev) => {
      graph.push({
        "@type": "Event",
        name: ev.title,
        description: ev.description,
        startDate: ev.date || undefined,
        location: {
          "@type": "Place",
          name: ev.location || "HOUSE GAME Yaoundé",
          address: {
            "@type": "PostalAddress",
            streetAddress: "Derrière Total Jouvence",
            addressLocality: "Yaoundé",
            addressCountry: "CM",
          },
        },
        organizer: { "@id": `${SITE_ORIGIN}/#organization` },
      });
    });
  }

  // BlogPosting Schema
  if (activeTab === "blog" && selectedArticle) {
    graph.push({
      "@type": "BlogPosting",
      headline: selectedArticle.title,
      description: selectedArticle.metaDescription,
      datePublished: selectedArticle.publishedAt,
      dateModified: selectedArticle.updatedAt,
      inLanguage: "fr-CM",
      mainEntityOfPage: canonicalUrl,
      image: DEFAULT_OG_IMAGE,
      keywords: selectedArticle.keywords.join(", "),
      author: {
        "@type": "Organization",
        name: "HOUSE GAME SARL",
      },
      publisher: { "@id": `${SITE_ORIGIN}/#organization` },
    });
  }

  // FAQPage Schema on strategic pages
  if (["home", "shop", "service", "repair", "esport", "blog"].includes(activeTab)) {
    const faqItems =
      activeTab === "blog" && selectedArticle?.faq?.length
        ? selectedArticle.faq
        : HOUSE_GAME_FAQS;
    graph.push({
      "@type": "FAQPage",
      mainEntity: faqItems.map((item) => ({
        "@type": "Question",
        name: item.question,
        acceptedAnswer: {
          "@type": "Answer",
          text: item.answer,
        },
      })),
    });
  }

  upsertDynamicJsonLd(graph);
}

// ==================== OPTIONAL GOOGLE ANALYTICS 4 (GA4) ====================
let gaInitialized = false;

export function initGoogleAnalytics() {
  if (typeof window === "undefined" || gaInitialized) return;
  const measurementId = (import.meta as any).env?.VITE_GA_MEASUREMENT_ID;
  if (!measurementId || !/^G-[A-Z0-9]+$/i.test(String(measurementId).trim())) {
    return;
  }
  const cleanId = String(measurementId).trim();
  gaInitialized = true;

  const w = window as any;
  w.dataLayer = w.dataLayer || [];
  w.gtag = function gtag() {
    w.dataLayer.push(arguments);
  };
  w.gtag("js", new Date());
  w.gtag("config", cleanId, { send_page_view: false });

  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(cleanId)}`;
  document.head.appendChild(script);
}

export function trackPageView(pagePath: string, pageTitle: string) {
  if (typeof window === "undefined") return;
  const measurementId = (import.meta as any).env?.VITE_GA_MEASUREMENT_ID;
  const w = window as any;
  if (measurementId && typeof w.gtag === "function") {
    w.gtag("event", "page_view", {
      page_path: pagePath,
      page_title: pageTitle,
    });
  }
}

export function findArticleBySlug(slug: string | null): SeoArticle | null {
  if (!slug) return null;
  return SEO_ARTICLES.find((a) => a.slug === slug) || null;
}

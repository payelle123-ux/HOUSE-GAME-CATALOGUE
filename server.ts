import express, { Request, Response } from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import net from "net";
import dns from "dns/promises";
import { fileURLToPath } from "url";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import dotenv from "dotenv";
import { initializeApp as initializeFirebaseApp, getApps as getFirebaseApps } from "firebase/app";
import {
  initializeFirestore as initializeClientFirestore,
  getFirestore as getClientFirestore,
  collection as fsCollection,
  doc as fsDoc,
  getDocs as fsGetDocs,
  getDoc as fsGetDoc,
  setDoc as fsSetDoc,
  limit as fsLimit,
  query as fsQuery,
  Firestore,
} from "firebase/firestore";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

app.use(express.json({ limit: "2mb" }));

// ==================== SERVER-SIDE GEMINI CLIENT ====================
const apiKey = process.env.GEMINI_API_KEY;
const ai = apiKey
  ? new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    })
  : null;

// ==================== FIREBASE CONFIG & FIRESTORE REST ====================
interface FirebaseClientConfig {
  projectId: string;
  apiKey: string;
  firestoreDatabaseId?: string;
}

let firebaseConfig: FirebaseClientConfig | null = null;
try {
  const cfgPath = path.resolve(__dirname, "firebase-applet-config.json");
  if (fs.existsSync(cfgPath)) {
    firebaseConfig = JSON.parse(fs.readFileSync(cfgPath, "utf8")) as FirebaseClientConfig;
  }
} catch (err) {
  console.warn("[HOUSE GAME AI] Impossible de lire firebase-applet-config.json :", err);
}

let serverDb: Firestore | null = null;
function getServerFirestore(): Firestore | null {
  if (serverDb) return serverDb;
  if (!firebaseConfig?.projectId || !firebaseConfig?.apiKey) return null;
  try {
    const fbApp = getFirebaseApps().length === 0 ? initializeFirebaseApp(firebaseConfig) : getFirebaseApps()[0];
    const databaseId =
      firebaseConfig.firestoreDatabaseId && firebaseConfig.firestoreDatabaseId !== "(default)"
        ? firebaseConfig.firestoreDatabaseId
        : undefined;
    try {
      serverDb = initializeClientFirestore(
        fbApp,
        { ignoreUndefinedProperties: true },
        databaseId
      );
    } catch {
      serverDb = databaseId ? getClientFirestore(fbApp, databaseId) : getClientFirestore(fbApp);
    }
    return serverDb;
  } catch (err) {
    console.warn("[HOUSE GAME AI] Impossible d'initialiser Firestore SDK :", err);
    return null;
  }
}

async function withTimeout<T>(promise: Promise<T>, ms: number, fallbackValue: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((resolve) => {
        timer = setTimeout(() => resolve(fallbackValue), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function rejectAfterTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_resolve, reject) => {
        timer = setTimeout(() => {
          const timeoutErr = new Error(`Timeout (${ms}ms) lors de ${label}`) as Error & {
            status?: number;
            code?: string;
          };
          timeoutErr.status = 504;
          timeoutErr.code = "UPSTREAM_TIMEOUT";
          reject(timeoutErr);
        }, ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

let serverReadQuotaCooldownUntil = 0;
let serverWriteQuotaCooldownUntil = 0;

function markServerQuotaIfError(err: unknown, kind: "read" | "write"): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  const code = String((err as any)?.code || "").toLowerCase();
  if (
    code === "resource-exhausted" ||
    msg.includes("resource-exhausted") ||
    msg.includes("quota limit exceeded") ||
    msg.includes("quota exceeded") ||
    msg.includes("429")
  ) {
    const until = Date.now() + 30 * 60_000;
    if (kind === "write" || msg.includes("write units")) {
      serverWriteQuotaCooldownUntil = Math.max(serverWriteQuotaCooldownUntil, until);
    } else {
      serverReadQuotaCooldownUntil = Math.max(serverReadQuotaCooldownUntil, until);
    }
    return true;
  }
  return false;
}

async function fetchFirestoreCollection(collectionName: string, pageSize = 150): Promise<any[]> {
  if (Date.now() < serverReadQuotaCooldownUntil) return [];
  const db = getServerFirestore();
  if (!db) return [];
  try {
    const q = fsQuery(fsCollection(db, collectionName), fsLimit(pageSize));
    const snap = await withTimeout(fsGetDocs(q), 4500, null as any);
    if (!snap) {
      console.warn(`[HOUSE GAME AI] Timeout lecture collection ${collectionName}`);
      return [];
    }
    const items: any[] = [];
    snap.forEach((docSnap: any) => {
      const data = docSnap.data();
      items.push({ id: docSnap.id, ...data });
    });
    return items;
  } catch (err) {
    if (!markServerQuotaIfError(err, "read")) {
      console.warn(`[HOUSE GAME AI] Erreur lecture collection ${collectionName}:`, err);
    }
    return [];
  }
}

async function fetchFirestoreDoc(collectionName: string, docId: string): Promise<Record<string, any> | null> {
  if (Date.now() < serverReadQuotaCooldownUntil) return null;
  const db = getServerFirestore();
  if (!db) return null;
  try {
    const snap = await withTimeout(fsGetDoc(fsDoc(db, collectionName, docId)), 4500, null as any);
    if (!snap || !snap.exists()) return null;
    return { id: snap.id, ...snap.data() };
  } catch (err) {
    if (!markServerQuotaIfError(err, "read")) {
      console.warn(`[HOUSE GAME AI] Erreur lecture document ${collectionName}/${docId}:`, err);
    }
    return null;
  }
}

async function upsertFirestoreDoc(collectionName: string, docId: string, payload: Record<string, any>): Promise<boolean> {
  if (Date.now() < serverWriteQuotaCooldownUntil) return false;
  const db = getServerFirestore();
  if (!db) return false;
  try {
    const cleanId = docId.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 128);
    const sanitized = JSON.parse(JSON.stringify(payload));
    await fsSetDoc(fsDoc(db, collectionName, cleanId), sanitized, { merge: true });
    return true;
  } catch (err) {
    if (!markServerQuotaIfError(err, "write")) {
      console.warn(`[HOUSE GAME AI] Erreur écriture ${collectionName}/${docId}:`, err);
    }
    return false;
  }
}

// ==================== LIVE KNOWLEDGE BASE ASSEMBLY ====================
interface KnowledgeSnapshot {
  builtAt: number;
  aiConfig: {
    enabled: boolean;
    assistantName: string;
    welcomeMessage: string;
    personalityTone: string;
    fallbackWhatsappMessage: string;
    whatsappGroupInviteUrl?: string;
  };
  shopInfo: Record<string, any>;
  products: any[];
  repairServices: any[];
  events: any[];
  hgEventsOfficial: any[];
  tournaments: any[];
  rankings: any[];
  activities: any[];
  venuePhotos: any[];
  teamMembers: any[];
  customKnowledge: any[];
  contextText: string;
}

const KNOWLEDGE_CACHE_TTL_MS = 45 * 60_000;
const KNOWLEDGE_STALE_TTL_MS = 6 * 60 * 60_000;
let cachedKnowledge: KnowledgeSnapshot | null = null;
let knowledgeRefreshInFlight: Promise<KnowledgeSnapshot> | null = null;

async function refreshLiveKnowledgeNow(): Promise<KnowledgeSnapshot> {
  if (knowledgeRefreshInFlight) return knowledgeRefreshInFlight;
  if (cachedKnowledge && Date.now() < serverReadQuotaCooldownUntil) {
    return cachedKnowledge;
  }
  knowledgeRefreshInFlight = (async () => {
    const now = Date.now();
    const [
      aiConfigDoc,
      shopInfoDoc,
      homeOverviewDoc,
      hgEventsDoc,
      products,
      repairServices,
      events,
      tournaments,
      rankings,
      activities,
      venuePhotos,
      teamMembers,
      customKnowledge,
    ] = await Promise.all([
      fetchFirestoreDoc("ai_config", "main"),
      fetchFirestoreDoc("settings", "housegame_info"),
      fetchFirestoreDoc("home_content", "overview"),
      fetchFirestoreDoc("home_content", "hg_events_official"),
      fetchFirestoreCollection("products", 150),
      fetchFirestoreCollection("repair_services", 80),
      fetchFirestoreCollection("events", 80),
      fetchFirestoreCollection("tournaments", 80),
      fetchFirestoreCollection("rankings", 80),
      fetchFirestoreCollection("activities", 50),
      fetchFirestoreCollection("venue_photos", 50),
      fetchFirestoreCollection("team_members", 50),
      fetchFirestoreCollection("ai_knowledge", 150),
    ]);

    const aiConfig = {
      enabled: aiConfigDoc?.enabled !== false,
      assistantName: aiConfigDoc?.assistantName || "HOUSE GAME AI",
      welcomeMessage:
        aiConfigDoc?.welcomeMessage ||
        "Bienvenue chez **HOUSE GAME** ! Je suis **HOUSE GAME AI**, votre guide officiel sur le site. Posez-moi vos questions sur **nos activités**, **nos services (atelier réparation, boutique, campus, événements, e-sport)** ou demandez-moi de vous orienter vers la bonne rubrique !",
      personalityTone: aiConfigDoc?.personalityTone || "dynamique_pro",
      fallbackWhatsappMessage:
        aiConfigDoc?.fallbackWhatsappMessage ||
        "Cette information précise n'est pas encore renseignée dans notre base officielle. Tu peux contacter directement notre équipe sur WhatsApp pour obtenir une réponse immédiate !",
      whatsappGroupInviteUrl: aiConfigDoc?.whatsappGroupInviteUrl || "",
    };

  const shopInfo = {
    name: shopInfoDoc?.name || "HOUSE GAME",
    slogan: shopInfoDoc?.slogan || "La qualité n'a pas de prix",
    phone: shopInfoDoc?.phone || "+237 658 413 269",
    whatsapp: shopInfoDoc?.whatsapp || "+237 658 413 269",
    email: shopInfoDoc?.email || "mankolo1974@gmail.com",
    address: shopInfoDoc?.address || "Derrière Total Jouvence",
    city: shopInfoDoc?.city || "Yaoundé - Cameroun",
    openingHours: shopInfoDoc?.openingHours || "Lundi - Samedi : 08h30 - 20h00",
    currency: shopInfoDoc?.currency || "FCFA",
    phonePayelle: shopInfoDoc?.phonePayelle || "",
    phoneGaetan: shopInfoDoc?.phoneGaetan || "",
    phoneFlorence: shopInfoDoc?.phoneFlorence || "",
    note: shopInfoDoc?.note || "",
  };

  const hgEventsOfficial = Array.isArray(hgEventsDoc?.items) ? hgEventsDoc.items : [];
  const activeCustomKnowledge = customKnowledge.filter((item) => item.isActive !== false);

  const lines: string[] = [];
  lines.push("=== 1. IDENTITÉ & COORDONNÉES OFFICIELLES HOUSE GAME ===");
  lines.push(`Nom : ${shopInfo.name} | Slogan : ${shopInfo.slogan}`);
  lines.push(`Adresse : ${shopInfo.address}, ${shopInfo.city}`);
  lines.push(`Horaires d'ouverture : ${shopInfo.openingHours}`);
  lines.push(`Téléphone / WhatsApp officiel : ${shopInfo.whatsapp}`);
  if (shopInfo.email) lines.push(`Email : ${shopInfo.email}`);
  if (shopInfo.phonePayelle || shopInfo.phoneGaetan || shopInfo.phoneFlorence) {
    lines.push(
      `Contacts équipe commerciale : ${[
        shopInfo.phonePayelle ? `Payelle (${shopInfo.phonePayelle})` : "",
        shopInfo.phoneGaetan ? `Gaëtan (${shopInfo.phoneGaetan})` : "",
        shopInfo.phoneFlorence ? `Florence (${shopInfo.phoneFlorence})` : "",
      ]
        .filter(Boolean)
        .join(", ")}`
    );
  }
  if (shopInfo.note) lines.push(`Note boutique : ${shopInfo.note}`);
  if (homeOverviewDoc?.aboutText) lines.push(`Présentation Qui sommes-nous : ${homeOverviewDoc.aboutText}`);
  if (homeOverviewDoc?.socialLinks) {
    const s = homeOverviewDoc.socialLinks;
    lines.push(
      `Réseaux sociaux : Facebook=${s.facebook || "non renseigné"}, Instagram=${s.instagram || "non renseigné"}, TikTok=${s.tiktok || "non renseigné"}`
    );
  }

  lines.push("\n=== 2. RUBRIQUES DU SITE WEB HOUSE GAME ===");
  lines.push(
    "- home (ACCUEIL) : Présentation générale, partenaires, réseaux sociaux et aperçu global.\n" +
      "- about (QUI SOMMES-NOUS) : Histoire de HOUSE GAME, galerie photos de la salle et équipe.\n" +
      "- shop (BOUTIQUE) : Catalogue consoles, manettes, jeux vidéo, accessoires, promotions, panier et commande WhatsApp.\n" +
      "- activities (NOS ACTIVITES) : Expériences sur place (VR, consoles next-gen PS5/Xbox, rétro gaming, Just Dance, espace coworking fibre).\n" +
      "- events (HG EVENT) : Événements officiels HOUSE GAME (Apéro Gaming, House Game Day, HG Challenge, Afro-Respawn, etc.).\n" +
      "- campus (HG CAMPUS) : Formations gaming, développement, design & ateliers numériques.\n" +
      "- service (HG SERVICE) : Réparation atelier, diagnostic, maintenance consoles & manettes, services numériques et abonnements.\n" +
      "- esport (ESPORT) : Tournois officiels, ESPORT LEAGUE 2026-2027, inscriptions en ligne, licences joueurs et classements.\n" +
      "- blog (ACTUALITÉS) : Articles, guides pratiques gaming, conseils réparation et actualités HOUSE GAME."
  );

  lines.push(`\n=== 3. BOUTIQUE & CATALOGUE PRODUITS (${products.length} articles) ===`);
  if (products.length === 0) {
    lines.push("Aucun article répertorié actuellement dans la base Firestore.");
  } else {
    for (const p of products.slice(0, 80)) {
      const stockLabel = p.inStock === false ? "Rupture de stock" : "En stock";
      const promoLabel = p.originalPrice ? ` (Prix barré : ${p.originalPrice} ${shopInfo.currency})` : "";
      const badgeLabel = p.badge ? ` [${p.badge}]` : "";
      const specsLabel = Array.isArray(p.specs) && p.specs.length > 0 ? ` | Specs: ${p.specs.join(", ")}` : "";
      lines.push(
        `- [ID:${p.id}] ${p.name}${badgeLabel} | Catégorie: ${p.category} | Prix: ${p.price} ${shopInfo.currency}${promoLabel} | Statut: ${stockLabel}${specsLabel} | Desc: ${String(p.description || "").slice(0, 180)}`
      );
    }
  }

  lines.push(`\n=== 4. ATELIER RÉPARATION & SERVICES (${repairServices.length} forfaits) ===`);
  if (repairServices.length === 0) {
    lines.push("Aucun forfait de réparation enregistré actuellement.");
  } else {
    for (const r of repairServices) {
      lines.push(
        `- ${r.title} (${r.category || "Atelier"}) | Prix: ${r.price} | Délai: ${r.delay} | ${String(r.description || "").slice(0, 160)}`
      );
    }
  }

  lines.push(`\n=== 5. ACTIVITÉS SUR PLACE (${activities.length}) ===`);
  for (const act of activities) {
    const priceText = act.price?.amount ? ` | Tarif: ${act.price.label || ""} ${act.price.amount} ${act.price.period || ""}` : "";
    lines.push(`- ${act.title} (${act.category})${priceText} : ${String(act.description || "").slice(0, 180)}`);
  }

  lines.push(`\n=== 6. COMPÉTITIONS & TOURNOIS ESPORT (${tournaments.length}) ===`);
  if (tournaments.length === 0) {
    lines.push("Aucun tournoi programmé actuellement.");
  } else {
    for (const t of tournaments) {
      lines.push(
        `- [ID:${t.id}] ${t.title} | Jeu: ${t.game} | Cash Prize: ${t.cashPrize} | Frais d'entrée: ${t.entryFee} | Date: ${t.date} à ${t.time} | Lieu: ${t.location} | Places: ${t.currentSlots || 0}/${t.maxSlots || "?"} | Plateforme: ${t.platform} | Statut: ${t.status}`
      );
    }
  }

  lines.push(`\n=== 7. CLASSEMENTS ESPORT PUBLIÉS (${rankings.filter((r) => r.isPublished).length}) ===`);
  for (const rk of rankings.filter((r) => r.isPublished)) {
    const rule = rk.scoringRule || {};
    const wPts = rule.winPoints ?? 3;
    const dPts = rule.drawPoints ?? 1;
    const lPts = rule.lossPoints ?? 0;
    const top3 = Array.isArray(rk.entries)
      ? rk.entries
          .slice(0, 5)
          .map((e: any) => `#${e.position} ${e.gamerTag} (${e.points ?? 0} pts, ${e.wins ?? 0}V-${e.draws ?? 0}N-${e.losses ?? 0}D)`)
          .join(" ; ")
      : "";
    lines.push(`- ${rk.tournamentTitle} (${rk.game}) [Barème: ${wPts}V/${dPts}N/${lPts}D] : Top classement -> ${top3 || "Classement en attente"}`);
  }

  lines.push(`\n=== 8. ÉVÉNEMENTS & HG EVENT (${events.length + hgEventsOfficial.length}) ===`);
  for (const ev of events) {
    lines.push(`- ${ev.title} | Date: ${ev.date} ${ev.time} | Lieu: ${ev.location} | Entrée: ${ev.entry} | Statut: ${ev.status}`);
  }
  for (const hgEv of hgEventsOfficial) {
    const nextInfo =
      hgEv.hasScheduledEvent && hgEv.nextEdition
        ? ` | PROCHAINE ÉDITION: ${hgEv.nextEdition.title} le ${hgEv.nextEdition.date} à ${hgEv.nextEdition.time} (${hgEv.nextEdition.location}) - Entrée: ${hgEv.nextEdition.entryFee || "À confirmer"}`
        : "";
    lines.push(`- Concept HG Event : ${hgEv.title} — ${String(hgEv.definition || "").slice(0, 150)}${nextInfo}`);
  }

  if (teamMembers.length > 0) {
    lines.push(`\n=== 9. ÉQUIPE HOUSE GAME (${teamMembers.length} membres) ===`);
    for (const m of teamMembers) {
      lines.push(`- ${m.name} : ${m.role}${m.department ? ` (${m.department})` : ""}`);
    }
  }

  if (venuePhotos.length > 0) {
    lines.push(`\n=== 10. ESPACES & GALERIE SALLE (${venuePhotos.length} photos) ===`);
    for (const vp of venuePhotos.slice(0, 12)) {
      lines.push(`- ${vp.title}${vp.subtitle ? ` : ${vp.subtitle}` : ""}`);
    }
  }

  if (activeCustomKnowledge.length > 0) {
    lines.push(`\n=== 11. BASE DE CONNAISSANCES PERSONNALISÉE ADMIN (${activeCustomKnowledge.length} entrées) ===`);
    for (const item of activeCustomKnowledge) {
      lines.push(`- [${String(item.category || "faq").toUpperCase()}] ${item.title} : ${item.content}`);
    }
  }

    const snapshot: KnowledgeSnapshot = {
      builtAt: now,
      aiConfig,
      shopInfo,
      products,
      repairServices,
      events,
      hgEventsOfficial,
      tournaments,
      rankings,
      activities,
      venuePhotos,
      teamMembers,
      customKnowledge: activeCustomKnowledge,
      contextText: lines.join("\n"),
    };

    cachedKnowledge = snapshot;
    return snapshot;
  })().finally(() => {
    knowledgeRefreshInFlight = null;
  });

  return knowledgeRefreshInFlight;
}

async function buildLiveKnowledgeContext(forceRefresh = false): Promise<KnowledgeSnapshot> {
  const now = Date.now();
  if (!forceRefresh && cachedKnowledge) {
    const age = now - cachedKnowledge.builtAt;
    if (age < KNOWLEDGE_CACHE_TTL_MS) {
      return cachedKnowledge;
    }
    if (age < KNOWLEDGE_STALE_TTL_MS) {
      // Stale-while-revalidate: serve immediately and refresh in background
      void refreshLiveKnowledgeNow().catch((err) =>
        console.warn("[HOUSE GAME AI] Background knowledge refresh error:", err)
      );
      return cachedKnowledge;
    }
  }
  return refreshLiveKnowledgeNow();
}

function getToneInstruction(tone: string): string {
  if (tone === "expert_gaming") {
    return "Adopte un ton d'expert gaming & e-sport passionné, précis sur le matériel et les compétitions, tout en restant courtois et professionnel.";
  }
  if (tone === "conseiller_commercial") {
    return "Adopte un ton de conseiller commercial chaleureux, orienté service client, clarté des prix, et accompagnement à la commande.";
  }
  return "Adopte un ton accueillant, dynamique, professionnel et passionné par l'univers gaming.";
}

function sanitizeChatContents(
  history: Array<{ sender: string; text: string }> | undefined,
  currentMessage: string,
  currentTab: string
): Array<{ role: "user" | "model"; parts: Array<{ text: string }> }> {
  const rawTurns: Array<{ role: "user" | "model"; text: string }> = [];

  if (Array.isArray(history)) {
    const recent = history.slice(-10);
    for (const item of recent) {
      const text = String(item?.text || "").trim();
      if (!text) continue;
      rawTurns.push({
        role: item?.sender === "user" ? "user" : "model",
        text: text.slice(0, 1500),
      });
    }
  }

  // Avoid duplicating the current message if the client included it at the end of history
  const normalizedCurrent = currentMessage.trim();
  while (
    rawTurns.length > 0 &&
    rawTurns[rawTurns.length - 1].role === "user" &&
    rawTurns[rawTurns.length - 1].text.trim() === normalizedCurrent
  ) {
    rawTurns.pop();
  }

  // Gemini requires contents to start with a "user" turn
  while (rawTurns.length > 0 && rawTurns[0].role === "model") {
    rawTurns.shift();
  }

  // Append current user turn with active tab context
  rawTurns.push({
    role: "user",
    text: `[Onglet actuel du visiteur : "${currentTab || "home"}"]\nMessage : ${normalizedCurrent}`,
  });

  // Merge consecutive turns of the same role so user/model alternate strictly
  const alternating: Array<{ role: "user" | "model"; parts: Array<{ text: string }> }> = [];
  for (const turn of rawTurns) {
    const prev = alternating[alternating.length - 1];
    if (prev && prev.role === turn.role) {
      prev.parts[0].text = `${prev.parts[0].text}\n\n${turn.text}`;
    } else {
      alternating.push({
        role: turn.role,
        parts: [{ text: turn.text }],
      });
    }
  }

  return alternating;
}

function classifyGeminiError(err: any): { status: number; code: string; message: string; retryable: boolean } {
  const rawStatus = Number(err?.status || err?.statusCode || err?.code || 0);
  const rawMsg = String(err?.message || "");
  const lower = rawMsg.toLowerCase();

  if (rawStatus === 400 || lower.includes("api_key_invalid") || lower.includes("invalid argument")) {
    if (lower.includes("api key") || lower.includes("api_key_invalid")) {
      return {
        status: 400,
        code: "API_KEY_INVALID",
        message: "Clé API Gemini invalide. Vérifiez GEMINI_API_KEY dans Settings > Secrets.",
        retryable: false,
      };
    }
    return {
      status: 400,
      code: "BAD_REQUEST",
      message: `Requête IA refusée : ${rawMsg.slice(0, 180)}`,
      retryable: false,
    };
  }
  if (rawStatus === 403 || lower.includes("permission_denied")) {
    return {
      status: 403,
      code: "PERMISSION_DENIED",
      message: "Accès Gemini refusé (403). Vérifiez la clé API dans Settings > Secrets.",
      retryable: false,
    };
  }
  if (rawStatus === 404 || lower.includes("not_found")) {
    return {
      status: 404,
      code: "MODEL_NOT_FOUND",
      message: "Modèle Gemini introuvable (404).",
      retryable: false,
    };
  }
  if (rawStatus === 429 || lower.includes("resource_exhausted") || lower.includes("quota")) {
    return {
      status: 429,
      code: "RESOURCE_EXHAUSTED",
      message: "Limite de requêtes IA temporairement atteinte. Réessayez dans quelques secondes ou contactez-nous sur WhatsApp.",
      retryable: true,
    };
  }
  if (rawStatus === 504 || rawStatus === 408 || lower.includes("timeout") || lower.includes("upstream_timeout")) {
    return {
      status: 504,
      code: "UPSTREAM_TIMEOUT",
      message: "La génération IA a mis plus de temps que prévu. Réessayez dans un instant.",
      retryable: true,
    };
  }
  if (rawStatus === 503 || lower.includes("unavailable") || lower.includes("high demand")) {
    return {
      status: 503,
      code: "SERVICE_UNAVAILABLE",
      message: "Le service IA connaît un pic de trafic temporaire. Réessayez dans un instant.",
      retryable: true,
    };
  }
  return {
    status: 502,
    code: "GEMINI_UPSTREAM_ERROR",
    message: "Le service IA met du temps à répondre ou est momentanément perturbé. Réessayez dans un instant.",
    retryable: true,
  };
}

async function generateChatWithRetry(params: {
  systemInstruction: string;
  contents: Array<{ role: "user" | "model"; parts: Array<{ text: string }> }>;
}) {
  if (!ai) throw new Error("Gemini client not initialized");

  const runModel = async (modelName: string) => {
    const config: Record<string, any> = {
      systemInstruction: params.systemInstruction,
      thinkingConfig: {
        thinkingLevel: modelName === "gemini-4-hydrogen" ? ThinkingLevel.LOW : ThinkingLevel.MINIMAL,
      },
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          reply: {
            type: Type.STRING,
            description: "Réponse naturelle, concise et professionnelle en français (Markdown léger autorisé avec **gras** et puces •).",
          },
          suggestedTab: {
            type: Type.STRING,
            enum: ["home", "about", "shop", "activities", "events", "campus", "service", "esport", "blog", "none"],
            description: "ID d'onglet recommandé parmi home, about, shop, activities, events, campus, service, esport, blog, ou 'none' si aucun.",
          },
          unanswered: {
            type: Type.BOOLEAN,
            description: "true si la réponse réelle manque dans la base de connaissances officielle.",
          },
          needsWhatsappHandoff: {
            type: Type.BOOLEAN,
            description: "true si une assistance humaine via WhatsApp est recommandée.",
          },
        },
        required: ["reply", "suggestedTab", "unanswered", "needsWhatsappHandoff"],
      },
    };

    return ai.models.generateContent({
      model: modelName,
      contents: params.contents,
      config,
    });
  };

  const attempts: Array<{ model: string; delayMs: number; timeoutMs: number }> = [
    { model: "gemini-4-hydrogen", delayMs: 0, timeoutMs: 16000 },
    { model: "gemini-3.5-flash-lite", delayMs: 250, timeoutMs: 12000 },
  ];

  let lastError: any = null;
  for (let i = 0; i < attempts.length; i++) {
    const { model, delayMs, timeoutMs } = attempts[i];
    if (delayMs > 0) {
      await new Promise((r) => setTimeout(r, delayMs));
    }
    try {
      return await rejectAfterTimeout(runModel(model), timeoutMs, `chat (${model})`);
    } catch (err: any) {
      lastError = err;
      const classified = classifyGeminiError(err);
      console.warn(
        `[HOUSE GAME AI] Essai ${i + 1}/${attempts.length} (${model}) échoué (${classified.code}):`,
        err?.message
      );
      if (!classified.retryable) throw err;
    }
  }
  throw lastError;
}

async function runHouseGameAiChat(params: {
  message: string;
  history?: Array<{ sender: string; text: string }>;
  currentTab?: string;
}) {
  const snapshot = await buildLiveKnowledgeContext(false);

  if (!snapshot.aiConfig.enabled) {
    return {
      status: 200,
      body: {
        disabled: true,
        reply: `L'assistant **${snapshot.aiConfig.assistantName}** est temporairement désactivé par l'administration. Pour toute demande immédiate, contacte notre équipe directement sur WhatsApp au **${snapshot.shopInfo.whatsapp}**.`,
        suggestedTab: null,
        unanswered: false,
        needsWhatsappHandoff: true,
        source: "config",
      },
    };
  }

  if (!ai) {
    return {
      status: 503,
      body: {
        error: "Service IA indisponible : la variable d'environnement GEMINI_API_KEY n'est pas configurée côté serveur.",
        code: "MISSING_GEMINI_API_KEY",
      },
    };
  }

  const systemInstruction = `Tu es ${snapshot.aiConfig.assistantName}, le conseiller virtuel et guide officiel de visite du site web de l'entreprise HOUSE GAME (Yaoundé, Cameroun).
${getToneInstruction(snapshot.aiConfig.personalityTone)}

RÔLE EXACT & PÉRIMÈTRE STRICT :
1. **Renseigner uniquement sur les activités et services de HOUSE GAME** :
   - **Activités sur place** (onglet \`activities\`) : salle de jeux next-gen (PS5, Xbox), réalité virtuelle (VR), rétro gaming, Just Dance, espace coworking & fibre.
   - **Services & Atelier** (onglet \`service\`) : réparation et maintenance de consoles et manettes, diagnostic technique, abonnements et services numériques.
   - **Boutique** (onglet \`shop\`) : vente de consoles, manettes, jeux vidéo, accessoires, promotions et commande via panier / WhatsApp (${snapshot.shopInfo.whatsapp}).
   - **Événements & Formations** (onglets \`events\` et \`campus\`) : événements HG Event et formations HG Campus.
   - **Arène E-Sport** (onglet \`esport\`) : ESPORT LEAGUE 2026-2027, compétitions, inscriptions, licences officielles et classements.
   - **Infos pratiques** (onglets \`home\`, \`about\`, \`blog\`) : adresse (${snapshot.shopInfo.address}, ${snapshot.shopInfo.city}), horaires (${snapshot.shopInfo.openingHours}), équipe, et actualités.
2. **Orienter activement l'internaute durant sa visite sur le site** :
   - À chaque question, explique clairement dans quelle rubrique du menu trouver l'information ou effectuer l'action en utilisant uniquement son nom lisible en français (ex. : **NOS ACTIVITÉS**, **HG SERVICE**, **BOUTIQUE**, **HG EVENT**, **HG CAMPUS**, **ESPORT**, **QUI SOMMES-NOUS**, **ACTUALITÉS**, **ACCUEIL** — n'affiche pas d'identifiant technique anglais comme activities ou service dans ta réponse écrite) et renseigne TOUJOURS le champ JSON \`suggestedTab\` avec l'identifiant correspondant (\`home\`, \`about\`, \`shop\`, \`activities\`, \`events\`, \`campus\`, \`service\`, \`esport\`, \`blog\`, ou \`none\` si aucune redirection n'est pertinente).
3. **Hors-sujet interdit** :
   - Si l'internaute pose une question sans lien avec HOUSE GAME, ses activités, ses services ou la navigation sur le site (ex: devoirs scolaires, programmation générale, politique, médecine, etc.), réponds poliment que ton rôle est uniquement de présenter les activités et services de HOUSE GAME et de le guider durant sa visite du site, puis propose-lui une rubrique utile.

RÈGLES STRICTES ANTI-HALLUCINATION (OBLIGATOIRES) :
1. Utilise EXCLUSIVEMENT les données factuelles ci-dessous issues de la base officielle HOUSE GAME en temps réel.
2. N'INVENTE JAMAIS de prix, produit, stock, horaire, promotion, tournoi, date ou téléphone absent du contexte.
3. Si une information précise sur HOUSE GAME demandée par l'internaute manque dans la base ci-dessous, indique-le honnêtement, mets "unanswered": true et "needsWhatsappHandoff": true, et invite à contacter l'équipe sur WhatsApp (${snapshot.shopInfo.whatsapp}).
4. Sois clair, accueillant, structuré (puces courtes avec •), et va droit au but en français.

BASE DE CONNAISSANCES OFFICIELLE EN TEMPS RÉEL :
${snapshot.contextText}`;

  const contents = sanitizeChatContents(params.history, params.message, params.currentTab || "home");

  const response = await generateChatWithRetry({
    systemInstruction,
    contents,
  });

  const rawText = (response.text || "{}").trim();
  let parsed: {
    reply?: string;
    suggestedTab?: string | null;
    unanswered?: boolean;
    needsWhatsappHandoff?: boolean;
  } = {};

  try {
    parsed = JSON.parse(rawText);
  } catch {
    const cleaned = rawText.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      parsed = {
        reply: rawText,
        suggestedTab: null,
        unanswered: false,
        needsWhatsappHandoff: false,
      };
    }
  }

  const validTabs = new Set(["home", "about", "shop", "activities", "events", "campus", "service", "esport", "blog"]);
  const suggestedTab = parsed.suggestedTab && validTabs.has(parsed.suggestedTab) ? parsed.suggestedTab : null;

  return {
    status: 200,
    body: {
      reply: parsed.reply || snapshot.aiConfig.fallbackWhatsappMessage,
      suggestedTab,
      unanswered: Boolean(parsed.unanswered),
      needsWhatsappHandoff: Boolean(parsed.needsWhatsappHandoff),
      source: "gemini",
      assistantName: snapshot.aiConfig.assistantName,
    },
  };
}

// ==================== HEALTH & KNOWLEDGE ENDPOINTS ====================
app.get("/api/health", (_req: Request, res: Response) => {
  res.json({
    status: "ok",
    aiEnabled: Boolean(ai),
    whatsappConfigured: Boolean(process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID),
    whatsappVerifyConfigured: Boolean(process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN),
    serverTime: new Date().toISOString(),
  });
});

app.post("/api/ai/knowledge/refresh", async (_req: Request, res: Response) => {
  try {
    const snapshot = await buildLiveKnowledgeContext(true);
    return res.json({
      ok: true,
      refreshedAt: snapshot.builtAt,
      counts: {
        products: snapshot.products.length,
        repairServices: snapshot.repairServices.length,
        events: snapshot.events.length + snapshot.hgEventsOfficial.length,
        tournaments: snapshot.tournaments.length,
        rankings: snapshot.rankings.length,
        activities: snapshot.activities.length,
        venuePhotos: snapshot.venuePhotos.length,
        teamMembers: snapshot.teamMembers.length,
        customKnowledge: snapshot.customKnowledge.length,
      },
    });
  } catch (err: any) {
    console.error("[HOUSE GAME AI] Refresh knowledge error:", err);
    return res.status(500).json({ error: "Impossible d'actualiser l'index IA", details: err?.message });
  }
});

// ==================== CHAT AI ENDPOINT ====================
app.post("/api/ai/chat", async (req: Request, res: Response) => {
  try {
    const { message, history = [], currentTab = "home" } = req.body || {};

    if (!message || typeof message !== "string" || !message.trim()) {
      return res.status(400).json({ error: "Message manquant" });
    }

    const result = await runHouseGameAiChat({
      message: message.trim().slice(0, 2000),
      history,
      currentTab,
    });

    return res.status(result.status).json(result.body);
  } catch (error: any) {
    const classified = classifyGeminiError(error);
    console.error("[HOUSE GAME AI] Chat error:", error);
    return res.status(classified.status).json({
      error: classified.message,
      code: classified.code,
      details: error?.message || "Erreur inconnue",
    });
  }
});

// ==================== MARKETING STUDIO AI ENDPOINT ====================
app.post("/api/ai/marketing/generate", async (req: Request, res: Response) => {
  try {
    if (!ai) {
      return res.status(503).json({
        error: "Service IA indisponible : GEMINI_API_KEY non configurée sur le serveur.",
        code: "MISSING_GEMINI_API_KEY",
      });
    }

    const {
      channel = "whatsapp_group",
      objective = "promo",
      tone = "Dynamique & Gamer",
      customBrief = "",
      selectedProductIds = [],
      selectedTournamentIds = [],
      selectedEventIds = [],
      clientContext = null,
    } = req.body || {};

    // Never block marketing generation on a cold 13-collection Firestore sweep if clientContext is available
    let snapshot: KnowledgeSnapshot | null = cachedKnowledge;
    if (!snapshot) {
      if (clientContext && typeof clientContext === "object") {
        snapshot = await withTimeout(buildLiveKnowledgeContext(false), 2200, null as any);
      } else {
        snapshot = await withTimeout(buildLiveKnowledgeContext(false), 4500, null as any);
      }
    } else if (Date.now() - snapshot.builtAt >= KNOWLEDGE_CACHE_TTL_MS) {
      void buildLiveKnowledgeContext(false).catch(() => {});
    }

    const fallbackShop = {
      name: clientContext?.shopInfo?.name || "HOUSE GAME",
      slogan: clientContext?.shopInfo?.slogan || "La qualité n'a pas de prix",
      address: clientContext?.shopInfo?.address || "Derrière Total Jouvence",
      city: clientContext?.shopInfo?.city || "Yaoundé - Cameroun",
      openingHours: clientContext?.shopInfo?.openingHours || "Lundi - Samedi : 08h30 - 20h00",
      whatsapp: clientContext?.shopInfo?.whatsapp || "+237 658 413 269",
      currency: clientContext?.shopInfo?.currency || "FCFA",
    };

    const shopInfo = snapshot?.shopInfo ? { ...fallbackShop, ...snapshot.shopInfo } : fallbackShop;
    const allProducts = Array.isArray(snapshot?.products) && snapshot.products.length > 0
      ? snapshot.products
      : Array.isArray(clientContext?.products)
      ? clientContext.products
      : [];
    const allTournaments = Array.isArray(snapshot?.tournaments) && snapshot.tournaments.length > 0
      ? snapshot.tournaments
      : Array.isArray(clientContext?.tournaments)
      ? clientContext.tournaments
      : [];
    const allEvents = Array.isArray(snapshot?.events) && snapshot.events.length > 0
      ? snapshot.events
      : Array.isArray(clientContext?.events)
      ? clientContext.events
      : [];
    const allRepairs = Array.isArray(snapshot?.repairServices) ? snapshot.repairServices : [];

    const pickedProducts = allProducts.filter(
      (p: any) => Array.isArray(selectedProductIds) && selectedProductIds.includes(p.id)
    );
    const pickedTournaments = allTournaments.filter(
      (t: any) => Array.isArray(selectedTournamentIds) && selectedTournamentIds.includes(t.id)
    );
    const pickedEvents = allEvents.filter(
      (e: any) => Array.isArray(selectedEventIds) && selectedEventIds.includes(e.id)
    );

    const focusBlock = [
      pickedProducts.length > 0
        ? `PRODUITS SÉLECTIONNÉS:\n${pickedProducts
            .map(
              (p: any) =>
                `- ${p.name} : ${p.price} ${shopInfo.currency}${p.originalPrice ? ` (au lieu de ${p.originalPrice})` : ""} | ${String(p.description || "").slice(0, 140)}`
            )
            .join("\n")}`
        : "",
      pickedTournaments.length > 0
        ? `TOURNOIS SÉLECTIONNÉS:\n${pickedTournaments
            .map((t: any) => {
              const sched =
                Array.isArray(t.schedule) && t.schedule.length > 0
                  ? ` | Journées: ${t.schedule.map((d: any) => `${d.round} le ${d.date} à ${d.timeOrPlace}`).join(", ")}`
                  : "";
              return `- ${t.title} (${t.game}) | Cash Prize: ${t.cashPrize} | Entrée: ${t.entryFee} | Date: ${t.date} ${t.time} | Lieu: ${t.location}${sched}`;
            })
            .join("\n")}`
        : "",
      pickedEvents.length > 0
        ? `ÉVÉNEMENTS SÉLECTIONNÉS:\n${pickedEvents
            .map((e: any) => `- ${e.title} | Date: ${e.date} ${e.time} | Lieu: ${e.location} | Entrée: ${e.entry}`)
            .join("\n")}`
        : "",
    ]
      .filter(Boolean)
      .join("\n\n");

    // Compact targeted context keeps prompt light (<3KB) so Gemini responds in ~1.5-3s instead of stalling
    const compactLines: string[] = [
      `Entreprise : ${shopInfo.name} (${shopInfo.slogan})`,
      `Adresse : ${shopInfo.address}, ${shopInfo.city}`,
      `Horaires : ${shopInfo.openingHours}`,
      `WhatsApp officiel : ${shopInfo.whatsapp}`,
    ];
    if (!focusBlock) {
      if (allProducts.length > 0) {
        compactLines.push(
          "Produits phares:\n" +
            allProducts
              .filter((p: any) => p.inStock !== false)
              .slice(0, 12)
              .map(
                (p: any) =>
                  `- ${p.name} (${p.category || "Boutique"}) : ${p.price} ${shopInfo.currency}${p.originalPrice ? ` (au lieu de ${p.originalPrice})` : ""}`
              )
              .join("\n")
        );
      }
      if (allTournaments.length > 0) {
        compactLines.push(
          "Tournois actifs:\n" +
            allTournaments
              .filter((t: any) => !t.isArchived)
              .slice(0, 6)
              .map(
                (t: any) =>
                  `- ${t.title} (${t.game}) | Cash Prize: ${t.cashPrize} | Entrée: ${t.entryFee} | Date: ${t.date} ${t.time}`
              )
              .join("\n")
        );
      }
      if (allRepairs.length > 0) {
        compactLines.push(
          "Atelier réparation:\n" +
            allRepairs
              .slice(0, 6)
              .map((r: any) => `- ${r.title} : ${r.price} (${r.delay})`)
              .join("\n")
        );
      }
      if (allEvents.length > 0) {
        compactLines.push(
          "Événements:\n" +
            allEvents
              .slice(0, 5)
              .map((e: any) => `- ${e.title} (${e.date}) - ${e.entry}`)
              .join("\n")
        );
      }
    }

    const channelRules: Record<string, string> = {
      whatsapp_group:
        "Format Message Groupe WhatsApp : percutant, aéré avec puces et gras WhatsApp (*texte*), appel à l'action clair vers l'adresse et le WhatsApp officiel.",
      facebook:
        "Format Post Facebook : storytelling engageant de 8 à 12 lignes max, clair sur les avantages, coordonnées et CTA commande/inscription.",
      tiktok:
        "Format Script & Légende TikTok : hook vidéo des 3 premières secondes + script court dynamique + légende virale avec hashtags gaming.",
      instagram:
        "Format Post/Reel Instagram : accroche visuelle forte, texte concis rythmé, appel à l'action en bio/DM/WhatsApp et hashtags ciblés.",
    };

    const prompt = `Rédige une publication marketing officielle pour HOUSE GAME (${shopInfo.address}, ${shopInfo.city}).
Canal ciblé : ${channel} (${channelRules[channel] || channelRules.whatsapp_group})
Objectif : ${objective}
Ton souhaité : ${tone}
Consigne complémentaire de l'administrateur : ${customBrief || "Aucune consigne supplémentaire."}

${focusBlock ? `ÉLÉMENTS PRIORITAIRES CHOISIS PAR L'ADMIN:\n${focusBlock}\n` : ""}
DONNÉES OFFICIELLES HOUSE GAME :
${compactLines.join("\n\n")}

RÈGLE ABSOLUE : N'invente aucun prix, aucune réduction chiffrée, aucune date ni aucun produit qui ne figurent pas dans les données ci-dessus. Inclue le contact WhatsApp officiel (${shopInfo.whatsapp}) et l'adresse (${shopInfo.address}).`;

    const runMarketingModel = async (modelName: string) =>
      ai.models.generateContent({
        model: modelName,
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        config: {
          thinkingConfig: {
            thinkingLevel: modelName === "gemini-4-hydrogen" ? ThinkingLevel.LOW : ThinkingLevel.MINIMAL,
          },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING, description: "Titre interne court de la campagne (max 100 caractères)." },
              content: { type: Type.STRING, description: "Texte complet prêt à être publié ou copié." },
              hashtags: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "Liste de 3 à 6 hashtags pertinents sans espaces.",
              },
              linkedEntityLabel: {
                type: Type.STRING,
                description: "Nom court du produit, tournoi ou événement mis en avant.",
              },
            },
            required: ["title", "content", "hashtags", "linkedEntityLabel"],
          },
        },
      });

    const attempts: Array<{ model: string; delayMs: number; timeoutMs: number }> = [
      { model: "gemini-4-hydrogen", delayMs: 0, timeoutMs: 15000 },
      { model: "gemini-3.5-flash-lite", delayMs: 250, timeoutMs: 12000 },
    ];

    let response: any = null;
    let lastError: any = null;
    for (let i = 0; i < attempts.length; i++) {
      const { model, delayMs, timeoutMs } = attempts[i];
      if (delayMs > 0) {
        await new Promise((r) => setTimeout(r, delayMs));
      }
      try {
        response = await rejectAfterTimeout(
          runMarketingModel(model),
          timeoutMs,
          `génération marketing (${model})`
        );
        break;
      } catch (err: any) {
        lastError = err;
        const classified = classifyGeminiError(err);
        console.warn(
          `[HOUSE GAME AI] Marketing essai ${i + 1}/${attempts.length} (${model}) échoué (${classified.code}):`,
          err?.message
        );
        if (!classified.retryable) throw err;
      }
    }
    if (!response) throw lastError;

    const rawText = (response.text || "{}").trim();
    let parsed: Record<string, any> = {};
    try {
      parsed = JSON.parse(rawText);
    } catch {
      const cleaned = rawText.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
      parsed = JSON.parse(cleaned || "{}");
    }
    return res.json({
      title: String(parsed.title || "Campagne HOUSE GAME").slice(0, 180),
      content: String(parsed.content || "").slice(0, 5000),
      hashtags: Array.isArray(parsed.hashtags) ? parsed.hashtags.slice(0, 10) : ["#HouseGame", "#GamingCameroun"],
      linkedEntityLabel: String(parsed.linkedEntityLabel || "HOUSE GAME"),
    });
  } catch (error: any) {
    const classified = classifyGeminiError(error);
    console.error("[HOUSE GAME AI] Marketing generation error:", error);
    return res.status(classified.status).json({
      error: classified.message,
      code: classified.code,
      details: error?.message || "Erreur inconnue",
    });
  }
});

// ==================== ADMIN SESSION & AUTHORIZATION ====================
const ADMIN_SESSION_SECRET = process.env.ADMIN_SESSION_SECRET || crypto.randomBytes(32).toString("hex");
const ADMIN_TOKEN_PREFIX = "hg_adm_";

function sha256Equal(a: string, b: string): boolean {
  const bufA = crypto.createHash("sha256").update(a).digest();
  const bufB = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(bufA, bufB);
}

function signAdminToken(actor: string, ttlMs = 12 * 60 * 60 * 1000): string {
  const payload = Buffer.from(
    JSON.stringify({
      actor,
      iat: Date.now(),
      exp: Date.now() + ttlMs,
    }),
    "utf8"
  ).toString("base64url");
  const sig = crypto.createHmac("sha256", ADMIN_SESSION_SECRET).update(payload).digest("base64url");
  return `${ADMIN_TOKEN_PREFIX}${payload}.${sig}`;
}

function verifyAdminToken(token: string): { ok: true; actor: string } | { ok: false } {
  if (!token.startsWith(ADMIN_TOKEN_PREFIX)) return { ok: false };
  const raw = token.slice(ADMIN_TOKEN_PREFIX.length);
  const dotIdx = raw.indexOf(".");
  if (dotIdx <= 0) return { ok: false };
  const payload = raw.slice(0, dotIdx);
  const sig = raw.slice(dotIdx + 1);
  const expectedSig = crypto.createHmac("sha256", ADMIN_SESSION_SECRET).update(payload).digest("base64url");
  if (!sha256Equal(sig, expectedSig)) return { ok: false };
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!parsed?.exp || Number(parsed.exp) < Date.now()) return { ok: false };
    return { ok: true, actor: String(parsed.actor || "admin") };
  } catch {
    return { ok: false };
  }
}

async function verifyFirebaseOperatorToken(
  idToken: string
): Promise<{ ok: true; email: string } | { ok: false; status: number; error: string }> {
  if (!firebaseConfig?.apiKey) {
    return { ok: false, status: 401, error: "Authentification Firebase indisponible sur le serveur." };
  }
  try {
    const lookupRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
      }
    );
    const lookupData = (await lookupRes.json().catch(() => ({}))) as any;
    const user = lookupData?.users?.[0];
    const email = String(user?.email || "").trim().toLowerCase();
    if (!lookupRes.ok || !email || user?.emailVerified !== true) {
      return { ok: false, status: 401, error: "Jeton opérateur Firebase invalide ou email non vérifié." };
    }
    if (email === "payelle123@gmail.com") {
      return { ok: true, email };
    }
    const roles = await fetchFirestoreCollection("ai_roles", 100);
    const matched = roles.find(
      (r: any) =>
        r?.active === true &&
        String(r?.email || "").trim().toLowerCase() === email &&
        (r?.role === "super_admin" || r?.role === "marketing_manager")
    );
    if (!matched) {
      return { ok: false, status: 403, error: "Droits Super Admin ou Marketing Manager requis." };
    }
    return { ok: true, email };
  } catch {
    return { ok: false, status: 401, error: "Impossible de vérifier la session Firebase." };
  }
}

async function requireMarketingAdminAuth(
  req: Request
): Promise<{ ok: true; actor: string } | { ok: false; status: number; error: string }> {
  const authHeader = String(req.headers.authorization || "");
  const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!bearer) {
    return {
      ok: false,
      status: 401,
      error: "Authentification administrateur requise. Reconnectez-vous dans l'Espace Pro.",
    };
  }
  if (bearer.startsWith(ADMIN_TOKEN_PREFIX)) {
    const verified = verifyAdminToken(bearer);
    if (verified.ok) return verified;
    return {
      ok: false,
      status: 401,
      error: "Session administrateur expirée. Déverrouillez à nouveau l'Espace Pro avec le code PIN.",
    };
  }
  const fbVerified = await verifyFirebaseOperatorToken(bearer);
  if (fbVerified.ok) {
    return { ok: true, actor: fbVerified.email };
  }
  const fbErr = fbVerified as { ok: false; status: number; error: string };
  return { ok: false, status: fbErr.status, error: fbErr.error };
}

app.post("/api/admin/session", async (req: Request, res: Response) => {
  try {
    const pin = String(req.body?.pin || "").trim();
    if (!pin || pin.length > 32) {
      return res.status(400).json({ ok: false, error: "Code PIN requis." });
    }
    const envPin = String(process.env.ADMIN_PIN || "").trim();
    const shopDoc = await fetchFirestoreDoc("settings", "housegame_info");
    const dbPin = String(shopDoc?.adminPin || "").trim();

    const validCandidates = new Set<string>();
    if (envPin) validCandidates.add(envPin);
    if (dbPin) validCandidates.add(dbPin);
    if (!envPin && !dbPin) validCandidates.add("4826");

    let matched = false;
    for (const candidate of validCandidates) {
      if (sha256Equal(pin, candidate)) {
        matched = true;
      }
    }
    if (!matched) {
      return res.status(401).json({ ok: false, error: "Code PIN administrateur incorrect." });
    }
    const token = signAdminToken("admin_pin");
    return res.json({ ok: true, token });
  } catch (err: any) {
    return res.status(500).json({ ok: false, error: err?.message || "Erreur création session admin." });
  }
});

// ==================== WHATSAPP BUSINESS CLOUD API & GROUP BRIDGE ====================
const GRAPH_API_VERSION = "v21.0";

function getWhatsappCredentials() {
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN || "";
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID || "";
  const verifyToken = process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || "";
  return {
    accessToken,
    phoneNumberId,
    verifyToken,
    configured: Boolean(accessToken && phoneNumberId),
  };
}

function getWhatsappGroupBridgeCredentials() {
  const webhookUrl = String(process.env.WHATSAPP_GROUP_WEBHOOK_URL || "").trim();
  const webhookToken = String(process.env.WHATSAPP_GROUP_WEBHOOK_TOKEN || "").trim();
  const groupId = String(process.env.WHATSAPP_GROUP_ID || "").trim();
  const provider = String(process.env.WHATSAPP_GROUP_PROVIDER || "auto").trim().toLowerCase();
  return {
    webhookUrl,
    webhookToken,
    groupId,
    provider,
    configured: Boolean(webhookUrl),
  };
}

function isDisallowedIpAddress(ipRaw: string): boolean {
  const ip = ipRaw.replace(/^\[|\]$/g, "").toLowerCase();
  if (ip === "::1" || ip === "::" || ip.startsWith("fe80:") || ip.startsWith("fc") || ip.startsWith("fd")) {
    return true;
  }
  const v4Mapped = ip.startsWith("::ffff:") ? ip.slice(7) : ip;
  if (net.isIPv4(v4Mapped)) {
    const parts = v4Mapped.split(".").map((n) => Number(n));
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }
  return false;
}

async function validateSafeOutboundWebhookUrl(rawUrl: string): Promise<{ ok: true; url: URL } | { ok: false; error: string }> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { ok: false, error: "URL WHATSAPP_GROUP_WEBHOOK_URL invalide." };
  }
  if (parsed.protocol !== "https:") {
    return { ok: false, error: "L'URL du pont WhatsApp Groupe doit impérativement utiliser HTTPS." };
  }
  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    return { ok: false, error: "Hôte local ou interne interdit pour le webhook WhatsApp Groupe." };
  }
  if (net.isIP(host) && isDisallowedIpAddress(host)) {
    return { ok: false, error: "Adresse IP privée ou de métadonnées interdite." };
  }
  try {
    const records = await dns.lookup(host, { all: true });
    if (!records.length || records.some((r) => isDisallowedIpAddress(r.address))) {
      return { ok: false, error: "L'hôte du pont WhatsApp résout vers une adresse IP privée interdite." };
    }
  } catch {
    return { ok: false, error: `Impossible de résoudre le nom de domaine du pont WhatsApp (${host}).` };
  }
  return { ok: true, url: parsed };
}

type ResolvedBridgeProvider = "whapi" | "evolution" | "greenapi" | "make_n8n";

function resolveWhatsappGroupProvider(webhookUrl: string, requestedProvider?: string): ResolvedBridgeProvider {
  const cleanReq = String(requestedProvider || "").trim().toLowerCase();
  if (cleanReq === "whapi" || cleanReq === "evolution" || cleanReq === "greenapi" || cleanReq === "make_n8n") {
    return cleanReq;
  }
  const lowerUrl = webhookUrl.toLowerCase();
  if (lowerUrl.includes("whapi.cloud")) return "whapi";
  if (lowerUrl.includes("/message/sendtext")) return "evolution";
  if (lowerUrl.includes("green-api.com") || lowerUrl.includes("/sendmessage/")) return "greenapi";
  return "make_n8n";
}

async function publishToWhatsappGroupBridge(params: {
  campaignId: string;
  title: string;
  content: string;
  hashtags?: string[];
  objective?: string;
  approvedBy?: string;
  groupName?: string;
  requestedProvider?: string;
}): Promise<{
  ok: boolean;
  status: number;
  provider: ResolvedBridgeProvider;
  externalMessageId?: string;
  error?: string;
}> {
  const bridge = getWhatsappGroupBridgeCredentials();
  const selectedProvider = resolveWhatsappGroupProvider(
    bridge.webhookUrl,
    bridge.provider !== "auto" ? bridge.provider : params.requestedProvider
  );

  if (!bridge.configured) {
    return {
      ok: false,
      status: 503,
      provider: selectedProvider,
      error:
        "Pont WhatsApp Groupe non configuré. Ajoutez WHATSAPP_GROUP_WEBHOOK_URL dans Settings > Secrets.",
    };
  }

  const urlCheck = await validateSafeOutboundWebhookUrl(bridge.webhookUrl);
  if (!urlCheck.ok) {
    return {
      ok: false,
      status: 400,
      provider: selectedProvider,
      error: (urlCheck as { ok: false; error: string }).error,
    };
  }
  const safeWebhookUrl = (urlCheck as { ok: true; url: URL }).url;

  const hashtagsClean = Array.isArray(params.hashtags)
    ? params.hashtags.map((h) => String(h).trim()).filter(Boolean).slice(0, 12)
    : [];
  const formattedMessage = [
    params.content.trim(),
    hashtagsClean.length > 0 ? `\n${hashtagsClean.join(" ")}` : "",
  ]
    .filter(Boolean)
    .join("\n")
    .slice(0, 4096);

  if (!formattedMessage) {
    return {
      ok: false,
      status: 400,
      provider: selectedProvider,
      error: "Contenu de campagne vide.",
    };
  }

  if (
    (selectedProvider === "whapi" || selectedProvider === "evolution" || selectedProvider === "greenapi") &&
    !bridge.groupId
  ) {
    return {
      ok: false,
      status: 400,
      provider: selectedProvider,
      error: `WHATSAPP_GROUP_ID manquant (ex: 120363xxxxxx@g.us) pour le fournisseur ${selectedProvider}.`,
    };
  }

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  let bodyPayload: Record<string, any>;

  if (selectedProvider === "whapi") {
    if (bridge.webhookToken) {
      headers.Authorization = `Bearer ${bridge.webhookToken}`;
    }
    bodyPayload = {
      to: bridge.groupId,
      body: formattedMessage,
    };
  } else if (selectedProvider === "evolution") {
    if (bridge.webhookToken) {
      headers.apikey = bridge.webhookToken;
      headers.Authorization = `Bearer ${bridge.webhookToken}`;
    }
    bodyPayload = {
      number: bridge.groupId,
      text: formattedMessage,
    };
  } else if (selectedProvider === "greenapi") {
    if (bridge.webhookToken) {
      headers.Authorization = `Bearer ${bridge.webhookToken}`;
    }
    bodyPayload = {
      chatId: bridge.groupId,
      message: formattedMessage,
    };
  } else {
    if (bridge.webhookToken) {
      headers.Authorization = `Bearer ${bridge.webhookToken}`;
      headers["X-Webhook-Token"] = bridge.webhookToken;
    }
    bodyPayload = {
      event: "campaign.approved",
      source: "house-game-ai-center",
      groupId: bridge.groupId || "",
      groupName: String(params.groupName || "").slice(0, 120),
      campaignId: String(params.campaignId || "").slice(0, 128),
      title: String(params.title || "").slice(0, 180),
      channel: "whatsapp_group",
      objective: String(params.objective || "").slice(0, 60),
      message: formattedMessage,
      text: formattedMessage,
      content: params.content.slice(0, 4000),
      hashtags: hashtagsClean,
      approvedBy: String(params.approvedBy || "admin").slice(0, 120),
      timestamp: Date.now(),
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(safeWebhookUrl.toString(), {
      method: "POST",
      headers,
      body: JSON.stringify(bodyPayload),
      redirect: "manual",
      signal: controller.signal,
    });
    const rawText = await res.text().catch(() => "");
    let parsed: any = {};
    if (rawText) {
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = { raw: rawText.slice(0, 300) };
      }
    }
    if (!res.ok) {
      const providerErr =
        parsed?.error?.message ||
        parsed?.message ||
        parsed?.error ||
        `Réponse HTTP ${res.status} du pont WhatsApp (${selectedProvider}).`;
      return {
        ok: false,
        status: res.status >= 400 && res.status < 600 ? res.status : 502,
        provider: selectedProvider,
        error: String(providerErr).slice(0, 300),
      };
    }

    const externalMessageId = String(
      parsed?.message?.id || parsed?.idMessage || parsed?.key?.id || parsed?.id || ""
    ).slice(0, 180);

    return {
      ok: true,
      status: 200,
      provider: selectedProvider,
      externalMessageId: externalMessageId || undefined,
    };
  } catch (err: any) {
    return {
      ok: false,
      status: err?.name === "AbortError" ? 504 : 502,
      provider: selectedProvider,
      error:
        err?.name === "AbortError"
          ? "Délai dépassé lors de la connexion au pont WhatsApp Groupe."
          : `Erreur réseau vers le pont WhatsApp : ${err?.message || "inconnue"}`,
    };
  } finally {
    clearTimeout(timer);
  }
}

async function sendOfficialWhatsappText(toPhone: string, bodyText: string) {
  const creds = getWhatsappCredentials();
  if (!creds.configured) {
    return {
      ok: false,
      status: 503,
      error: "Identifiants Meta WhatsApp Business Cloud API non configurés (WHATSAPP_ACCESS_TOKEN et WHATSAPP_PHONE_NUMBER_ID requis).",
    };
  }

  const normalizedTo = toPhone.replace(/[^0-9]/g, "");
  if (!normalizedTo || normalizedTo.length < 8) {
    return {
      ok: false,
      status: 400,
      error: "Numéro destinataire WhatsApp invalide (format international requis, ex: 237658413269).",
    };
  }

  const endpoint = `https://graph.facebook.com/${GRAPH_API_VERSION}/${encodeURIComponent(creds.phoneNumberId)}/messages`;
  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${creds.accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: normalizedTo,
      type: "text",
      text: {
        preview_url: false,
        body: bodyText.slice(0, 4096),
      },
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    return {
      ok: false,
      status: res.status,
      error: data?.error?.message || "Échec de l'envoi via Meta Graph API",
      details: data,
    };
  }

  return { ok: true, status: 200, data };
}

app.get("/api/whatsapp/status", (_req: Request, res: Response) => {
  const creds = getWhatsappCredentials();
  const groupCreds = getWhatsappGroupBridgeCredentials();
  res.json({
    connected: creds.configured,
    hasAccessToken: Boolean(creds.accessToken),
    hasPhoneNumberId: Boolean(creds.phoneNumberId),
    hasVerifyToken: Boolean(creds.verifyToken),
    webhookPath: "/api/whatsapp/webhook",
    graphApiVersion: GRAPH_API_VERSION,
    groupBridge: {
      configured: groupCreds.configured,
      hasWebhookUrl: Boolean(groupCreds.webhookUrl),
      hasWebhookToken: Boolean(groupCreds.webhookToken),
      hasGroupId: Boolean(groupCreds.groupId),
      provider: resolveWhatsappGroupProvider(groupCreds.webhookUrl, groupCreds.provider),
      envProvider: groupCreds.provider || "auto",
    },
  });
});

// Admin Auto-Publish Approved Campaign to WhatsApp Group Bridge
app.post("/api/whatsapp/group/publish", async (req: Request, res: Response) => {
  try {
    const authCheck = await requireMarketingAdminAuth(req);
    if (!authCheck.ok) {
      const denied = authCheck as { ok: false; status: number; error: string };
      return res.status(denied.status).json({ ok: false, error: denied.error });
    }
    const actor = (authCheck as { ok: true; actor: string }).actor;

    const {
      campaignId = "",
      title = "Campagne HOUSE GAME",
      content = "",
      hashtags = [],
      objective = "",
      approvedBy = actor,
      groupName = "",
      provider = "auto",
    } = req.body || {};

    if (!content || typeof content !== "string" || !content.trim()) {
      return res.status(400).json({ ok: false, error: "Le contenu de la campagne est requis." });
    }

    const result = await publishToWhatsappGroupBridge({
      campaignId: String(campaignId),
      title: String(title),
      content: String(content),
      hashtags: Array.isArray(hashtags) ? hashtags : [],
      objective: String(objective),
      approvedBy: String(approvedBy),
      groupName: String(groupName),
      requestedProvider: String(provider),
    });

    if (!result.ok) {
      return res.status(result.status).json({
        ok: false,
        provider: result.provider,
        error: result.error,
      });
    }

    return res.json({
      ok: true,
      provider: result.provider,
      externalMessageId: result.externalMessageId,
      publishedAt: Date.now(),
    });
  } catch (err: any) {
    return res.status(500).json({ ok: false, error: err?.message || "Erreur publication groupe WhatsApp." });
  }
});

// Admin Test WhatsApp Group Bridge Connection
app.post("/api/whatsapp/group/test", async (req: Request, res: Response) => {
  try {
    const authCheck = await requireMarketingAdminAuth(req);
    if (!authCheck.ok) {
      const denied = authCheck as { ok: false; status: number; error: string };
      return res.status(denied.status).json({ ok: false, error: denied.error });
    }
    const actor = (authCheck as { ok: true; actor: string }).actor;

    const { groupName = "", provider = "auto" } = req.body || {};
    const testMessage =
      "✅ *[TEST HOUSE GAME]* Connexion automatique au groupe WhatsApp opérationnelle ! Les prochaines campagnes approuvées dans Studio Marketing seront publiées ici automatiquement.";

    const result = await publishToWhatsappGroupBridge({
      campaignId: `test_${Date.now()}`,
      title: "Test Pont Groupe WhatsApp",
      content: testMessage,
      hashtags: ["#HouseGame", "#TestConnexion"],
      objective: "connection_test",
      approvedBy: actor,
      groupName: String(groupName),
      requestedProvider: String(provider),
    });

    if (!result.ok) {
      return res.status(result.status).json({
        ok: false,
        provider: result.provider,
        error: result.error,
      });
    }

    return res.json({
      ok: true,
      provider: result.provider,
      externalMessageId: result.externalMessageId,
    });
  } catch (err: any) {
    return res.status(500).json({ ok: false, error: err?.message || "Erreur test pont groupe WhatsApp." });
  }
});

// Meta Webhook Verification
app.get("/api/whatsapp/webhook", (req: Request, res: Response) => {
  const creds = getWhatsappCredentials();
  const mode = req.query["hub.mode"];
  const token = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];

  if (!creds.verifyToken) {
    return res.status(503).send("WHATSAPP_WEBHOOK_VERIFY_TOKEN non configuré");
  }

  if (mode === "subscribe" && token === creds.verifyToken) {
    return res.status(200).send(String(challenge || ""));
  }

  return res.sendStatus(403);
});

// Meta Webhook Incoming 1-to-1 Messages
app.post("/api/whatsapp/webhook", async (req: Request, res: Response) => {
  try {
    const entry = req.body?.entry?.[0];
    const changes = entry?.changes?.[0];
    const value = changes?.value;
    const messageObj = value?.messages?.[0];
    const contactObj = value?.contacts?.[0];

    if (!messageObj || messageObj.type !== "text") {
      return res.sendStatus(200);
    }

    const fromPhone = String(messageObj.from || "").replace(/[^0-9]/g, "");
    const incomingText = String(messageObj.text?.body || "").trim();
    const senderName = String(contactObj?.profile?.name || `WhatsApp +${fromPhone}`).slice(0, 110);

    if (!fromPhone || !incomingText) {
      return res.sendStatus(200);
    }

    const convId = `wa_${fromPhone}`.slice(0, 120);
    const existingConv = await fetchFirestoreDoc("ai_conversations", convId);
    const existingMessages = Array.isArray(existingConv?.messages) ? existingConv.messages : [];

    const aiResult = await runHouseGameAiChat({
      message: incomingText,
      history: existingMessages.slice(-6).map((m: any) => ({ sender: m.sender, text: m.text })),
      currentTab: "whatsapp",
    });

    const now = Date.now();
    const userMsg = {
      id: `wa_u_${now}`,
      sender: "user",
      text: incomingText.slice(0, 2000),
      timestamp: now,
    };

    const replyText =
      aiResult.status === 200 && aiResult.body?.reply
        ? String(aiResult.body.reply)
        : "Merci pour votre message chez HOUSE GAME ! Notre assistant IA est momentanément indisponible, un conseiller va vous répondre très vite.";

    const aiMsg = {
      id: `wa_a_${now + 1}`,
      sender: "ai",
      text: replyText.slice(0, 3000),
      timestamp: now + 1,
      unanswered: Boolean(aiResult.body?.unanswered),
      needsWhatsappHandoff: Boolean(aiResult.body?.needsWhatsappHandoff),
      source: "gemini",
    };

    const updatedMessages = [...existingMessages, userMsg, aiMsg].slice(-150);
    const prevUnanswered = Array.isArray(existingConv?.unansweredQuestions) ? existingConv.unansweredQuestions : [];
    const unansweredQuestions = aiResult.body?.unanswered
      ? [...prevUnanswered, incomingText.slice(0, 240)].slice(-30)
      : prevUnanswered;

    await upsertFirestoreDoc("ai_conversations", convId, {
      id: convId,
      visitorLabel: senderName,
      channel: "whatsapp",
      status: aiResult.body?.needsWhatsappHandoff ? "transferred" : "active",
      startedAt: existingConv?.startedAt || now,
      updatedAt: now,
      messageCount: updatedMessages.length,
      hasUnanswered: unansweredQuestions.length > 0,
      unansweredQuestions,
      messages: updatedMessages,
    });

    // Send 1-to-1 reply via official Cloud API if credentials configured
    await sendOfficialWhatsappText(fromPhone, replyText.replace(/\*\*/g, "*"));

    return res.sendStatus(200);
  } catch (err) {
    console.error("[HOUSE GAME AI] WhatsApp webhook error:", err);
    return res.sendStatus(200);
  }
});

// Admin 1-to-1 Official Cloud API Send Endpoint
app.post("/api/whatsapp/send", async (req: Request, res: Response) => {
  try {
    const authCheck = await requireMarketingAdminAuth(req);
    if (!authCheck.ok) {
      const denied = authCheck as { ok: false; status: number; error: string };
      return res.status(denied.status).json({ error: denied.error });
    }

    const { recipientPhone, message } = req.body || {};
    if (!recipientPhone || !message) {
      return res.status(400).json({ error: "Numéro destinataire et message requis." });
    }

    const result = await sendOfficialWhatsappText(String(recipientPhone), String(message));
    if (!result.ok) {
      return res.status(result.status).json({ error: result.error, details: result.details });
    }
    return res.json({ ok: true, data: result.data });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Erreur WhatsApp Cloud API" });
  }
});

// ==================== SEO ROUTES (/robots.txt, /sitemap.xml, SSR META) ====================
const CANONICAL_ORIGIN = "https://housegame237.com";

const STATIC_SEO_ARTICLE_SLUGS = [
  {
    slug: "ou-jouer-jeux-video-yaounde",
    title: "Où jouer aux jeux vidéo à Yaoundé ? Gaming Center HOUSE GAME",
    description:
      "Vous cherchez une salle de jeux vidéo à Yaoundé ? Découvrez HOUSE GAME derrière Total Jouvence : PS5, VR, PC, rétro gaming et tournois eSport au Cameroun.",
  },
  {
    slug: "ou-acheter-ps4-ps5-cameroun",
    title: "Vente PS4 & PS5 au Cameroun : Guide d'achat sûr | HOUSE GAME Yaoundé",
    description:
      "Où acheter une PS4 ou PS5 au Cameroun sans mauvaise surprise ? Conseils pour vérifier l'état de la console, la garantie et commander chez HOUSE GAME Yaoundé.",
  },
  {
    slug: "meilleurs-accessoires-gaming-cameroun",
    title: "Accessoires Gaming Cameroun : Manettes, Casques & Setups | HOUSE GAME",
    description:
      "Découvrez les indispensables accessoires gaming au Cameroun : manettes PS5/PS4 officielles, casques, câbles HDMI haute vitesse et créations custom chez HOUSE GAME.",
  },
  {
    slug: "comment-choisir-console-playstation-ps3-ps4-ps5",
    title: "Choisir sa PlayStation (PS3, PS4 ou PS5) au Cameroun | HOUSE GAME",
    description:
      "PS3, PS4 Slim/Pro ou PS5 : comparatif clair pour choisir la meilleure console PlayStation selon votre budget et vos jeux au Cameroun avec HOUSE GAME.",
  },
  {
    slug: "evenements-esport-cameroun",
    title: "Tournois & Événements eSport Cameroun | Arène HOUSE GAME Yaoundé",
    description:
      "Participez aux tournois eSport au Cameroun : EA Sports FC, Tekken 8, cash prizes, licence joueur officielle et classements en direct chez HOUSE GAME Yaoundé.",
  },
  {
    slug: "rejoindre-communaute-gaming-yaounde",
    title: "Communauté Gaming & eSport à Yaoundé | Rejoindre HOUSE GAME",
    description:
      "Progresser en e-sport, participer aux événements geek, apprendre avec HG Campus et partager votre passion : découvrez la communauté HOUSE GAME à Yaoundé.",
  },
];

function seoSlugify(input: string): string {
  return String(input || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 70);
}

function escapeXml(str: string): string {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function escapeHtmlAttr(str: string): string {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function resolveRouteSeoMeta(reqPath: string) {
  const cleanPath = (reqPath || "/").split("?")[0].replace(/\/+$/, "") || "/";

  if (cleanPath.startsWith("/actualites/")) {
    const slug = decodeURIComponent(cleanPath.slice("/actualites/".length));
    const found = STATIC_SEO_ARTICLE_SLUGS.find((a) => a.slug === slug);
    if (found) {
      return {
        title: found.title,
        description: found.description,
        canonical: `${CANONICAL_ORIGIN}/actualites/${encodeURIComponent(found.slug)}`,
      };
    }
  }

  const routeMap: Record<string, { title: string; description: string }> = {
    "/": {
      title: "HOUSE GAME Cameroun – Gaming Center, Boutique, eSport & Divertissement",
      description:
        "House Game Cameroun à Yaoundé : Gaming Center (PS5, VR, PC), Boutique consoles & accessoires, tournois eSport officiels et Divertissement gaming.",
    },
    "/qui-sommes-nous": {
      title: "Qui sommes-nous ? Gaming Center & Divertissement | HOUSE GAME Cameroun",
      description:
        "Découvrez HOUSE GAME SARL à Yaoundé : Gaming Center, Boutique consoles, tournois eSport, réparation atelier et espace de Divertissement au Cameroun.",
    },
    "/boutique": {
      title: "Boutique Jeux Vidéo Cameroun : PS5, PS4, PS3, Xbox & Accessoires | HOUSE GAME",
      description:
        "Achetez vos consoles PS5, PS4, PS3, Xbox, Nintendo, manettes officielles, jeux vidéo et accessoires gaming certifiés à Yaoundé chez HOUSE GAME Cameroun.",
    },
    "/activites": {
      title: "Gaming Center Yaoundé & Divertissement | Salle de Jeux HOUSE GAME Cameroun",
      description:
        "Jouez sur PS5, PS4, PC gaming, réalité virtuelle (VR), rétro gaming et Just Dance dans notre Gaming Center & espace Divertissement à Yaoundé, Cameroun.",
    },
    "/evenements": {
      title: "Divertissement & Événements Gaming Yaoundé (HG Event) | HOUSE GAME Cameroun",
      description:
        "Apéro Gaming, House Game Day, HG Challenge, Afro-Respawn et Fashion Week Otaku : vivez le meilleur du Divertissement gaming au Cameroun avec HOUSE GAME.",
    },
    "/campus": {
      title: "HG Campus : Formation Gaming, Streaming & Métiers Numériques | HOUSE GAME",
      description:
        "Formez-vous aux métiers du jeu vidéo, du streaming, de la gestion eSport et du numérique au Cameroun avec l'académie HG Campus à Yaoundé.",
    },
    "/reparation-console": {
      title: "Réparation Console de Jeux Yaoundé (PS5, PS4, Xbox, Manettes) | HG Service",
      description:
        "Atelier de réparation consoles à Yaoundé (HOUSE GAME) : port HDMI PS5/PS4, sticks anti-drift Hall Effect, nettoyage thermique et garantie 90 jours.",
    },
    "/esport": {
      title: "Tournois eSport Cameroun, Licences & Classements | HOUSE GAME eSport",
      description:
        "Participez aux tournois eSport officiels au Cameroun (EA Sports FC, Tekken 8, Naruto) chez HOUSE GAME Yaoundé : inscriptions en ligne, cash prizes et classements.",
    },
    "/actualites": {
      title: "Actualités & Guides Gaming Cameroun (PS5, PS4, eSport, Yaoundé) | HOUSE GAME",
      description:
        "Conseils d'experts HOUSE GAME : où jouer aux jeux vidéo à Yaoundé, comment acheter une PS4/PS5 au Cameroun, meilleurs accessoires et agenda eSport.",
    },
  };

  const matched = routeMap[cleanPath.toLowerCase()];
  if (matched) {
    return {
      title: matched.title,
      description: matched.description,
      canonical: `${CANONICAL_ORIGIN}${cleanPath === "/" ? "/" : cleanPath}`,
    };
  }

  return null;
}

function injectSeoMetaIntoHtml(html: string, reqPath: string): string {
  const meta = resolveRouteSeoMeta(reqPath);
  if (!meta) return html;
  const safeTitle = escapeHtmlAttr(meta.title);
  const safeDesc = escapeHtmlAttr(meta.description);
  const safeCanon = escapeHtmlAttr(meta.canonical);

  return html
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`)
    .replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="description" content="${safeDesc}" />`
    )
    .replace(
      /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
      `<link rel="canonical" href="${safeCanon}" />`
    )
    .replace(
      /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:url" content="${safeCanon}" />`
    )
    .replace(
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:title" content="${safeTitle}" />`
    )
    .replace(
      /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:description" content="${safeDesc}" />`
    )
    .replace(
      /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:title" content="${safeTitle}" />`
    )
    .replace(
      /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:description" content="${safeDesc}" />`
    );
}

// ==================== ESPORT PARTNER LOGOS PERSISTENT MIRROR ====================
interface PartnerLogoSlot {
  name: string;
  logoUrl: string;
}
const PARTNER_LOGOS_CACHE_FILE = path.resolve(__dirname, ".hg_esport_partner_logos.json");
let memPartnerLogosCache: PartnerLogoSlot[] | null = null;

function sanitizePartnerLogosPayload(raw: unknown): PartnerLogoSlot[] {
  const arr = Array.isArray(raw) ? raw : [];
  return [0, 1, 2].map((i) => {
    const item = arr[i] as Partial<PartnerLogoSlot> | undefined;
    return {
      name: typeof item?.name === "string" ? item.name.slice(0, 60) : "",
      logoUrl: typeof item?.logoUrl === "string" ? item.logoUrl : "",
    };
  });
}

function readPartnerLogosDiskCache(): PartnerLogoSlot[] | null {
  if (memPartnerLogosCache && memPartnerLogosCache.some((p) => Boolean(p.logoUrl))) {
    return memPartnerLogosCache;
  }
  try {
    if (fs.existsSync(PARTNER_LOGOS_CACHE_FILE)) {
      const raw = JSON.parse(fs.readFileSync(PARTNER_LOGOS_CACHE_FILE, "utf8"));
      const normalized = sanitizePartnerLogosPayload(raw?.partnerLogos ?? raw);
      if (normalized.some((p) => Boolean(p.logoUrl))) {
        memPartnerLogosCache = normalized;
        return normalized;
      }
    }
  } catch {
    // ignore disk read errors
  }
  return null;
}

function writePartnerLogosDiskCache(logos: PartnerLogoSlot[]): void {
  const normalized = sanitizePartnerLogosPayload(logos);
  memPartnerLogosCache = normalized;
  try {
    fs.writeFileSync(
      PARTNER_LOGOS_CACHE_FILE,
      JSON.stringify({ partnerLogos: normalized, updatedAt: Date.now() }),
      "utf8"
    );
  } catch {
    // ignore disk write errors
  }
}

app.get("/api/esport/partner-logos", async (_req: Request, res: Response) => {
  try {
    const cached = readPartnerLogosDiskCache();
    if (cached) {
      res.json({ ok: true, partnerLogos: cached, source: "cache" });
      return;
    }
    const dedicated = await fetchFirestoreDoc("settings", "esport_partner_logos");
    if (dedicated && Array.isArray(dedicated.partnerLogos)) {
      const norm = sanitizePartnerLogosPayload(dedicated.partnerLogos);
      if (norm.some((p) => Boolean(p.logoUrl))) {
        writePartnerLogosDiskCache(norm);
        res.json({ ok: true, partnerLogos: norm, source: "firestore" });
        return;
      }
    }
    const banner = await fetchFirestoreDoc("settings", "esport_banner_config");
    if (banner && Array.isArray(banner.partnerLogos)) {
      const norm = sanitizePartnerLogosPayload(banner.partnerLogos);
      if (norm.some((p) => Boolean(p.logoUrl))) {
        writePartnerLogosDiskCache(norm);
        res.json({ ok: true, partnerLogos: norm, source: "firestore_banner" });
        return;
      }
    }
    res.json({ ok: true, partnerLogos: sanitizePartnerLogosPayload([]), source: "empty" });
  } catch (err) {
    console.warn("[ESPORT] GET /api/esport/partner-logos error:", err);
    res.json({ ok: false, partnerLogos: readPartnerLogosDiskCache() || sanitizePartnerLogosPayload([]) });
  }
});

app.post("/api/esport/partner-logos", async (req: Request, res: Response) => {
  try {
    const norm = sanitizePartnerLogosPayload(req.body?.partnerLogos);
    writePartnerLogosDiskCache(norm);
    await upsertFirestoreDoc("settings", "esport_partner_logos", {
      partnerLogos: norm,
      updatedAt: Date.now(),
    });
    res.json({ ok: true, partnerLogos: norm });
  } catch (err) {
    console.warn("[ESPORT] POST /api/esport/partner-logos error:", err);
    res.status(500).json({ ok: false, error: "Impossible de sauvegarder les logos partenaires" });
  }
});

// ==================== HOME VIDEO BANNER STORAGE & RANGE STREAMING ====================
const BANNER_MEDIA_DIR = path.resolve(__dirname, ".hg_media");
const BANNER_VIDEO_META_FILE = path.resolve(__dirname, ".hg_home_banner_video.json");
const SAFE_BANNER_VIDEO_REGEX = /^banner_video_[0-9]+\.(mp4|webm|mov|m4v|ogv)$/;

function getVideoMimeForExt(ext: string): string {
  switch (ext.toLowerCase()) {
    case "webm":
      return "video/webm";
    case "mov":
      return "video/quicktime";
    case "ogv":
      return "video/ogg";
    case "m4v":
    case "mp4":
    default:
      return "video/mp4";
  }
}

function inferVideoExt(contentTypeHeader: string, filenameHeader: string): string | null {
  const ct = contentTypeHeader.toLowerCase().split(";")[0].trim();
  if (ct === "video/mp4" || ct === "video/x-m4v") return "mp4";
  if (ct === "video/webm") return "webm";
  if (ct === "video/quicktime") return "mov";
  if (ct === "video/ogg") return "ogv";
  const extMatch = filenameHeader.toLowerCase().match(/\.(mp4|webm|mov|m4v|ogv)$/);
  return extMatch ? extMatch[1] : null;
}

function readBannerVideoDiskMeta(): { bannerVideoUrl: string; filename?: string; updatedAt: number } | null {
  try {
    if (!fs.existsSync(BANNER_VIDEO_META_FILE)) return null;
    const raw = JSON.parse(fs.readFileSync(BANNER_VIDEO_META_FILE, "utf8"));
    const url = typeof raw?.bannerVideoUrl === "string" ? raw.bannerVideoUrl.trim() : "";
    if (!url) return null;
    if (url.startsWith("/api/media/banner-video/")) {
      const fname = decodeURIComponent(url.replace("/api/media/banner-video/", ""));
      if (!SAFE_BANNER_VIDEO_REGEX.test(fname) || !fs.existsSync(path.join(BANNER_MEDIA_DIR, fname))) {
        return null;
      }
    }
    return { bannerVideoUrl: url, filename: raw?.filename, updatedAt: Number(raw?.updatedAt) || Date.now() };
  } catch {
    return null;
  }
}

function cleanupOldBannerVideoFiles(keepFilename?: string): void {
  try {
    if (!fs.existsSync(BANNER_MEDIA_DIR)) return;
    for (const entry of fs.readdirSync(BANNER_MEDIA_DIR)) {
      if (SAFE_BANNER_VIDEO_REGEX.test(entry) && entry !== keepFilename) {
        try {
          fs.unlinkSync(path.join(BANNER_MEDIA_DIR, entry));
        } catch {
          // ignore
        }
      }
    }
  } catch {
    // ignore
  }
}

app.get("/api/home/banner-video", async (_req: Request, res: Response) => {
  try {
    const disk = readBannerVideoDiskMeta();
    if (disk?.bannerVideoUrl) {
      return res.json({ ok: true, bannerVideoUrl: disk.bannerVideoUrl, source: "disk" });
    }
    const homeDoc = await fetchFirestoreDoc("home_content", "overview");
    const dbUrl = typeof homeDoc?.bannerVideoUrl === "string" ? homeDoc.bannerVideoUrl.trim() : "";
    if (dbUrl.startsWith("/api/media/banner-video/")) {
      const fname = decodeURIComponent(dbUrl.replace("/api/media/banner-video/", ""));
      if (!SAFE_BANNER_VIDEO_REGEX.test(fname) || !fs.existsSync(path.join(BANNER_MEDIA_DIR, fname))) {
        return res.json({ ok: true, bannerVideoUrl: "", source: "missing_file" });
      }
    }
    return res.json({ ok: true, bannerVideoUrl: dbUrl, source: dbUrl ? "firestore" : "empty" });
  } catch (err) {
    console.warn("[HOME] GET /api/home/banner-video error:", err);
    return res.json({ ok: false, bannerVideoUrl: "" });
  }
});

app.post(
  "/api/home/banner-video",
  express.raw({ type: ["video/*", "application/octet-stream"], limit: "60mb" }),
  async (req: Request, res: Response) => {
    try {
      const auth = await requireMarketingAdminAuth(req);
      if (!auth.ok) {
        const denied = auth as { ok: false; status: number; error: string };
        return res.status(denied.status).json({ ok: false, error: denied.error });
      }
      const buf = Buffer.isBuffer(req.body) ? req.body : null;
      if (!buf || buf.length === 0) {
        return res.status(400).json({ ok: false, error: "Fichier vidéo vide ou invalide." });
      }
      if (buf.length > 60 * 1024 * 1024) {
        return res.status(413).json({ ok: false, error: "La vidéo dépasse la limite de 60 Mo." });
      }

      const contentType = String(req.headers["content-type"] || "");
      const origName = String(req.headers["x-filename"] || "");
      const ext = inferVideoExt(contentType, origName);
      if (!ext) {
        return res.status(400).json({
          ok: false,
          error: "Format vidéo non pris en charge. Utilisez MP4, WebM, MOV, M4V ou OGV.",
        });
      }

      if (!fs.existsSync(BANNER_MEDIA_DIR)) {
        fs.mkdirSync(BANNER_MEDIA_DIR, { recursive: true });
      }

      const filename = `banner_video_${Date.now()}.${ext}`;
      const targetPath = path.join(BANNER_MEDIA_DIR, filename);
      fs.writeFileSync(targetPath, buf);
      cleanupOldBannerVideoFiles(filename);

      const bannerVideoUrl = `/api/media/banner-video/${encodeURIComponent(filename)}`;
      fs.writeFileSync(
        BANNER_VIDEO_META_FILE,
        JSON.stringify({ bannerVideoUrl, filename, size: buf.length, updatedAt: Date.now() }, null, 2),
        "utf8"
      );

      await upsertFirestoreDoc("home_content", "overview", {
        bannerVideoUrl,
        bannerImage: "",
        updatedAt: Date.now(),
      });

      return res.json({
        ok: true,
        bannerVideoUrl,
        filename,
        size: buf.length,
        mimeType: getVideoMimeForExt(ext),
      });
    } catch (err: any) {
      console.warn("[HOME] POST /api/home/banner-video error:", err);
      return res.status(500).json({
        ok: false,
        error: err?.message || "Impossible d'enregistrer la vidéo sur le serveur.",
      });
    }
  }
);

app.delete("/api/home/banner-video", async (req: Request, res: Response) => {
  try {
    const auth = await requireMarketingAdminAuth(req);
    if (!auth.ok) {
      const denied = auth as { ok: false; status: number; error: string };
      return res.status(denied.status).json({ ok: false, error: denied.error });
    }
    cleanupOldBannerVideoFiles();
    try {
      if (fs.existsSync(BANNER_VIDEO_META_FILE)) {
        fs.unlinkSync(BANNER_VIDEO_META_FILE);
      }
    } catch {
      // ignore
    }
    await upsertFirestoreDoc("home_content", "overview", {
      bannerVideoUrl: "",
      bannerImage: "",
      updatedAt: Date.now(),
    });
    return res.json({ ok: true });
  } catch (err: any) {
    console.warn("[HOME] DELETE /api/home/banner-video error:", err);
    return res.status(500).json({ ok: false, error: err?.message || "Erreur lors de la suppression." });
  }
});

app.get("/api/media/banner-video/:filename", (req: Request, res: Response) => {
  try {
    const filename = String(req.params.filename || "");
    if (!SAFE_BANNER_VIDEO_REGEX.test(filename)) {
      return res.status(400).send("Invalid media filename");
    }
    const filePath = path.join(BANNER_MEDIA_DIR, filename);
    if (!fs.existsSync(filePath)) {
      return res.status(404).send("Video not found");
    }
    const stat = fs.statSync(filePath);
    const total = stat.size;
    const ext = filename.split(".").pop() || "mp4";
    const mimeType = getVideoMimeForExt(ext);
    const range = req.headers.range;

    res.setHeader("Accept-Ranges", "bytes");
    res.setHeader("Content-Type", mimeType);
    res.setHeader("Cache-Control", "public, max-age=86400");

    if (range) {
      const parts = range.replace(/bytes=/, "").split("-");
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? Math.min(parseInt(parts[1], 10), total - 1) : total - 1;
      if (Number.isNaN(start) || start >= total || start > end) {
        res.status(416).setHeader("Content-Range", `bytes */${total}`);
        return res.end();
      }
      const chunkSize = end - start + 1;
      res.status(206);
      res.setHeader("Content-Range", `bytes ${start}-${end}/${total}`);
      res.setHeader("Content-Length", String(chunkSize));
      const stream = fs.createReadStream(filePath, { start, end });
      return stream.pipe(res);
    }

    res.setHeader("Content-Length", String(total));
    return fs.createReadStream(filePath).pipe(res);
  } catch (err) {
    console.warn("[HOME] GET /api/media/banner-video error:", err);
    return res.status(500).send("Stream error");
  }
});

app.get("/robots.txt", (_req: Request, res: Response) => {
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.send(
    [
      "User-agent: *",
      "Allow: /",
      "Disallow: /api/",
      "Disallow: /ai-center",
      "",
      `Sitemap: ${CANONICAL_ORIGIN}/sitemap.xml`,
    ].join("\n")
  );
});

app.get("/sitemap.xml", async (_req: Request, res: Response) => {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const snapshot = await buildLiveKnowledgeContext(false);

    const staticEntries: Array<{ loc: string; changefreq: string; priority: string; lastmod?: string }> = [
      { loc: `${CANONICAL_ORIGIN}/`, changefreq: "daily", priority: "1.0", lastmod: today },
      { loc: `${CANONICAL_ORIGIN}/qui-sommes-nous`, changefreq: "monthly", priority: "0.8", lastmod: today },
      { loc: `${CANONICAL_ORIGIN}/boutique`, changefreq: "daily", priority: "0.95", lastmod: today },
      { loc: `${CANONICAL_ORIGIN}/activites`, changefreq: "weekly", priority: "0.9", lastmod: today },
      { loc: `${CANONICAL_ORIGIN}/evenements`, changefreq: "weekly", priority: "0.85", lastmod: today },
      { loc: `${CANONICAL_ORIGIN}/campus`, changefreq: "monthly", priority: "0.75", lastmod: today },
      { loc: `${CANONICAL_ORIGIN}/reparation-console`, changefreq: "weekly", priority: "0.9", lastmod: today },
      { loc: `${CANONICAL_ORIGIN}/esport`, changefreq: "daily", priority: "0.9", lastmod: today },
      { loc: `${CANONICAL_ORIGIN}/actualites`, changefreq: "weekly", priority: "0.85", lastmod: today },
    ];

    for (const art of STATIC_SEO_ARTICLE_SLUGS) {
      staticEntries.push({
        loc: `${CANONICAL_ORIGIN}/actualites/${encodeURIComponent(art.slug)}`,
        changefreq: "monthly",
        priority: "0.8",
        lastmod: today,
      });
    }

    for (const p of snapshot.products.slice(0, 120)) {
      if (!p?.id || !p?.name) continue;
      const pSlug = seoSlugify(p.name) || "produit";
      const lastMod = p.updatedAt ? new Date(Number(p.updatedAt)).toISOString().slice(0, 10) : today;
      staticEntries.push({
        loc: `${CANONICAL_ORIGIN}/produit/${pSlug}--${encodeURIComponent(p.id)}`,
        changefreq: "weekly",
        priority: "0.75",
        lastmod: lastMod,
      });
    }

    for (const t of snapshot.tournaments.slice(0, 40)) {
      if (!t?.id) continue;
      staticEntries.push({
        loc: `${CANONICAL_ORIGIN}/esport?tournament=${encodeURIComponent(t.id)}`,
        changefreq: "weekly",
        priority: "0.7",
        lastmod: today,
      });
    }

    const xml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ...staticEntries.map(
        (u) =>
          `  <url>\n    <loc>${escapeXml(u.loc)}</loc>\n    <lastmod>${escapeXml(u.lastmod || today)}</lastmod>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`
      ),
      "</urlset>",
    ].join("\n");

    res.setHeader("Content-Type", "application/xml; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=1800");
    res.send(xml);
  } catch (err) {
    console.warn("[SEO] Sitemap generation fallback:", err);
    res.status(500).send("Sitemap generation error");
  }
});

// ==================== VITE DEV / PROD STATIC SERVER ====================
async function startServer() {
  const isProd = process.env.NODE_ENV === "production";

  if (!isProd) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith("index.html")) {
            res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
            res.setHeader("Pragma", "no-cache");
            res.setHeader("Expires", "0");
          }
        },
      })
    );
    app.get("*", (req: Request, res: Response) => {
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
      res.setHeader("Pragma", "no-cache");
      res.setHeader("Expires", "0");
      const indexPath = path.resolve(distDir, "index.html");
      try {
        const rawHtml = fs.readFileSync(indexPath, "utf8");
        const seoHtml = injectSeoMetaIntoHtml(rawHtml, req.path || "/");
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.send(seoHtml);
      } catch {
        res.sendFile(indexPath);
      }
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[HOUSE GAME] Serveur Full-Stack opérationnel sur http://0.0.0.0:${PORT}`);
    // Pre-warm live knowledge cache on boot so first visitor chat is instant
    setTimeout(() => {
      buildLiveKnowledgeContext(true).catch((err) =>
        console.warn("[HOUSE GAME AI] Initial warmup warning:", err)
      );
    }, 200);
  });
}

startServer();

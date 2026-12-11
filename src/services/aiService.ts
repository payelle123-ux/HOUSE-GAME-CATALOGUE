import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  deleteDoc,
} from "firebase/firestore";
import { db } from "../lib/firebase";
import { handleFirestoreError, OperationType } from "./firebaseService";
import { firestoreCache, SingletonSubscription } from "./firestoreCache";
import {
  AiAdminRoleAssignment,
  AiConfig,
  AiConversation,
  AiKnowledgeCategory,
  AiKnowledgeItem,
  AiMarketingCampaign,
  AiMarketingChannel,
  AiMarketingObjective,
  AiRoleName,
  NavTabId,
} from "../types";

// ==================== DEFAULTS & CONSTANTS ====================
export const DEFAULT_AI_CONFIG: AiConfig = {
  id: "main",
  enabled: true,
  assistantName: "HOUSE GAME AI",
  welcomeMessage:
    "Bienvenue sur le site officiel de **HOUSE GAME** ! Je suis votre guide pour vous renseigner sur **nos activités et services** et vous **orienter durant votre visite** :\n\n• **Nos Activités** : Salle gaming next-gen (PS5, Xbox), VR, rétro gaming, Just Dance et coworking\n• **HG Service** : Atelier de réparation express consoles & manettes, diagnostic et abonnements\n• **Boutique** : Consoles, manettes, jeux vidéo et accessoires avec commande WhatsApp\n• **HG Event & HG Campus** : Événements gaming et formations numériques\n• **Arène E-Sport** : ESPORT LEAGUE 2026-2027, inscriptions et classements\n\nPosez-moi votre question ou choisissez une rubrique pour explorer le site !",
  personalityTone: "dynamique_pro",
  fallbackWhatsappMessage:
    "Cette information précise n'est pas encore renseignée dans notre base officielle. Tu peux contacter directement notre équipe sur WhatsApp pour une réponse immédiate !",
  whatsappGroupInviteUrl: "",
  autoPublishWhatsappOnApprove: true,
  whatsappBridgeProvider: "auto",
  whatsappGroupName: "",
  updatedAt: Date.now(),
  updatedBy: "system",
};

export const AI_KNOWLEDGE_CATEGORIES: Array<{ id: AiKnowledgeCategory; label: string }> = [
  { id: "presentation", label: "Présentation HOUSE GAME" },
  { id: "produits", label: "Produits & Tarifs" },
  { id: "consoles", label: "Consoles & Accessoires" },
  { id: "jeux", label: "Jeux Vidéo" },
  { id: "abonnements", label: "Abonnements Numériques" },
  { id: "reparations", label: "Maintenance & Réparation" },
  { id: "localisation", label: "Localisation & Accès" },
  { id: "horaires", label: "Horaires d'ouverture" },
  { id: "evenements", label: "Événements & HG Event" },
  { id: "esport", label: "Compétitions & E-Sport" },
  { id: "promotions", label: "Offres Promotionnelles" },
  { id: "contacts", label: "Contacts & Équipe" },
  { id: "faq", label: "FAQ / Réponse rapide" },
];

export interface RolePermissions {
  canToggleAi: boolean;
  canEditConfig: boolean;
  canManageRoles: boolean;
  canEditKnowledge: boolean;
  canResolveConversations: boolean;
  canGenerateMarketing: boolean;
  canApproveMarketing: boolean;
  canSendWhatsapp: boolean;
}

export const ROLE_PERMISSIONS_MAP: Record<AiRoleName, RolePermissions> = {
  super_admin: {
    canToggleAi: true,
    canEditConfig: true,
    canManageRoles: true,
    canEditKnowledge: true,
    canResolveConversations: true,
    canGenerateMarketing: true,
    canApproveMarketing: true,
    canSendWhatsapp: true,
  },
  ai_editor: {
    canToggleAi: false,
    canEditConfig: false,
    canManageRoles: false,
    canEditKnowledge: true,
    canResolveConversations: true,
    canGenerateMarketing: false,
    canApproveMarketing: false,
    canSendWhatsapp: false,
  },
  marketing_manager: {
    canToggleAi: false,
    canEditConfig: false,
    canManageRoles: false,
    canEditKnowledge: false,
    canResolveConversations: false,
    canGenerateMarketing: true,
    canApproveMarketing: true,
    canSendWhatsapp: true,
  },
  viewer: {
    canToggleAi: false,
    canEditConfig: false,
    canManageRoles: false,
    canEditKnowledge: false,
    canResolveConversations: false,
    canGenerateMarketing: false,
    canApproveMarketing: false,
    canSendWhatsapp: false,
  },
};

export function getRolePermissions(role: AiRoleName): RolePermissions {
  return ROLE_PERMISSIONS_MAP[role] || ROLE_PERMISSIONS_MAP.viewer;
}

function sanitizeId(raw: string, fallbackPrefix = "ai"): string {
  const cleaned = String(raw || "")
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .slice(0, 128);
  return cleaned || `${fallbackPrefix}_${Date.now()}`;
}

function stripUndefined<T extends Record<string, any>>(obj: T): T {
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out as T;
}

// ==================== FIRESTORE SUBSCRIPTIONS & CRUD (WITH QUOTA PROTECTION) ====================

const AI_CONFIG_KEY = "hg_ai_config_v1";
const AI_KNOWLEDGE_KEY = "hg_ai_knowledge_v1";
const AI_CONVERSATIONS_KEY = "hg_ai_conversations_v1";
const AI_CAMPAIGNS_KEY = "hg_ai_campaigns_v1";
const AI_ROLES_KEY = "hg_ai_roles_v1";
const AI_CACHE_TTL = 10 * 60 * 1000;

function loadCachedAiValue<T>(cacheKey: string, storageKey: string, fallback: T): T {
  const cached = firestoreCache.get<T>(cacheKey, storageKey, AI_CACHE_TTL);
  if (cached?.data !== undefined && cached.data !== null) {
    return cached.data;
  }
  return fallback;
}

const aiConfigSub = new SingletonSubscription<AiConfig>("ai_config");
const aiKnowledgeSub = new SingletonSubscription<AiKnowledgeItem[]>("ai_knowledge");
const aiConversationsSub = new SingletonSubscription<AiConversation[]>("ai_conversations");
const aiCampaignsSub = new SingletonSubscription<AiMarketingCampaign[]>("ai_marketing_campaigns");
const aiRolesSub = new SingletonSubscription<AiAdminRoleAssignment[]>("ai_roles");

export function subscribeToAiConfig(
  onUpdate: (config: AiConfig) => void,
  onError?: (err: unknown) => void
) {
  const cached = firestoreCache.get<AiConfig>("ai_config", AI_CONFIG_KEY, AI_CACHE_TTL);
  const initial = cached?.data ?? DEFAULT_AI_CONFIG;
  return aiConfigSub.subscribe(
    onUpdate,
    (emit) => {
      let cancelled = false;
      if (!cached?.isFresh && !firestoreCache.isQuotaCoolingDown()) {
        firestoreCache
          .dedupe("fetch_ai_config", async () => {
            const snap = await getDoc(doc(db, "ai_config", "main"));
            return snap.exists()
              ? { ...DEFAULT_AI_CONFIG, ...(snap.data() as Partial<AiConfig>), id: "main" }
              : DEFAULT_AI_CONFIG;
          })
          .then((next) => {
            if (cancelled) return;
            firestoreCache.set("ai_config", next, AI_CACHE_TTL, AI_CONFIG_KEY);
            emit(next);
          })
          .catch((err) => {
            firestoreCache.isQuotaError(err, "read");
            handleFirestoreError(err, OperationType.GET, "ai_config/main");
            if (!cancelled) {
              emit(loadCachedAiValue<AiConfig>("ai_config", AI_CONFIG_KEY, DEFAULT_AI_CONFIG));
              onError?.(err);
            }
          });
      }
      return () => {
        cancelled = true;
      };
    },
    initial
  );
}

export async function saveAiConfigCloud(config: AiConfig): Promise<void> {
  const path = "ai_config/main";
  const payload: AiConfig = stripUndefined({
    id: "main",
    enabled: Boolean(config.enabled),
    assistantName: String(config.assistantName || "HOUSE GAME AI").slice(0, 80),
    welcomeMessage: String(config.welcomeMessage || DEFAULT_AI_CONFIG.welcomeMessage).slice(0, 1000),
    personalityTone: config.personalityTone || "dynamique_pro",
    fallbackWhatsappMessage: String(config.fallbackWhatsappMessage || "").slice(0, 800),
    whatsappGroupInviteUrl: String(config.whatsappGroupInviteUrl || "").slice(0, 500),
    autoPublishWhatsappOnApprove: config.autoPublishWhatsappOnApprove !== false,
    whatsappBridgeProvider: config.whatsappBridgeProvider || "auto",
    whatsappGroupName: String(config.whatsappGroupName || "").slice(0, 120),
    updatedAt: Date.now(),
    updatedBy: String(config.updatedBy || "admin").slice(0, 120),
  });

  firestoreCache.set("ai_config", payload, AI_CACHE_TTL, AI_CONFIG_KEY);
  aiConfigSub.updateLocally(payload);

  if (firestoreCache.isWriteQuotaCoolingDown()) {
    return;
  }

  try {
    await setDoc(doc(db, "ai_config", "main"), payload, { merge: true });
  } catch (err) {
    const isQuota = firestoreCache.isQuotaError(err, "write");
    handleFirestoreError(err, OperationType.WRITE, path);
    if (!isQuota) throw err;
  }
}

export function subscribeToAiKnowledge(
  onUpdate: (items: AiKnowledgeItem[]) => void,
  onError?: (err: unknown) => void
) {
  const cached = firestoreCache.get<AiKnowledgeItem[]>("ai_knowledge", AI_KNOWLEDGE_KEY, AI_CACHE_TTL);
  const initial = cached?.data ?? [];
  return aiKnowledgeSub.subscribe(
    onUpdate,
    (emit) => {
      let cancelled = false;
      if (!cached?.isFresh && !firestoreCache.isQuotaCoolingDown()) {
        firestoreCache
          .dedupe("fetch_ai_knowledge", async () => {
            const snap = await getDocs(query(collection(db, "ai_knowledge"), limit(200)));
            return snap.docs
              .map((d) => ({ ...(d.data() as AiKnowledgeItem), id: d.id }))
              .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
          })
          .then((items) => {
            if (cancelled) return;
            firestoreCache.set("ai_knowledge", items, AI_CACHE_TTL, AI_KNOWLEDGE_KEY);
            emit(items);
          })
          .catch((err) => {
            firestoreCache.isQuotaError(err, "read");
            handleFirestoreError(err, OperationType.LIST, "ai_knowledge");
            if (!cancelled) {
              emit(loadCachedAiValue<AiKnowledgeItem[]>("ai_knowledge", AI_KNOWLEDGE_KEY, []));
              onError?.(err);
            }
          });
      }
      return () => {
        cancelled = true;
      };
    },
    initial
  );
}

export async function saveAiKnowledgeItemCloud(item: AiKnowledgeItem): Promise<void> {
  const id = sanitizeId(item.id, "know");
  const path = `ai_knowledge/${id}`;
  const now = Date.now();
  const payload: AiKnowledgeItem = stripUndefined({
    id,
    title: String(item.title || "Information").slice(0, 160),
    category: String(item.category || "faq").slice(0, 50) as AiKnowledgeCategory,
    content: String(item.content || "").slice(0, 4000),
    tags: Array.isArray(item.tags) ? item.tags.slice(0, 12).map((t) => String(t).slice(0, 40)) : [],
    isActive: item.isActive !== false,
    createdAt: item.createdAt || now,
    updatedAt: now,
    updatedBy: item.updatedBy ? String(item.updatedBy).slice(0, 120) : "admin",
  });

  const current = loadCachedAiValue<AiKnowledgeItem[]>("ai_knowledge", AI_KNOWLEDGE_KEY, []);
  const updated = [payload, ...current.filter((x) => x.id !== id)].sort(
    (a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)
  );
  firestoreCache.set("ai_knowledge", updated, AI_CACHE_TTL, AI_KNOWLEDGE_KEY);
  aiKnowledgeSub.updateLocally(updated);

  if (firestoreCache.isWriteQuotaCoolingDown()) {
    return;
  }

  try {
    await setDoc(doc(db, "ai_knowledge", id), payload);
  } catch (err) {
    const isQuota = firestoreCache.isQuotaError(err, "write");
    handleFirestoreError(err, OperationType.WRITE, path);
    if (!isQuota) throw err;
  }
}

export async function deleteAiKnowledgeItemCloud(itemId: string): Promise<void> {
  const id = sanitizeId(itemId, "know");
  const path = `ai_knowledge/${id}`;

  const current = loadCachedAiValue<AiKnowledgeItem[]>("ai_knowledge", AI_KNOWLEDGE_KEY, []);
  const updated = current.filter((x) => x.id !== id);
  firestoreCache.set("ai_knowledge", updated, AI_CACHE_TTL, AI_KNOWLEDGE_KEY);
  aiKnowledgeSub.updateLocally(updated);

  if (firestoreCache.isWriteQuotaCoolingDown()) {
    return;
  }

  try {
    await deleteDoc(doc(db, "ai_knowledge", id));
  } catch (err) {
    const isQuota = firestoreCache.isQuotaError(err, "write");
    handleFirestoreError(err, OperationType.DELETE, path);
    if (!isQuota) throw err;
  }
}

export function subscribeToAiConversations(
  onUpdate: (conversations: AiConversation[]) => void,
  onError?: (err: unknown) => void
) {
  const cached = firestoreCache.get<AiConversation[]>(
    "ai_conversations",
    AI_CONVERSATIONS_KEY,
    AI_CACHE_TTL
  );
  const initial = cached?.data ?? [];
  return aiConversationsSub.subscribe(
    onUpdate,
    (emit) => {
      let cancelled = false;
      if (!cached?.isFresh && !firestoreCache.isQuotaCoolingDown()) {
        firestoreCache
          .dedupe("fetch_ai_conversations", async () => {
            const snap = await getDocs(query(collection(db, "ai_conversations"), limit(100)));
            return snap.docs
              .map((d) => ({ ...(d.data() as AiConversation), id: d.id }))
              .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
          })
          .then((list) => {
            if (cancelled) return;
            firestoreCache.set("ai_conversations", list, AI_CACHE_TTL, AI_CONVERSATIONS_KEY);
            emit(list);
          })
          .catch((err) => {
            firestoreCache.isQuotaError(err, "read");
            handleFirestoreError(err, OperationType.LIST, "ai_conversations");
            if (!cancelled) {
              emit(loadCachedAiValue<AiConversation[]>("ai_conversations", AI_CONVERSATIONS_KEY, []));
              onError?.(err);
            }
          });
      }
      return () => {
        cancelled = true;
      };
    },
    initial
  );
}

export async function saveAiConversationCloud(conv: AiConversation): Promise<void> {
  const id = sanitizeId(conv.id, "conv");
  const path = `ai_conversations/${id}`;
  const messages = (Array.isArray(conv.messages) ? conv.messages : []).slice(-180).map((m) =>
    stripUndefined({
      id: String(m.id || `m_${Date.now()}`),
      sender: (m.sender === "user" ? "user" : "ai") as "user" | "ai",
      text: String(m.text || "").slice(0, 3500),
      timestamp: Number(m.timestamp) || Date.now(),
      suggestedTab: m.suggestedTab ?? null,
      unanswered: Boolean(m.unanswered),
      needsWhatsappHandoff: Boolean(m.needsWhatsappHandoff),
      source: m.source || "gemini",
    })
  );

  const payload: AiConversation = stripUndefined({
    id,
    visitorLabel: String(conv.visitorLabel || "Visiteur Web").slice(0, 120),
    channel: conv.channel === "whatsapp" ? "whatsapp" : "web",
    status:
      conv.status === "transferred" || conv.status === "resolved" ? conv.status : "active",
    startedAt: Number(conv.startedAt) || Date.now(),
    updatedAt: Date.now(),
    messageCount: messages.length,
    hasUnanswered: Boolean(conv.hasUnanswered),
    unansweredQuestions: (Array.isArray(conv.unansweredQuestions) ? conv.unansweredQuestions : [])
      .slice(-40)
      .map((q) => String(q).slice(0, 300)),
    transferredToWhatsappAt: conv.transferredToWhatsappAt,
    messages,
    notes: conv.notes ? String(conv.notes).slice(0, 1000) : undefined,
  });

  const current = loadCachedAiValue<AiConversation[]>("ai_conversations", AI_CONVERSATIONS_KEY, []);
  const updated = [payload, ...current.filter((x) => x.id !== id)]
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
    .slice(0, 50);
  firestoreCache.set("ai_conversations", updated, AI_CACHE_TTL, AI_CONVERSATIONS_KEY);
  aiConversationsSub.updateLocally(updated);

  if (firestoreCache.isWriteQuotaCoolingDown()) {
    return;
  }

  try {
    await setDoc(doc(db, "ai_conversations", id), payload);
  } catch (err) {
    firestoreCache.isQuotaError(err, "write");
    handleFirestoreError(err, OperationType.WRITE, path);
    // Do not throw on conversation logging so chat UX stays uninterrupted during quota exhaustion
  }
}

export async function deleteAiConversationCloud(convId: string): Promise<void> {
  const id = sanitizeId(convId, "conv");
  const path = `ai_conversations/${id}`;

  const current = loadCachedAiValue<AiConversation[]>("ai_conversations", AI_CONVERSATIONS_KEY, []);
  const updated = current.filter((x) => x.id !== id);
  firestoreCache.set("ai_conversations", updated, AI_CACHE_TTL, AI_CONVERSATIONS_KEY);
  aiConversationsSub.updateLocally(updated);

  if (firestoreCache.isWriteQuotaCoolingDown()) {
    return;
  }

  try {
    await deleteDoc(doc(db, "ai_conversations", id));
  } catch (err) {
    const isQuota = firestoreCache.isQuotaError(err, "write");
    handleFirestoreError(err, OperationType.DELETE, path);
    if (!isQuota) throw err;
  }
}

export function subscribeToAiCampaigns(
  onUpdate: (campaigns: AiMarketingCampaign[]) => void,
  onError?: (err: unknown) => void
) {
  const cached = firestoreCache.get<AiMarketingCampaign[]>(
    "ai_marketing_campaigns",
    AI_CAMPAIGNS_KEY,
    AI_CACHE_TTL
  );
  const initial = cached?.data ?? [];
  return aiCampaignsSub.subscribe(
    onUpdate,
    (emit) => {
      let cancelled = false;
      if (!cached?.isFresh && !firestoreCache.isQuotaCoolingDown()) {
        firestoreCache
          .dedupe("fetch_ai_marketing_campaigns", async () => {
            const snap = await getDocs(query(collection(db, "ai_marketing_campaigns"), limit(100)));
            return snap.docs
              .map((d) => ({ ...(d.data() as AiMarketingCampaign), id: d.id }))
              .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
          })
          .then((list) => {
            if (cancelled) return;
            firestoreCache.set("ai_marketing_campaigns", list, AI_CACHE_TTL, AI_CAMPAIGNS_KEY);
            emit(list);
          })
          .catch((err) => {
            firestoreCache.isQuotaError(err, "read");
            handleFirestoreError(err, OperationType.LIST, "ai_marketing_campaigns");
            if (!cancelled) {
              emit(
                loadCachedAiValue<AiMarketingCampaign[]>(
                  "ai_marketing_campaigns",
                  AI_CAMPAIGNS_KEY,
                  []
                )
              );
              onError?.(err);
            }
          });
      }
      return () => {
        cancelled = true;
      };
    },
    initial
  );
}

export async function saveAiCampaignCloud(campaign: AiMarketingCampaign): Promise<void> {
  const id = sanitizeId(campaign.id, "camp");
  const path = `ai_marketing_campaigns/${id}`;
  const now = Date.now();
  const payload: AiMarketingCampaign = stripUndefined({
    id,
    title: String(campaign.title || "Campagne HOUSE GAME").slice(0, 180),
    channel: campaign.channel || "whatsapp_group",
    objective: campaign.objective || "promo",
    tone: String(campaign.tone || "Dynamique & Gamer").slice(0, 100),
    content: String(campaign.content || "").slice(0, 5000),
    hashtags: Array.isArray(campaign.hashtags)
      ? campaign.hashtags.slice(0, 12).map((h) => String(h).slice(0, 50))
      : [],
    linkedEntityLabel: campaign.linkedEntityLabel
      ? String(campaign.linkedEntityLabel).slice(0, 160)
      : undefined,
    status: campaign.status || "draft",
    scheduledFor: campaign.scheduledFor ? String(campaign.scheduledFor).slice(0, 80) : undefined,
    publishedAt: campaign.publishedAt,
    autoPublishStatus: campaign.autoPublishStatus,
    autoPublishProvider: campaign.autoPublishProvider
      ? String(campaign.autoPublishProvider).slice(0, 60)
      : undefined,
    autoPublishError: campaign.autoPublishError
      ? String(campaign.autoPublishError).slice(0, 500)
      : undefined,
    externalMessageId: campaign.externalMessageId
      ? String(campaign.externalMessageId).slice(0, 180)
      : undefined,
    createdAt: campaign.createdAt || now,
    updatedAt: now,
    createdBy: campaign.createdBy ? String(campaign.createdBy).slice(0, 120) : undefined,
    approvedBy: campaign.approvedBy ? String(campaign.approvedBy).slice(0, 120) : undefined,
  });

  const current = loadCachedAiValue<AiMarketingCampaign[]>("ai_marketing_campaigns", AI_CAMPAIGNS_KEY, []);
  const updated = [payload, ...current.filter((x) => x.id !== id)].sort(
    (a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)
  );
  firestoreCache.set("ai_marketing_campaigns", updated, AI_CACHE_TTL, AI_CAMPAIGNS_KEY);
  aiCampaignsSub.updateLocally(updated);

  if (firestoreCache.isWriteQuotaCoolingDown()) {
    return;
  }

  try {
    await setDoc(doc(db, "ai_marketing_campaigns", id), payload);
  } catch (err) {
    const isQuota = firestoreCache.isQuotaError(err, "write");
    handleFirestoreError(err, OperationType.WRITE, path);
    if (!isQuota) throw err;
  }
}

export async function deleteAiCampaignCloud(campaignId: string): Promise<void> {
  const id = sanitizeId(campaignId, "camp");
  const path = `ai_marketing_campaigns/${id}`;

  const current = loadCachedAiValue<AiMarketingCampaign[]>("ai_marketing_campaigns", AI_CAMPAIGNS_KEY, []);
  const updated = current.filter((x) => x.id !== id);
  firestoreCache.set("ai_marketing_campaigns", updated, AI_CACHE_TTL, AI_CAMPAIGNS_KEY);
  aiCampaignsSub.updateLocally(updated);

  if (firestoreCache.isWriteQuotaCoolingDown()) {
    return;
  }

  try {
    await deleteDoc(doc(db, "ai_marketing_campaigns", id));
  } catch (err) {
    const isQuota = firestoreCache.isQuotaError(err, "write");
    handleFirestoreError(err, OperationType.DELETE, path);
    if (!isQuota) throw err;
  }
}

export function subscribeToAiRoles(
  onUpdate: (roles: AiAdminRoleAssignment[]) => void,
  onError?: (err: unknown) => void
) {
  const cached = firestoreCache.get<AiAdminRoleAssignment[]>("ai_roles", AI_ROLES_KEY, AI_CACHE_TTL);
  const initial = cached?.data ?? [];
  return aiRolesSub.subscribe(
    onUpdate,
    (emit) => {
      let cancelled = false;
      if (!cached?.isFresh && !firestoreCache.isQuotaCoolingDown()) {
        firestoreCache
          .dedupe("fetch_ai_roles", async () => {
            const snap = await getDocs(query(collection(db, "ai_roles"), limit(100)));
            return snap.docs
              .map((d) => ({ ...(d.data() as AiAdminRoleAssignment), id: d.id }))
              .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
          })
          .then((list) => {
            if (cancelled) return;
            firestoreCache.set("ai_roles", list, AI_CACHE_TTL, AI_ROLES_KEY);
            emit(list);
          })
          .catch((err) => {
            firestoreCache.isQuotaError(err, "read");
            handleFirestoreError(err, OperationType.LIST, "ai_roles");
            if (!cancelled) {
              emit(loadCachedAiValue<AiAdminRoleAssignment[]>("ai_roles", AI_ROLES_KEY, []));
              onError?.(err);
            }
          });
      }
      return () => {
        cancelled = true;
      };
    },
    initial
  );
}

export async function saveAiRoleCloud(roleItem: AiAdminRoleAssignment): Promise<void> {
  const id = sanitizeId(roleItem.id, "role");
  const path = `ai_roles/${id}`;
  const now = Date.now();
  const payload: AiAdminRoleAssignment = stripUndefined({
    id,
    email: String(roleItem.email || "").trim().toLowerCase().slice(0, 180),
    displayName: String(roleItem.displayName || "Opérateur").slice(0, 120),
    role: roleItem.role || "viewer",
    active: roleItem.active !== false,
    createdAt: roleItem.createdAt || now,
    updatedAt: now,
  });

  const current = loadCachedAiValue<AiAdminRoleAssignment[]>("ai_roles", AI_ROLES_KEY, []);
  const updated = [...current.filter((x) => x.id !== id), payload].sort(
    (a, b) => (a.createdAt || 0) - (b.createdAt || 0)
  );
  firestoreCache.set("ai_roles", updated, AI_CACHE_TTL, AI_ROLES_KEY);
  aiRolesSub.updateLocally(updated);

  if (firestoreCache.isWriteQuotaCoolingDown()) {
    return;
  }

  try {
    await setDoc(doc(db, "ai_roles", id), payload);
  } catch (err) {
    const isQuota = firestoreCache.isQuotaError(err, "write");
    handleFirestoreError(err, OperationType.WRITE, path);
    if (!isQuota) throw err;
  }
}

export async function deleteAiRoleCloud(roleId: string): Promise<void> {
  const id = sanitizeId(roleId, "role");
  const path = `ai_roles/${id}`;

  const current = loadCachedAiValue<AiAdminRoleAssignment[]>("ai_roles", AI_ROLES_KEY, []);
  const updated = current.filter((x) => x.id !== id);
  firestoreCache.set("ai_roles", updated, AI_CACHE_TTL, AI_ROLES_KEY);
  aiRolesSub.updateLocally(updated);

  if (firestoreCache.isWriteQuotaCoolingDown()) {
    return;
  }

  try {
    await deleteDoc(doc(db, "ai_roles", id));
  } catch (err) {
    const isQuota = firestoreCache.isQuotaError(err, "write");
    handleFirestoreError(err, OperationType.DELETE, path);
    if (!isQuota) throw err;
  }
}

// ==================== BACKEND API CLIENTS ====================

export interface AiChatApiResponse {
  reply: string;
  suggestedTab?: NavTabId | null;
  unanswered?: boolean;
  needsWhatsappHandoff?: boolean;
  disabled?: boolean;
  source?: "gemini" | "config";
  error?: string;
  code?: string;
}

async function parseApiJsonResponse(res: Response, fallbackPrefix: string): Promise<any> {
  const rawText = await res.text().catch(() => "");
  let parsed: any = {};
  if (rawText) {
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = {};
    }
  }
  if (!res.ok) {
    const serverMsg =
      parsed?.error ||
      (res.status === 504 || res.status === 502
        ? "Le serveur IA a mis trop de temps à répondre. Réessayez dans un instant."
        : res.status === 404
        ? "Service IA introuvable sur le serveur (/api/ai/chat)."
        : `${fallbackPrefix} (${res.status})`);
    const err = new Error(serverMsg) as Error & {
      code?: string;
      status?: number;
    };
    err.code = parsed?.code;
    err.status = res.status;
    throw err;
  }
  return parsed;
}

export async function sendChatToAi(params: {
  message: string;
  history: Array<{ sender: "user" | "ai"; text: string }>;
  currentTab: NavTabId;
}): Promise<AiChatApiResponse> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 60000);
  try {
    const res = await fetch("/api/ai/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
      signal: controller.signal,
    });
    return (await parseApiJsonResponse(res, "Erreur serveur IA")) as AiChatApiResponse;
  } catch (err: any) {
    if (err?.name === "AbortError") {
      throw new Error("La réponse de l'assistant IA prend plus de temps que prévu. Veuillez réessayer.");
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}

export interface MarketingClientContext {
  shopInfo?: {
    name?: string;
    slogan?: string;
    address?: string;
    city?: string;
    openingHours?: string;
    whatsapp?: string;
    currency?: string;
  };
  products?: Array<{
    id: string;
    name: string;
    category?: string;
    price: number | string;
    originalPrice?: number | string;
    description?: string;
    inStock?: boolean;
  }>;
  tournaments?: Array<{
    id: string;
    title: string;
    game: string;
    cashPrize: string;
    entryFee: string;
    date: string;
    time: string;
    location: string;
    isArchived?: boolean;
    schedule?: Array<{ round: string; date: string; timeOrPlace: string }>;
  }>;
  events?: Array<{
    id: string;
    title: string;
    date: string;
    time: string;
    location: string;
    entry: string;
  }>;
}

export async function generateMarketingCampaignAi(params: {
  channel: AiMarketingChannel;
  objective: AiMarketingObjective;
  tone: string;
  customBrief?: string;
  selectedProductIds?: string[];
  selectedTournamentIds?: string[];
  selectedEventIds?: string[];
  clientContext?: MarketingClientContext;
}): Promise<{
  title: string;
  content: string;
  hashtags: string[];
  linkedEntityLabel: string;
}> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 70000);
  try {
    const res = await fetch("/api/ai/marketing/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
      signal: controller.signal,
    });
    return await parseApiJsonResponse(res, "Erreur génération marketing");
  } catch (err: any) {
    if (err?.name === "AbortError") {
      throw new Error("La génération marketing prend plus de temps que prévu. Veuillez réessayer dans un instant.");
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function refreshServerAiKnowledge(): Promise<{
  ok: boolean;
  refreshedAt: number;
  counts: Record<string, number>;
}> {
  const res = await fetch("/api/ai/knowledge/refresh", { method: "POST" });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || "Erreur d'actualisation de l'index IA");
  }
  return data;
}

export interface WhatsappGroupBridgeStatus {
  configured: boolean;
  hasWebhookUrl: boolean;
  hasWebhookToken: boolean;
  hasGroupId: boolean;
  provider: "whapi" | "evolution" | "greenapi" | "make_n8n";
  envProvider: string;
}

export interface WhatsappCloudStatus {
  connected: boolean;
  hasAccessToken: boolean;
  hasPhoneNumberId: boolean;
  hasVerifyToken: boolean;
  webhookPath: string;
  graphApiVersion: string;
  groupBridge?: WhatsappGroupBridgeStatus;
}

export async function createAdminSession(pin: string): Promise<string | null> {
  try {
    const res = await fetch("/api/admin/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pin }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.ok && typeof data?.token === "string") {
      return data.token;
    }
    return null;
  } catch {
    return null;
  }
}

export async function getWhatsappStatus(): Promise<WhatsappCloudStatus> {
  const res = await fetch("/api/whatsapp/status");
  if (!res.ok) {
    throw new Error("Impossible de vérifier le statut WhatsApp");
  }
  return res.json();
}

export async function publishCampaignToWhatsappGroup(
  params: {
    campaignId: string;
    title: string;
    content: string;
    hashtags?: string[];
    objective?: string;
    approvedBy?: string;
    groupName?: string;
    provider?: string;
  },
  bearerToken?: string | null
): Promise<{ ok: boolean; provider: string; externalMessageId?: string; publishedAt: number }> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (bearerToken) {
    headers.Authorization = `Bearer ${bearerToken}`;
  }
  const res = await fetch("/api/whatsapp/group/publish", {
    method: "POST",
    headers,
    body: JSON.stringify(params),
  });
  return await parseApiJsonResponse(res, "Erreur publication groupe WhatsApp");
}

export async function testWhatsappGroupBridge(
  params: { groupName?: string; provider?: string },
  bearerToken?: string | null
): Promise<{ ok: boolean; provider: string; externalMessageId?: string }> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (bearerToken) {
    headers.Authorization = `Bearer ${bearerToken}`;
  }
  const res = await fetch("/api/whatsapp/group/test", {
    method: "POST",
    headers,
    body: JSON.stringify(params),
  });
  return await parseApiJsonResponse(res, "Erreur test pont groupe WhatsApp");
}

export async function sendWhatsappMessageOfficial(
  params: {
    recipientPhone: string;
    message: string;
  },
  bearerToken?: string | null
): Promise<{ ok: boolean; data?: unknown }> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (bearerToken) {
    headers.Authorization = `Bearer ${bearerToken}`;
  }
  const res = await fetch("/api/whatsapp/send", {
    method: "POST",
    headers,
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Erreur WhatsApp Cloud API (${res.status})`);
  }
  return data;
}

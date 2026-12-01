import { NavTabId } from "../types";

export interface SeoArticleSection {
  heading: string;
  paragraphs: string[];
  bullets?: string[];
}

export interface SeoArticle {
  id: string;
  slug: string;
  title: string;
  seoTitle: string;
  metaDescription: string;
  category: "Gaming Center" | "Guides d'achat" | "Accessoires" | "E-Sport & Communauté";
  readTime: string;
  publishedAt: string;
  updatedAt: string;
  keywords: string[];
  excerpt: string;
  altText: string;
  ctaLabel: string;
  ctaTab: NavTabId;
  sections: SeoArticleSection[];
  faq?: Array<{ question: string; answer: string }>;
}

export interface LocalFaqItem {
  question: string;
  answer: string;
  category: string;
}

export const HOUSE_GAME_FAQS: LocalFaqItem[] = [
  {
    category: "Localisation & Horaires",
    question: "Où se trouve HOUSE GAME à Yaoundé et quels sont les horaires d'ouverture ?",
    answer:
      "HOUSE GAME SARL est situé derrière Total Jouvence à Yaoundé (Cameroun), avec un accès facile et parking disponible. La salle et la boutique sont ouvertes du lundi au samedi de 08h30 à 20h00.",
  },
  {
    category: "Boutique PS4 / PS5 / Xbox / Nintendo",
    question: "Peut-on acheter une PS4, une PS5, des manettes ou des jeux vidéo chez HOUSE GAME Cameroun ?",
    answer:
      "Oui. Notre boutique propose des consoles PlayStation (PS3, PS4, PS5), Xbox et Nintendo, des manettes officielles DualSense et DualShock, des jeux vidéo récents, des accessoires gaming et des créations customisées, avec garantie et commande directe sur WhatsApp au +237 658 413 269.",
  },
  {
    category: "Salle de jeux vidéo Yaoundé",
    question: "Quelles activités propose le Gaming Center HOUSE GAME à Yaoundé ?",
    answer:
      "Notre espace gaming à Yaoundé propose des sessions sur consoles next-gen PS5/PS4 et PC, de la réalité virtuelle (VR), du rétro gaming, du Just Dance, un accès internet haut débit fibre, des espaces coworking et des retransmissions e-sport.",
  },
  {
    category: "Réparation consoles Yaoundé",
    question: "Réparez-vous les consoles PS4, PS5, Xbox et les manettes à Yaoundé ?",
    answer:
      "Oui. Notre atelier HG Service prend en charge le diagnostic express, la micro-soudure de port HDMI, le remplacement de joysticks anti-drift Hall Effect, le nettoyage complet et l'application de pâte thermique ou métal liquide, avec garantie d'intervention.",
  },
  {
    category: "Tournois eSport Cameroun",
    question: "Comment s'inscrire aux tournois eSport HOUSE GAME au Cameroun ?",
    answer:
      "Rendez-vous dans la rubrique ESPORT du site pour consulter les tournois ouverts (EA Sports FC, Tekken 8, Naruto Storm Connections, etc.), remplir le formulaire d'inscription en ligne et obtenir votre licence numérique officielle HOUSE GAME ID.",
  },
];

export const SEO_ARTICLES: SeoArticle[] = [
  {
    id: "art-ou-jouer-yaounde",
    slug: "ou-jouer-jeux-video-yaounde",
    title: "Où jouer aux jeux vidéo à Yaoundé ? Découvrez le Gaming Center HOUSE GAME",
    seoTitle: "Où jouer aux jeux vidéo à Yaoundé ? Gaming Center HOUSE GAME",
    metaDescription:
      "Vous cherchez une salle de jeux vidéo à Yaoundé ? Découvrez HOUSE GAME derrière Total Jouvence : PS5, VR, PC, rétro gaming et tournois eSport au Cameroun.",
    category: "Gaming Center",
    readTime: "4 min",
    publishedAt: "2026-03-10",
    updatedAt: "2026-11-28",
    keywords: [
      "salle de jeux vidéo à Yaoundé",
      "gaming center Cameroun",
      "espace gaming Yaoundé",
      "House Game Yaoundé",
      "réalité virtuelle Yaoundé",
    ],
    excerpt:
      "Guide complet pour trouver la meilleure salle gaming à Yaoundé : postes PlayStation 5, écrans 4K, réalité virtuelle, connexion fibre et ambiance e-sport.",
    altText: "Salle de jeux vidéo et gaming center HOUSE GAME à Yaoundé au Cameroun",
    ctaLabel: "Découvrir nos activités gaming sur place",
    ctaTab: "activities",
    sections: [
      {
        heading: "Un véritable Gaming Center au cœur de Yaoundé",
        paragraphs: [
          "Trouver une salle de jeux vidéo à Yaoundé offrant à la fois des écrans performants, des manettes bien entretenues et une vraie atmosphère de compétition n'est pas toujours simple. Implanté derrière Total Jouvence à Yaoundé, HOUSE GAME réunit dans un même lieu un espace gaming moderne, une boutique spécialisée et un pôle e-sport.",
          "Que vous veniez pour une session détente entre amis sur EA Sports FC, un affrontement sur Tekken 8, une immersion en réalité virtuelle (VR) ou une partie rétro gaming, chaque poste est configuré pour garantir fluidité et confort.",
        ],
        bullets: [
          "Postes PlayStation next-gen (PS5 & PS4) et PC gaming configurés",
          "Expériences de réalité virtuelle (VR) et sessions Just Dance",
          "Connexion haut débit et espaces adaptés aux joueurs et créateurs",
          "Adresse accessible : Derrière Total Jouvence, Yaoundé (Lun - Sam : 08h30 - 20h00)",
        ],
      },
      {
        heading: "Bien plus qu'une simple salle de jeux : un écosystème complet",
        paragraphs: [
          "Contrairement à une salle classique, HOUSE GAME Cameroun intègre aussi un atelier de maintenance (HG Service), des événements thématiques comme Apéro Gaming ou House Game Day (HG Event) et des formations via HG Campus.",
          "Vous pouvez tester les derniers titres sur place avant d'acheter votre propre console ou vos accessoires en boutique, le tout accompagné par des passionnés.",
        ],
      },
    ],
    faq: [
      {
        question: "Faut-il réserver pour jouer chez HOUSE GAME à Yaoundé ?",
        answer:
          "Vous pouvez passer directement derrière Total Jouvence aux horaires d'ouverture (08h30 - 20h00 du lundi au samedi) ou contacter l'équipe sur WhatsApp (+237 658 413 269) pour réserver un créneau ou un espace groupe.",
      },
    ],
  },
  {
    id: "art-acheter-ps4-ps5-cameroun",
    slug: "ou-acheter-ps4-ps5-cameroun",
    title: "Où acheter une PS4 ou une PS5 au Cameroun en toute confiance ?",
    seoTitle: "Vente PS4 & PS5 au Cameroun : Guide d'achat sûr | HOUSE GAME Yaoundé",
    metaDescription:
      "Où acheter une PS4 ou PS5 au Cameroun sans mauvaise surprise ? Conseils pour vérifier l'état de la console, la garantie et commander chez HOUSE GAME Yaoundé.",
    category: "Guides d'achat",
    readTime: "5 min",
    publishedAt: "2026-03-18",
    updatedAt: "2026-11-28",
    keywords: [
      "vente PS4 au Cameroun",
      "vente PS5 au Cameroun",
      "boutique jeux vidéo Cameroun",
      "PlayStation Cameroun",
      "House Game Cameroun",
    ],
    excerpt:
      "Tous les critères essentiels avant d'acheter une PlayStation 4 ou PlayStation 5 au Cameroun : garantie, manettes d'origine, stockage et tests atelier.",
    altText: "Vente de consoles PlayStation PS5 et PS4 certifiées chez HOUSE GAME Cameroun",
    ctaLabel: "Voir les consoles disponibles en Boutique",
    ctaTab: "shop",
    sections: [
      {
        heading: "Les points à vérifier avant d'acheter une PS4 ou une PS5 au Cameroun",
        paragraphs: [
          "La demande pour la vente de PS4 au Cameroun et la vente de PS5 au Cameroun ne cesse de grandir. Pour éviter les consoles reconditionnées à la hâte ou les accessoires contrefaits, il est primordial de passer par une boutique de jeux vidéo reconnue proposant un contrôle technique transparent.",
          "Chez HOUSE GAME à Yaoundé, chaque console neuve ou d'occasion révisée passe entre les mains de notre atelier interne pour vérifier le système de refroidissement, le port HDMI, le lecteur optique et l'état du stockage SSD/HDD.",
        ],
        bullets: [
          "Test complet de chauffe et silence du ventilateur en charge",
          "Vérification de l'authenticité des manettes DualShock 4 ou DualSense",
          "Présence d'une garantie boutique claire et d'un service après-vente sur place",
          "Possibilité de tester le matériel ou de commander via WhatsApp",
        ],
      },
      {
        heading: "Pourquoi commander dans la boutique HOUSE GAME Yaoundé ?",
        paragraphs: [
          "En choisissant HOUSE GAME Cameroun, vous bénéficiez de conseils personnalisés selon votre budget (PS3, PS4 Fat/Slim/Pro, PS5 Standard ou Slim, Xbox, Nintendo), d'un stock vérifié et de conseillers joignables directement au +237 658 413 269, +237 695 978 762 ou +237 694 853 477.",
        ],
      },
    ],
  },
  {
    id: "art-meilleurs-accessoires-gaming",
    slug: "meilleurs-accessoires-gaming-cameroun",
    title: "Les meilleurs accessoires gaming au Cameroun pour booster votre setup",
    seoTitle: "Accessoires Gaming Cameroun : Manettes, Casques & Setups | HOUSE GAME",
    metaDescription:
      "Découvrez les indispensables accessoires gaming au Cameroun : manettes PS5/PS4 officielles, casques, câbles HDMI haute vitesse et créations custom chez HOUSE GAME.",
    category: "Accessoires",
    readTime: "4 min",
    publishedAt: "2026-04-02",
    updatedAt: "2026-11-28",
    keywords: [
      "accessoires gaming Cameroun",
      "manettes PS5 Yaoundé",
      "manette PS4 originale Cameroun",
      "boutique jeux vidéo Cameroun",
    ],
    excerpt:
      "Manettes officielles, joysticks précis, câbles HDMI 2.1, casques gaming et customisation : comment bien équiper sa console ou son PC au Cameroun.",
    altText: "Accessoires gaming manettes officielles et équipement chez HOUSE GAME Yaoundé",
    ctaLabel: "Explorer les accessoires en Boutique",
    ctaTab: "shop",
    sections: [
      {
        heading: "1. Des manettes officielles et fiables pour la compétition",
        paragraphs: [
          "Dans les jeux exigeants comme EA Sports FC, Call of Duty ou Tekken 8, la réactivité des sticks analogiques et des gâchettes fait toute la différence. Privilégiez des manettes d'origine (DualSense PS5, DualShock 4, Xbox Wireless) plutôt que des copies bon marché sujettes au drift rapide.",
          "Si votre manette actuelle présente un stick qui dérive, notre atelier HG Service à Yaoundé propose également la réparation et la pose de joysticks magnétiques Hall Effect.",
        ],
      },
      {
        heading: "2. Audio, affichage et protection électrique",
        paragraphs: [
          "Un bon casque gaming améliore l'immersion et le jeu en équipe, tandis qu'un câble HDMI certifié et une protection contre les variations de tension préservent votre console et votre téléviseur au quotidien.",
        ],
        bullets: [
          "Casques filaires et sans fil compatibles PS5, PS4, Xbox et PC",
          "Stations de recharge double pour manettes",
          "Câbles HDMI haute vitesse et accessoires high-tech",
          "Customisations et finitions exclusives disponibles en boutique",
        ],
      },
    ],
  },
  {
    id: "art-choisir-playstation-ps3-ps4-ps5",
    slug: "comment-choisir-console-playstation-ps3-ps4-ps5",
    title: "Comment choisir sa console PlayStation : PS3, PS4 ou PS5 au Cameroun ?",
    seoTitle: "Choisir sa PlayStation (PS3, PS4 ou PS5) au Cameroun | HOUSE GAME",
    metaDescription:
      "PS3, PS4 Slim/Pro ou PS5 : comparatif clair pour choisir la meilleure console PlayStation selon votre budget et vos jeux au Cameroun avec HOUSE GAME.",
    category: "Guides d'achat",
    readTime: "5 min",
    publishedAt: "2026-04-15",
    updatedAt: "2026-11-28",
    keywords: [
      "PlayStation Cameroun",
      "vente PS4 Cameroun",
      "vente PS5 Cameroun",
      "console PS3 Yaoundé",
      "House Game Cameroun",
    ],
    excerpt:
      "Comparatif pratique entre PS3, PS4 et PS5 pour faire le meilleur choix au Cameroun selon votre écran, votre catalogue de jeux et votre budget.",
    altText: "Comparatif consoles PlayStation PS3 PS4 et PS5 HOUSE GAME Cameroun",
    ctaLabel: "Comparer nos consoles en Boutique",
    ctaTab: "shop",
    sections: [
      {
        heading: "PlayStation 3 (PS3) : l'option accessible et conviviale",
        paragraphs: [
          "La PS3 reste appréciée pour son tarif très accessible et son immense ludothèque de jeux cultes en solo ou en multijoueur local. C'est un excellent choix pour débuter ou pour un espace loisirs familial.",
        ],
      },
      {
        heading: "PlayStation 4 (PS4 Slim / Pro) : le meilleur équilibre prix & catalogue",
        paragraphs: [
          "La PS4 demeure la console incontournable au Cameroun grâce à des graphismes solides en Full HD (ou 4K dynamique sur PS4 Pro) et un catalogue gigantesque incluant football, combat, aventure et jeux familiaux à prix maîtrisé.",
        ],
      },
      {
        heading: "PlayStation 5 (PS5) : la puissance next-gen et l'e-sport actuel",
        paragraphs: [
          "Avec son SSD ultra-rapide, son affichage jusqu'en 4K 120 Hz et la manette DualSense à retour haptique, la PS5 est la référence pour les derniers jeux AAA et les compétitions e-sport officielles.",
        ],
        bullets: [
          "Budget maîtrisé / rétro accessible : PS3 révisée et garantie",
          "Polyvalence & meilleur rapport qualité/prix : PS4 Slim ou PS4 Pro",
          "Performances ultimes & tournois récents : PS5 Standard ou Digital",
        ],
      },
    ],
  },
  {
    id: "art-evenements-esport-cameroun",
    slug: "evenements-esport-cameroun",
    title: "Les événements eSport et tournois gaming au Cameroun avec HOUSE GAME",
    seoTitle: "Tournois & Événements eSport Cameroun | Arène HOUSE GAME Yaoundé",
    metaDescription:
      "Participez aux tournois eSport au Cameroun : EA Sports FC, Tekken 8, cash prizes, licence joueur officielle et classements en direct chez HOUSE GAME Yaoundé.",
    category: "E-Sport & Communauté",
    readTime: "4 min",
    publishedAt: "2026-05-05",
    updatedAt: "2026-11-28",
    keywords: [
      "tournois eSport Cameroun",
      "eSport Cameroun",
      "tournoi gaming Cameroun",
      "compétition jeux vidéo Yaoundé",
      "House Game Esport",
    ],
    excerpt:
      "Découvrez comment HOUSE GAME structure la scène compétitive à Yaoundé : tournois officiels, licences numériques, cash prizes et grands formats HG Event.",
    altText: "Compétition et tournoi eSport HOUSE GAME à Yaoundé Cameroun",
    ctaLabel: "Voir les tournois eSport ouverts",
    ctaTab: "esport",
    sections: [
      {
        heading: "Une scène eSport structurée avec classements transparents",
        paragraphs: [
          "L'eSport au Cameroun attire chaque mois de nouveaux talents sur EA Sports FC, Tekken 8, Naruto Storm Connections et d'autres disciplines phares. Chez HOUSE GAME, chaque tournoi est encadré par un règlement officiel, un système d'inscription en ligne, une licence numérique joueur (HOUSE GAME ID) et un classement calculé selon un barème clair (3 points victoire, 1 point match nul, 0 défaite).",
        ],
        bullets: [
          "Inscriptions en ligne rapides depuis la rubrique ESPORT",
          "Carte de licence numérique officielle avec identifiant joueur",
          "Classements publics et palmarès mis à jour en temps réel",
          "Cash prizes garantis et trophées lors des compétitions officielles",
        ],
      },
      {
        heading: "Les grands rendez-vous HG Event à Yaoundé",
        paragraphs: [
          "En plus des tournois compétitifs, HOUSE GAME anime la culture geek et gaming au Cameroun avec des concepts originaux : Apéro Gaming, House Game Day, HG Challenge, Question pour un Gameur, Afro-Respawn et Fashion Week Otaku.",
        ],
      },
    ],
  },
  {
    id: "art-rejoindre-communaute-gaming-yaounde",
    slug: "rejoindre-communaute-gaming-yaounde",
    title: "Pourquoi rejoindre une communauté gaming et e-sport à Yaoundé ?",
    seoTitle: "Communauté Gaming & eSport à Yaoundé | Rejoindre HOUSE GAME",
    metaDescription:
      "Progresser en e-sport, participer aux événements geek, apprendre avec HG Campus et partager votre passion : découvrez la communauté HOUSE GAME à Yaoundé.",
    category: "E-Sport & Communauté",
    readTime: "4 min",
    publishedAt: "2026-05-20",
    updatedAt: "2026-11-28",
    keywords: [
      "communauté gaming Yaoundé",
      "gaming Yaoundé",
      "HG Campus",
      "House Game Cameroun",
      "eSport Yaoundé",
    ],
    excerpt:
      "Rencontres entre joueurs, progression compétitive, masterclasses HG Campus et événements conviviaux : les avantages de rejoindre le hub HOUSE GAME à Yaoundé.",
    altText: "Communauté de joueurs gaming et e-sport HOUSE GAME Yaoundé",
    ctaLabel: "Découvrir HG Event & la communauté",
    ctaTab: "events",
    sections: [
      {
        heading: "Progresser plus vite et partager sa passion en local",
        paragraphs: [
          "Jouer seul chez soi a ses limites. Rejoindre une communauté gaming active à Yaoundé permet de se mesurer à des adversaires de haut niveau en local sans latence réseau, d'échanger des stratégies et de vivre de vraies émotions lors des finales.",
          "Au sein de HOUSE GAME, débutants et joueurs confirmés se côtoient dans un cadre encadré, respectueux et passionné.",
        ],
      },
      {
        heading: "Se former aux métiers du numérique et du jeu vidéo avec HG Campus",
        paragraphs: [
          "La passion du jeu vidéo ouvre aussi des portes professionnelles : streaming, organisation d'événements e-sport, création de contenu ou maintenance électronique. À travers HG Campus, HOUSE GAME accompagne les jeunes talents camerounais souhaitant transformer leur passion en compétences concrètes.",
        ],
        bullets: [
          "Afterworks Apéro Gaming et quiz Question pour un Gameur",
          "Ateliers et masterclasses pratiques via HG Campus",
          "Accompagnement technique continu dans notre atelier derrière Total Jouvence",
        ],
      },
    ],
  },
];

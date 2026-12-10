/**
 * BARAKA TRANSIT — Persistance JSON atomique, authentification Admin & aides métier
 * Zéro dépendance externe (Node.js built-in uniquement).
 */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const DEFAULT_DB_PATH = path.join(__dirname, "db.json");
const SUPER_ADMIN_EMAIL = "ngouyefama17@gmail.com";
const ALL_PERMISSIONS = [
  "overview",
  "shipments",
  "products",
  "partners",
  "inquiries",
  "cms",
  "settings",
  "users"
];

function getDefaultRoles() {
  return [
    {
      id: "super_admin",
      name: "Super Administrateur",
      description: "Accès complet à toutes les sections, paramètres et gestion des utilisateurs.",
      permissions: ALL_PERMISSIONS.slice(),
      system: true
    },
    {
      id: "gestionnaire_colis",
      name: "Gestionnaire Colis & Logistique",
      description: "Création et suivi des colis, génération de reçus et traitement des demandes clients.",
      permissions: ["overview", "shipments", "inquiries"],
      system: false
    },
    {
      id: "commercial",
      name: "Commercial & Catalogue",
      description: "Gestion du catalogue produits, des partenaires « Confiance » et des devis clients.",
      permissions: ["overview", "products", "partners", "inquiries"],
      system: false
    },
    {
      id: "editeur_site",
      name: "Éditeur Contenu & Réseaux",
      description: "Modification des textes, images, services, témoignages, réseaux sociaux et catalogue.",
      permissions: ["overview", "cms", "products", "partners"],
      system: false
    }
  ];
}

function getDbPath() {
  return process.env.BARAKA_DB_PATH ? path.resolve(process.env.BARAKA_DB_PATH) : DEFAULT_DB_PATH;
}

const TOKEN_SECRET =
  process.env.ADMIN_SECRET || "baraka-transit-dakar-secret-key-change-in-prod-2026";

function hashPassword(password, salt) {
  const actualSalt = salt || crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(String(password), actualSalt, 64).toString("hex");
  return { salt: actualSalt, hash };
}

function verifyPassword(password, salt, expectedHash) {
  const candidate = crypto.scryptSync(String(password), String(salt), 64);
  const expected = Buffer.from(String(expectedHash), "hex");
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

function createToken(email) {
  const payload = {
    email,
    exp: Date.now() + 24 * 60 * 60 * 1000
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", TOKEN_SECRET).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}

function verifyToken(token) {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac("sha256", TOKEN_SECRET).update(encoded).digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    if (!payload.exp || Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

function buildDefaultSteps(origin, mode) {
  const cleanOrigin = origin || "Guangzhou, Chine";
  const cleanMode = mode || "Fret Aérien Chine–Sénégal";
  return [
    {
      title: "Commande vérifiée & paiement fournisseur RMB",
      location: `Bureau Ouest Foire / ${cleanOrigin}`,
      date: "Validé",
      detail: "Commande enregistrée et règlement fournisseur confirmé."
    },
    {
      title: "Réception & contrôle qualité entrepôt Chine",
      location: cleanOrigin,
      date: "En attente",
      detail: "Vérification de quantité, pesée/cubage et emballage export."
    },
    {
      title: "Expédition internationale en cours",
      location: `Départ ${cleanOrigin}`,
      date: "En attente",
      detail: `Prise en charge sur liaison ${cleanMode}.`
    },
    {
      title: "Acheminement & pré-dédouanement",
      location: "Corridor Chine → Sénégal",
      date: "En attente",
      detail: "Transmission du manifeste à notre équipe douane à Dakar."
    },
    {
      title: "Arrivée Dakar & formalités douanières",
      location: "Dakar, Sénégal",
      date: "En attente",
      detail: "Dédouanement et sortie sous douane par BARAKA TRANSIT."
    },
    {
      title: "Disponible au dépôt Parcelles Assainies Unité 17",
      location: "Dépôt Parcelles Assainies Unité 17, Dakar",
      date: "En attente",
      detail: "Notification WhatsApp envoyée dès mise à disposition pour retrait."
    }
  ];
}

function getDefaultCms() {
  return {
    identity: {
      companyName: "BARAKA TRANSIT",
      tagline: "Transit, transport et accompagnement à l'importation depuis la Chine vers le Sénégal",
      officeAddress: "Ouest Foire, Dakar",
      warehouseAddress: "Parcelles Assainies Unité 17, Dakar",
      phone1: "78 923 51 26",
      phone2: "70 116 66 89",
      whatsappPrimary: "221789235126",
      whatsappSecondary: "221701166689",
      email: "contact@barakatransit.com",
      hours: "Lundi – Samedi : 08h30 – 18h30",
      logoUrl: "",
      primaryColor: "#0F6B4B",
      accentColor: "#D4A017",
      ninea: "013103461/SN.DKR.2026.A.20604",
      showClock: true,
      clockTimezone: "local"
    },
    socials: [
      {
        id: "SOC-FB",
        name: "Facebook",
        platform: "facebook",
        url: "https://www.facebook.com/share/19H3vsqEY9/?mibextid=wwXIfr"
      },
      {
        id: "SOC-IG",
        name: "Instagram",
        platform: "instagram",
        url: "https://www.instagram.com/baraka_transit?stkn=dmh3N2s5bnF2cGl4"
      }
    ],
    delays: {
      express: "3 à 5 jours ouvrés",
      aerien: "7 à 10 jours ouvrés",
      maritime: "35 à 45 jours"
    },
    home: {
      heroEyebrow: "Corridor Commercial Chine ↔ Sénégal",
      heroTitle: "Votre partenaire fiable pour importer de la Chine vers le Sénégal",
      heroLead: "BARAKA TRANSIT accompagne les commerçants, entreprises et particuliers sénégalais de l'achat sur Alibaba et 1688 jusqu'au dédouanement et à la livraison à Dakar : paiement fournisseurs en RMB, fret express, aérien et maritime sécurisé.",
      heroImageUrl: "",
      aboutTitle: "Un pont logistique sûr entre vos fournisseurs chinois et le marché sénégalais",
      aboutText1: "Spécialisée dans le transit, le transport international et l'accompagnement à l'importation depuis la Chine vers le Sénégal, BARAKA TRANSIT simplifie chaque maillon de votre chaîne d'approvisionnement.",
      aboutText2: "Que vous achetiez sur Alibaba, 1688 ou directement en usine, notre équipe gère vos règlements fournisseurs en CFA / RMB (Alipay, WeChat Pay), la réception et la vérification en Chine, l'expédition rapide et le dédouanement à Dakar.",
      warehouseImageUrl: "",
      ctaTitle: "Prêt à lancer votre prochaine importation depuis la Chine ?",
      ctaText: "Échangez directement avec un conseiller BARAKA TRANSIT sur WhatsApp pour recevoir un devis rapide ou régler un fournisseur chinois dès aujourd'hui."
    },
    about: {
      storyTitle: "Née pour rendre l'importation Chine–Sénégal simple, sûre et accessible",
      storyP1: "BARAKA TRANSIT est une entreprise sénégalaise spécialisée dans le transit, le transport international et l'accompagnement global à l'importation depuis la Chine vers le Sénégal.",
      storyP2: "Face aux difficultés rencontrées par les commerçants et entrepreneurs — barrière de la langue avec les usines chinoises, blocages de paiement en RMB, incertitude sur les délais et démarches douanières — nous avons bâti un dispositif intégré reliant directement les grands bassins industriels chinois (Guangzhou, Shenzhen, Yiwu) à Dakar.",
      mission: "Offrir aux PME, boutiquiers, e-commerçants et particuliers du Sénégal un partenaire de confiance capable de gérer leurs achats en Chine, leurs règlements en RMB, l'acheminement multimodal et le dédouanement dans la plus grande sérénité.",
      vision: "Devenir la référence sénégalaise du transit Chine–Afrique de l'Ouest en combinant présence humaine de proximité à Dakar, réseau fiable en Chine et outils numériques clairs pour le suivi et l'estimation des coûts.",
      commitments: [
        { title: "1. Sécurité des fonds & colis", text: "Traçabilité de vos règlements CFA / RMB et contrôle physique systématique des marchandises avant expédition." },
        { title: "2. Clarté tarifaire", text: "Des devis détaillés avant tout engagement, sans frais dissimulés à l'arrivée au dépôt." },
        { title: "3. Respect des délais", text: "Planification hebdomadaire des départs express, aériens et maritimes pour sécuriser vos stocks." },
        { title: "4. Accompagnement humain", text: "Une équipe disponible au bureau d'Ouest Foire, au dépôt PA Unité 17 et sur WhatsApp 6j/7." }
      ]
    },
    services: [
      {
        id: "SRV-01",
        tag: "Service 01 • Sourcing",
        title: "Achat de marchandises en Chine (Alibaba et 1688)",
        summary: "Sélection de fournisseurs fiables, négociation des prix usine, vérification des fiches produits et passation de commande sécurisée.",
        bullets: [
          "Sourcing et vérification de la fiabilité du vendeur",
          "Négociation des quantités, variantes et prix locaux",
          "Réception et consolidation dans notre entrepôt en Chine"
        ],
        waMessage: "Bonjour BARAKA TRANSIT, je souhaite passer une commande d'achat sur Alibaba / 1688."
      },
      {
        id: "SRV-02",
        tag: "Service 02 • Règlements",
        title: "Paiement fournisseurs en Chine (CFA, RMB, Alipay et WeChat Pay)",
        summary: "Conversion rapide et sécurisée de vos CFA en Yuan (RMB) pour régler instantanément vos fournisseurs chinois avec reçu justificatif.",
        bullets: [
          "Transferts instantanés via Alipay et WeChat Pay",
          "Paiement direct de factures et comptes bancaires RMB",
          "Capture de preuve de règlement envoyée immédiatement"
        ],
        waMessage: "Bonjour BARAKA TRANSIT, je souhaite connaître le taux du jour pour payer un fournisseur en RMB (Alipay / WeChat Pay)."
      },
      {
        id: "SRV-03",
        tag: "Service 03 • 3 à 5 jours",
        title: "Fret express Chine–Sénégal",
        summary: "Acheminement prioritaire en 3 à 5 jours ouvrés pour vos colis urgents, échantillons commerciaux et commandes express.",
        bullets: [
          "Délai indicatif rapide : 3 à 5 jours ouvrés",
          "Traitement prioritaire à l'embarquement et à l'arrivée",
          "Retrait direct au dépôt Parcelles Assainies Unité 17"
        ],
        waMessage: "Bonjour BARAKA TRANSIT, je veux envoyer un colis en Fret Express Chine–Sénégal."
      },
      {
        id: "SRV-04",
        tag: "Service 04 • 7 à 10 jours",
        title: "Fret aérien Chine–Sénégal",
        summary: "Expéditions aériennes régulières (7 à 10 jours ouvrés) pour les articles standard, téléphonie, électronique et cosmétiques.",
        bullets: [
          "Départs hebdomadaires depuis Guangzhou / Shenzhen",
          "Prise en charge des marchandises normales et spéciales (batteries, liquides)",
          "Facturation transparente au kilogramme réel ou volumétrique"
        ],
        waMessage: "Bonjour BARAKA TRANSIT, je souhaite un devis pour du Fret Aérien Chine–Sénégal."
      },
      {
        id: "SRV-05",
        tag: "Service 05 • 35 à 45 jours",
        title: "Fret maritime Chine–Sénégal",
        summary: "Groupage LCL au mètre cube (CBM) ou conteneur complet pour vos équipements, mobiliers et achats de gros à coût optimisé.",
        bullets: [
          "Idéal pour meubles, machines, matériaux et gros volumes",
          "Consolidation sécurisée de plusieurs fournisseurs dans un seul lot",
          "Dépotage et gestion de sortie portuaire à Dakar"
        ],
        waMessage: "Bonjour BARAKA TRANSIT, je souhaite expédier des marchandises par Fret Maritime (CBM) vers Dakar."
      },
      {
        id: "SRV-06",
        tag: "Service 06 • Coordination",
        title: "Suivi des commandes et des fournisseurs",
        summary: "Coordination directe avec vos usines et vendeurs en Chine, contrôle visuel et suivi en ligne de vos colis.",
        bullets: [
          "Relance des fournisseurs et suivi de fabrication",
          "Contrôle visuel (photos / vidéos) et comptage à la réception",
          "Numéro de suivi BARAKA TRANSIT consultable en ligne"
        ],
        waMessage: "Bonjour BARAKA TRANSIT, je souhaite un suivi de commande fournisseur en Chine."
      },
      {
        id: "SRV-07",
        tag: "Service 07 • Clé en main",
        title: "Accompagnement à l'importation et dédouanement",
        summary: "Conseil aux importateurs et gestion complète des formalités douanières à l'AIBD et au Port de Dakar.",
        bullets: [
          "Conseil sur les produits adaptés et optimisation des coûts logistiques",
          "Préparation des manifestes et documents douaniers",
          "Dédouanement complet AIBD & Port Autonome de Dakar"
        ],
        waMessage: "Bonjour BARAKA TRANSIT, j'ai besoin d'un accompagnement à l'importation et au dédouanement."
      }
    ],
    testimonials: [
      {
        id: "TST-1",
        name: "Fatou Sarr",
        role: "Boutique prêt-à-porter • Dakar Plateau",
        quote: "« Grâce à BARAKA TRANSIT, je commande chaque mois mes articles sur 1688 sans souci de paiement. Je règle en CFA au bureau d'Ouest Foire et mes fournisseurs reçoivent le RMB dans l'heure via Alipay. »",
        rating: 5
      },
      {
        id: "TST-2",
        name: "Mamadou Ndiaye",
        role: "Accessoires & Électronique • Parcelles Assainies",
        quote: "« Leur fret aérien est régulier et le suivi étape par étape est rassurant. Dès que le colis est dédouané, je reçois un message WhatsApp pour le récupérer facilement au dépôt Parcelles Assainies Unité 17. »",
        rating: 5
      },
      {
        id: "TST-3",
        name: "Ibrahima Diallo",
        role: "Équipement commercial • Pikine / Dakar",
        quote: "« Pour nos équipements lourds en groupage maritime depuis Yiwu, l'accompagnement a été transparent du contrôle en entrepôt jusqu'à la sortie du Port de Dakar. Équipe sérieuse et disponible. »",
        rating: 5
      }
    ]
  };
}

function getSeedData() {
  const initialPassword = process.env.ADMIN_PASSWORD || "Admin2026";
  const { salt, hash } = hashPassword(initialPassword);
  const nowIso = new Date().toISOString();

  return {
    settings: {
      foundedYear: "2024",
      rmbRateFcfa: 90,
      rates: {
        express: 11500,
        aerien: 8500,
        aerienSpecialSurcharge: 1500,
        maritime: 240000
      },
      cms: getDefaultCms()
    },
    admin: {
      email: SUPER_ADMIN_EMAIL,
      role: "super_admin",
      passwordSalt: salt,
      passwordHash: hash
    },
    roles: getDefaultRoles(),
    users: [
      {
        id: "USR-001",
        name: "Super Admin BARAKA TRANSIT",
        email: SUPER_ADMIN_EMAIL,
        roleId: "super_admin",
        active: true,
        isProtected: true,
        passwordSalt: salt,
        passwordHash: hash,
        createdAt: nowIso
      }
    ],
    shipments: [
      {
        code: "BRK-2026-001",
        client: "Boutique Almadies Mode",
        clientPhone: "221789235126",
        origin: "Guangzhou, Chine",
        destination: "Dépôt Parcelles Assainies Unité 17, Dakar",
        mode: "Fret Aérien Chine–Sénégal",
        weightOrVolume: "24,5 kg (2 colis)",
        eta: "Arrivée estimée sous 48h",
        status: "En transit vers Dakar",
        statusTone: "active",
        currentStepIndex: 3,
        updatedAt: "2026-12-07T09:00:00.000Z",
        steps: [
          {
            title: "Commande vérifiée & paiement fournisseur RMB",
            location: "Bureau Ouest Foire / Guangzhou",
            date: "02 déc. 2026 • 10:15",
            detail: "Fournisseur 1688 réglé en RMB via Alipay et bon de commande validé."
          },
          {
            title: "Réception & contrôle qualité entrepôt Chine",
            location: "Entrepôt Guangzhou, Chine",
            date: "04 déc. 2026 • 16:40",
            detail: "2 cartons réceptionnés, pesés (24,5 kg) et reconditionnés pour l'export."
          },
          {
            title: "Expédition internationale en cours",
            location: "Aéroport de Guangzhou (CAN)",
            date: "05 déc. 2026 • 23:20",
            detail: "Chargement confirmé sur vol cargo vers l'Aéroport International Blaise Diagne (AIBD)."
          },
          {
            title: "Acheminement & pré-dédouanement",
            location: "Corridor aérien Chine → Sénégal",
            date: "07 déc. 2026 • 09:00",
            detail: "Manifeste transmis à l'équipe de dédouanement BARAKA TRANSIT à Dakar."
          },
          {
            title: "Arrivée Dakar & formalités douanières",
            location: "AIBD / Dakar, Sénégal",
            date: "En attente",
            detail: "Sortie sous douane et transfert vers notre dépôt."
          },
          {
            title: "Disponible au dépôt Parcelles Assainies Unité 17",
            location: "Parcelles Assainies Unité 17, Dakar",
            date: "En attente",
            detail: "Notification WhatsApp envoyée dès mise à disposition pour retrait."
          }
        ]
      },
      {
        code: "BRK-2026-002",
        client: "Sénégal Tech Import",
        clientPhone: "221701166689",
        origin: "Shenzhen, Chine",
        destination: "Dépôt Parcelles Assainies Unité 17, Dakar",
        mode: "Fret Express Chine–Sénégal",
        weightOrVolume: "6,2 kg (1 colis)",
        eta: "Disponible dès maintenant",
        status: "Disponible au dépôt",
        statusTone: "done",
        currentStepIndex: 5,
        updatedAt: "2026-12-06T09:30:00.000Z",
        steps: [
          {
            title: "Validation commande & étiquetage express",
            location: "Shenzhen, Chine",
            date: "01 déc. 2026 • 11:05",
            detail: "Achat Alibaba vérifié et pris en charge en ligne express prioritaire."
          },
          {
            title: "Contrôle & sécurisation du colis",
            location: "Hub Express Shenzhen",
            date: "01 déc. 2026 • 19:30",
            detail: "Vérification de conformité et emballage renforcé."
          },
          {
            title: "Départ vol express Chine",
            location: "Hong Kong / Shenzhen",
            date: "02 déc. 2026 • 22:10",
            detail: "Colis acheminé par liaison aérienne express."
          },
          {
            title: "Arrivée à Dakar (AIBD)",
            location: "Dakar, Sénégal",
            date: "05 déc. 2026 • 08:45",
            detail: "Vol réceptionné et pris en charge par nos agents."
          },
          {
            title: "Dédouanement effectué",
            location: "Dakar, Sénégal",
            date: "05 déc. 2026 • 15:20",
            detail: "Procédure douanière finalisée sans anomalie."
          },
          {
            title: "Disponible au dépôt Parcelles Assainies Unité 17",
            location: "Dépôt Parcelles Assainies Unité 17, Dakar",
            date: "06 déc. 2026 • 09:30",
            detail: "Prêt pour retrait muni de votre pièce d'identité ou bon WhatsApp."
          }
        ]
      },
      {
        code: "BRK-2026-003",
        client: "Maison Touba Équipement",
        clientPhone: "221789235126",
        origin: "Yiwu, Chine",
        destination: "Port Autonome de Dakar / Dépôt PA Unité 17",
        mode: "Fret Maritime Chine–Sénégal",
        weightOrVolume: "3,4 CBM (18 cartons)",
        eta: "Arrivée portuaire estimée : ~18 jours",
        status: "En mer (conteneur groupage)",
        statusTone: "active",
        currentStepIndex: 2,
        updatedAt: "2026-11-22T06:00:00.000Z",
        steps: [
          {
            title: "Sourcing Yiwu & règlement fournisseur",
            location: "Yiwu, Chine",
            date: "14 nov. 2026 • 14:00",
            detail: "Paiement fournisseur effectué en RMB et consolidation confirmée."
          },
          {
            title: "Empotage conteneur LCL",
            location: "Entrepôt portuaire Ningbo, Chine",
            date: "19 nov. 2026 • 17:15",
            detail: "18 cartons mesurés (3,4 m³), palettisés et chargés en conteneur."
          },
          {
            title: "Traversée maritime vers Dakar",
            location: "Océan Indien / Atlantique",
            date: "22 nov. 2026 • 06:00",
            detail: "Navire en route vers le Port Autonome de Dakar."
          },
          {
            title: "Arrivée Port Autonome de Dakar",
            location: "Port de Dakar, Sénégal",
            date: "À venir",
            detail: "Déchargement du conteneur et ouverture du manifeste."
          },
          {
            title: "Dédouanement & dépotage",
            location: "Dakar, Sénégal",
            date: "À venir",
            detail: "Prise en charge complète des formalités par BARAKA TRANSIT."
          },
          {
            title: "Mise à disposition au dépôt",
            location: "Dépôt Parcelles Assainies Unité 17, Dakar",
            date: "À venir",
            detail: "Retrait sur rendez-vous ou livraison locale à Dakar."
          }
        ]
      },
      {
        code: "BRK-2026-004",
        client: "Dakar Beauté Distribution",
        clientPhone: "221701166689",
        origin: "Guangzhou, Chine",
        destination: "Dépôt Parcelles Assainies Unité 17, Dakar",
        mode: "Achat 1688 + Fret Aérien",
        weightOrVolume: "14,0 kg (1 colis en préparation)",
        eta: "Départ prochain vol sous 48h",
        status: "Contrôle qualité à Guangzhou",
        statusTone: "active",
        currentStepIndex: 1,
        updatedAt: "2026-12-07T11:10:00.000Z",
        steps: [
          {
            title: "Achat 1688 & paiement WeChat Pay",
            location: "Bureau Ouest Foire / Chine",
            date: "05 déc. 2026 • 12:30",
            detail: "Commande passée auprès du fournisseur chinois et réglée en RMB."
          },
          {
            title: "Réception & vérification photo/vidéo",
            location: "Entrepôt Guangzhou, Chine",
            date: "07 déc. 2026 • 11:10",
            detail: "Articles conformes à la commande, emballage export en cours."
          },
          {
            title: "Embarquement vol cargo Chine–Sénégal",
            location: "Guangzhou, Chine",
            date: "Prévu",
            detail: "Attribution au prochain groupage aérien hebdomadaire."
          },
          {
            title: "Transit aérien vers AIBD",
            location: "En vol",
            date: "En attente",
            detail: "Acheminement sécurisé vers Dakar."
          },
          {
            title: "Dédouanement à l'arrivée",
            location: "Dakar, Sénégal",
            date: "En attente",
            detail: "Traitement rapide à la réception du fret."
          },
          {
            title: "Retrait au dépôt Parcelles Assainies Unité 17",
            location: "Parcelles Assainies Unité 17, Dakar",
            date: "En attente",
            detail: "Alerte WhatsApp envoyée dès disponibilité."
          }
        ]
      }
    ],
    inquiries: [
      {
        id: "DEM-1001",
        name: "Awa Ndiaye",
        phone: "77 458 12 30",
        email: "awa.boutique@exemple.sn",
        service: "Paiement fournisseurs en Chine (CFA, RMB, Alipay et WeChat Pay)",
        message: "Bonjour, je souhaite payer une facture de 4 500 RMB sur 1688 via Alipay cette semaine.",
        status: "Nouveau",
        createdAt: "2026-12-07T08:45:00.000Z"
      },
      {
        id: "DEM-1002",
        name: "Cheikh Diouf",
        phone: "76 310 88 19",
        email: "",
        service: "Fret maritime Chine-Sénégal",
        message: "Estimation pour 2,5 CBM de matériel de cuisine depuis Yiwu vers Dakar.",
        status: "En cours",
        createdAt: "2026-12-06T15:20:00.000Z"
      }
    ],
    products: getDefaultProducts(),
    partners: getDefaultPartners()
  };
}

function getDefaultPartners() {
  const now = "2026-12-07T10:00:00.000Z";
  return [
    { id: "PRT-101", name: "Almadies Mode Dakar", sector: "Prêt-à-porter & Chaussures", logoUrl: "", initials: "AM", createdAt: now },
    { id: "PRT-102", name: "Sénégal Tech Import", sector: "Téléphonie & Accessoires", logoUrl: "", initials: "ST", createdAt: now },
    { id: "PRT-103", name: "Maison Touba Équipement", sector: "Matériel & Gros Volumes", logoUrl: "", initials: "MT", createdAt: now },
    { id: "PRT-104", name: "Dakar Beauté Distribution", sector: "Cosmétiques & Soins", logoUrl: "", initials: "DB", createdAt: now },
    { id: "PRT-105", name: "Teranga Home & Déco", sector: "Maison & Mobilier", logoUrl: "", initials: "TH", createdAt: now },
    { id: "PRT-106", name: "Ouest Foire Distribution", sector: "Commerce Général", logoUrl: "", initials: "OF", createdAt: now }
  ];
}

function getDefaultProducts() {
  const now = "2026-12-07T10:00:00.000Z";
  return [
    {
      id: "PRD-1001",
      name: "Lot Écouteurs Sans Fil Bluetooth Pro (x10)",
      category: "Électronique",
      priceFcfa: 45000,
      priceRmb: 480,
      moq: "1 lot (10 pièces)",
      shippingMode: "Fret Aérien",
      imageUrl: "",
      description: "Pack revendeur testé en entrepôt à Guangzhou, idéal boutiques téléphonie et e-commerce à Dakar.",
      published: true,
      featured: true,
      createdAt: now,
      updatedAt: now
    },
    {
      id: "PRD-1002",
      name: "Série Sacs à Main Cuir PU Tendance (x12)",
      category: "Mode & Accessoires",
      priceFcfa: 68000,
      priceRmb: 750,
      moq: "12 pièces mixtes",
      shippingMode: "Fret Aérien",
      imageUrl: "",
      description: "Assortiment de coloris tendance sélectionnés auprès de fournisseurs vérifiés 1688.",
      published: true,
      featured: true,
      createdAt: now,
      updatedAt: now
    },
    {
      id: "PRD-1003",
      name: "Extracteur & Blender Professionnel Inox 2L",
      category: "Maison & Cuisine",
      priceFcfa: 38500,
      priceRmb: 410,
      moq: "2 unités",
      shippingMode: "Fret Maritime",
      imageUrl: "",
      description: "Appareil haute puissance pour restaurants, jus locaux et boutiques d'électroménager.",
      published: true,
      featured: true,
      createdAt: now,
      updatedAt: now
    }
  ];
}

function ensureDb() {
  const dbPath = getDbPath();
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  if (!fs.existsSync(dbPath)) {
    writeDb(getSeedData());
  }
}

function readDb() {
  ensureDb();
  const raw = fs.readFileSync(getDbPath(), "utf8");
  const data = JSON.parse(raw);
  let changed = false;
  if (!Array.isArray(data.products)) {
    data.products = getDefaultProducts();
    changed = true;
  }
  if (!Array.isArray(data.partners)) {
    data.partners = getDefaultPartners();
    changed = true;
  }
  if (!data.settings || !data.settings.cms) {
    data.settings = data.settings || {};
    data.settings.cms = getDefaultCms();
    changed = true;
  } else {
    const defCms = getDefaultCms();
    if (data.settings.cms.identity) {
      if (typeof data.settings.cms.identity.showClock === "undefined") {
        data.settings.cms.identity.showClock = true;
        data.settings.cms.identity.clockTimezone = data.settings.cms.identity.clockTimezone || "local";
        changed = true;
      }
      if (typeof data.settings.cms.identity.ninea === "undefined") {
        data.settings.cms.identity.ninea = defCms.identity.ninea;
        changed = true;
      }
    }
    if (!Array.isArray(data.settings.cms.socials)) {
      data.settings.cms.socials = defCms.socials;
      changed = true;
    }
  }
  if (!Array.isArray(data.roles) || data.roles.length === 0) {
    data.roles = getDefaultRoles();
    changed = true;
  }
  if (!Array.isArray(data.users) || data.users.length === 0) {
    const adminCreds = data.admin || {};
    const fallbackCreds = hashPassword(process.env.ADMIN_PASSWORD || "Admin2026");
    data.users = [
      {
        id: "USR-001",
        name: "Super Admin BARAKA TRANSIT",
        email: String(adminCreds.email || SUPER_ADMIN_EMAIL).toLowerCase(),
        roleId: "super_admin",
        active: true,
        isProtected: true,
        passwordSalt: adminCreds.passwordSalt || fallbackCreds.salt,
        passwordHash: adminCreds.passwordHash || fallbackCreds.hash,
        createdAt: new Date().toISOString()
      }
    ];
    changed = true;
  }
  if (changed) writeDb(data);
  return data;
}

function writeDb(data) {
  const dbPath = getDbPath();
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tmpPath = `${dbPath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), "utf8");
  fs.renameSync(tmpPath, dbPath);
}

function generateTrackingCode(existingShipments) {
  const year = new Date().getFullYear();
  const existing = new Set((existingShipments || []).map((s) => String(s.code).toUpperCase()));
  let num = (existingShipments || []).length + 1;
  while (true) {
    const candidate = `BRK-${year}-${String(num).padStart(3, "0")}`;
    if (!existing.has(candidate)) return candidate;
    num += 1;
  }
}

function generateProductId(existingProducts) {
  const existing = new Set((existingProducts || []).map((p) => String(p.id).toUpperCase()));
  let num = 1001 + (existingProducts || []).length;
  while (true) {
    const candidate = `PRD-${num}`;
    if (!existing.has(candidate)) return candidate;
    num += 1;
  }
}

function generatePartnerId(existingPartners) {
  const existing = new Set((existingPartners || []).map((p) => String(p.id).toUpperCase()));
  let num = 101 + (existingPartners || []).length;
  while (true) {
    const candidate = `PRT-${num}`;
    if (!existing.has(candidate)) return candidate;
    num += 1;
  }
}

function generateUserId(existingUsers) {
  const existing = new Set((existingUsers || []).map((u) => String(u.id).toUpperCase()));
  let num = 1 + (existingUsers || []).length;
  while (true) {
    const candidate = `USR-${String(num).padStart(3, "0")}`;
    if (!existing.has(candidate)) return candidate;
    num += 1;
  }
}

function generateRoleId(name, existingRoles) {
  const base =
    String(name || "role")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "") || "role";
  const existing = new Set((existingRoles || []).map((r) => String(r.id).toLowerCase()));
  if (!existing.has(base)) return base;
  let i = 2;
  while (existing.has(`${base}_${i}`)) {
    i += 1;
  }
  return `${base}_${i}`;
}

function resolveUserAccess(db, email) {
  const cleanEmail = String(email || "").trim().toLowerCase();
  if (!cleanEmail || !db) return null;
  const users = Array.isArray(db.users) ? db.users : [];
  const roles = Array.isArray(db.roles) && db.roles.length ? db.roles : getDefaultRoles();
  const user = users.find((u) => String(u.email || "").toLowerCase() === cleanEmail);
  if (!user || user.active === false) return null;

  const isSuper = cleanEmail === SUPER_ADMIN_EMAIL || user.roleId === "super_admin";
  const role =
    roles.find((r) => r.id === user.roleId) ||
    (isSuper
      ? roles.find((r) => r.id === "super_admin") || {
          id: "super_admin",
          name: "Super Administrateur",
          permissions: ALL_PERMISSIONS.slice(),
          system: true
        }
      : { id: user.roleId || "custom", name: "Rôle personnalisé", permissions: ["overview"], system: false });

  const permissions = isSuper
    ? ALL_PERMISSIONS.slice()
    : Array.from(
        new Set(
          (Array.isArray(role.permissions) ? role.permissions : []).filter((p) =>
            ALL_PERMISSIONS.includes(p)
          )
        )
      );

  return { user, role, permissions };
}

function sanitizeUser(user, roles) {
  if (!user) return null;
  const roleList = Array.isArray(roles) && roles.length ? roles : getDefaultRoles();
  const isSuper =
    String(user.email || "").toLowerCase() === SUPER_ADMIN_EMAIL || user.roleId === "super_admin";
  const role = roleList.find((r) => r.id === user.roleId);
  const permissions = isSuper
    ? ALL_PERMISSIONS.slice()
    : role && Array.isArray(role.permissions)
    ? role.permissions.slice()
    : ["overview"];
  return {
    id: user.id,
    name: user.name || "",
    email: user.email,
    roleId: user.roleId || "super_admin",
    roleName: (role && role.name) || (isSuper ? "Super Administrateur" : "Utilisateur"),
    active: user.active !== false,
    isProtected: Boolean(user.isProtected) || String(user.email || "").toLowerCase() === SUPER_ADMIN_EMAIL,
    permissions,
    createdAt: user.createdAt || null,
    updatedAt: user.updatedAt || null
  };
}

module.exports = {
  SUPER_ADMIN_EMAIL,
  ALL_PERMISSIONS,
  getDefaultRoles,
  resolveUserAccess,
  sanitizeUser,
  generateUserId,
  generateRoleId,
  readDb,
  writeDb,
  hashPassword,
  verifyPassword,
  createToken,
  verifyToken,
  generateTrackingCode,
  generateProductId,
  generatePartnerId,
  buildDefaultSteps,
  getDefaultCms,
  getDbPath
};

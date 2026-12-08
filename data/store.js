/**
 * BARAKA TRANSIT — Persistance JSON atomique, authentification Admin & aides métier
 * Zéro dépendance externe (Node.js built-in uniquement).
 */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const DEFAULT_DB_PATH = path.join(__dirname, "db.json");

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

function getSeedData() {
  const initialPassword = process.env.ADMIN_PASSWORD || "Baraka2026!";
  const { salt, hash } = hashPassword(initialPassword);

  return {
    settings: {
      foundedYear: "2024",
      rmbRateFcfa: 90,
      rates: {
        express: 11500,
        aerien: 8500,
        aerienSpecialSurcharge: 1500,
        maritime: 240000
      }
    },
    admin: {
      email: "admin@barakatransit.com",
      passwordSalt: salt,
      passwordHash: hash
    },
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

module.exports = {
  readDb,
  writeDb,
  verifyPassword,
  createToken,
  verifyToken,
  generateTrackingCode,
  generateProductId,
  generatePartnerId,
  buildDefaultSteps,
  getDbPath
};

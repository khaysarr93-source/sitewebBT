/**
 * BARAKA TRANSIT — Intégration Firebase (Analytics, Cloud Firestore & Firebase Auth)
 * Projet Firebase : site-web-bt
 */
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";
import {
  getAnalytics,
  isSupported as isAnalyticsSupported,
  logEvent
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-analytics.js";
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  orderBy
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";
import {
  getAuth,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";

const SUPER_ADMIN_EMAIL = "ngouyefama17@gmail.com";

const firebaseConfig = {
  apiKey: "AIzaSyCD8j1smEnL2YZ4wcrhpuWqVCIjmq-stZY",
  authDomain: "site-web-bt.firebaseapp.com",
  projectId: "site-web-bt",
  storageBucket: "site-web-bt.firebasestorage.app",
  messagingSenderId: "1076868323357",
  appId: "1:1076868323357:web:6c0105016d1835c4d84ef4",
  measurementId: "G-CEX07JHQG2"
};

const isLocalNodeHost =
  window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
const isHttp = window.location.protocol === "http:" || window.location.protocol === "https:";
const isCloudHosted = isHttp && !isLocalNodeHost;

let app = null;
let db = null;
let auth = null;
let analytics = null;

function buildDefaultSteps(origin, mode) {
  const cleanOrigin = origin || "Guangzhou, Chine";
  const cleanMode = mode || "Fret Aérien Chine–Sénégal";
  return [
    {
      title: "Commande vérifiée & paiement fournisseur RMB",
      location: "Bureau Ouest Foire / " + cleanOrigin,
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
      location: "Départ " + cleanOrigin,
      date: "En attente",
      detail: "Prise en charge sur liaison " + cleanMode + "."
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

async function initFirebase() {
  if (!isHttp) return null;

  app = initializeApp(firebaseConfig);
  db = getFirestore(app);
  auth = getAuth(app);

  try {
    if (await isAnalyticsSupported()) {
      analytics = getAnalytics(app);
    }
  } catch {
    analytics = null;
  }

  return api;
}

const api = {
  projectId: firebaseConfig.projectId,
  superAdminEmail: SUPER_ADMIN_EMAIL,
  isCloudHosted,
  isHostedOnFirebase: isCloudHosted,
  buildDefaultSteps,

  trackEvent(eventName, params) {
    if (!analytics) return;
    try {
      logEvent(analytics, eventName, params || {});
    } catch {
      // Ignorer silencieusement si Analytics est bloqué
    }
  },

  async getSettings() {
    if (!db) return null;
    const snap = await getDoc(doc(db, "settings", "public"));
    return snap.exists() ? snap.data() : null;
  },

  async saveSettings(settings) {
    if (!db) throw new Error("Firestore non initialisé.");
    await setDoc(doc(db, "settings", "public"), settings, { merge: true });
    return settings;
  },

  async getShipment(code) {
    if (!db) return null;
    const cleanCode = String(code || "").trim().toUpperCase();
    if (!cleanCode) return null;
    const snap = await getDoc(doc(db, "shipments", cleanCode));
    return snap.exists() ? snap.data() : null;
  },

  async listShipments() {
    if (!db) return [];
    const q = query(collection(db, "shipments"), orderBy("updatedAt", "desc"));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data());
  },

  async saveShipment(shipment) {
    if (!db) throw new Error("Firestore non initialisé.");
    const cleanCode = String(shipment.code || "").trim().toUpperCase();
    const record = Object.assign({}, shipment, {
      code: cleanCode,
      updatedAt: new Date().toISOString()
    });
    await setDoc(doc(db, "shipments", cleanCode), record, { merge: true });
    return record;
  },

  async deleteShipment(code) {
    if (!db) throw new Error("Firestore non initialisé.");
    const cleanCode = String(code || "").trim().toUpperCase();
    await deleteDoc(doc(db, "shipments", cleanCode));
    return cleanCode;
  },

  async createInquiry(payload) {
    if (!db) throw new Error("Firestore non initialisé.");
    const id = "DEM-" + String(Date.now()).slice(-6);
    const record = {
      id,
      name: String(payload.name || "").trim(),
      phone: String(payload.phone || "").trim(),
      email: String(payload.email || "").trim(),
      service: String(payload.service || "Demande générale").trim(),
      message: String(payload.message || "").trim(),
      status: "Nouveau",
      createdAt: new Date().toISOString()
    };
    await setDoc(doc(db, "inquiries", id), record);
    return record;
  },

  async listInquiries() {
    if (!db) return [];
    const q = query(collection(db, "inquiries"), orderBy("createdAt", "desc"));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data());
  },

  async updateInquiryStatus(id, status) {
    if (!db) throw new Error("Firestore non initialisé.");
    await updateDoc(doc(db, "inquiries", String(id)), { status });
    return { id, status };
  },

  async listProducts(onlyPublished) {
    if (!db) return [];
    const q = query(collection(db, "products"), orderBy("updatedAt", "desc"));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => d.data());
    return onlyPublished ? items.filter((p) => p.published !== false) : items;
  },

  async saveProduct(product) {
    if (!db) throw new Error("Firestore non initialisé.");
    const cleanId = String(product.id || "PRD-" + String(Date.now()).slice(-6))
      .trim()
      .toUpperCase();
    const now = new Date().toISOString();
    const record = Object.assign({}, product, {
      id: cleanId,
      createdAt: product.createdAt || now,
      updatedAt: now
    });
    await setDoc(doc(db, "products", cleanId), record, { merge: true });
    return record;
  },

  async deleteProduct(id) {
    if (!db) throw new Error("Firestore non initialisé.");
    const cleanId = String(id || "").trim().toUpperCase();
    await deleteDoc(doc(db, "products", cleanId));
    return cleanId;
  },

  async listPartners() {
    if (!db) return [];
    const q = query(collection(db, "partners"), orderBy("createdAt", "desc"));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data());
  },

  async savePartner(partner) {
    if (!db) throw new Error("Firestore non initialisé.");
    const cleanId = String(partner.id || "PRT-" + String(Date.now()).slice(-4))
      .trim()
      .toUpperCase();
    const record = Object.assign({}, partner, {
      id: cleanId,
      createdAt: partner.createdAt || new Date().toISOString()
    });
    await setDoc(doc(db, "partners", cleanId), record, { merge: true });
    return record;
  },

  async deletePartner(id) {
    if (!db) throw new Error("Firestore non initialisé.");
    const cleanId = String(id || "").trim().toUpperCase();
    await deleteDoc(doc(db, "partners", cleanId));
    return cleanId;
  },

  async signInAdmin(email, password) {
    if (!auth) throw new Error("Firebase Auth non initialisé.");
    const cred = await signInWithEmailAndPassword(auth, email, password);
    if (String(cred.user.email || "").toLowerCase() !== SUPER_ADMIN_EMAIL) {
      await signOut(auth);
      throw new Error("Accès réservé au compte Super Admin (" + SUPER_ADMIN_EMAIL + ").");
    }
    return cred.user;
  },

  async changeAdminPassword(currentPassword, newPassword) {
    if (!auth || !auth.currentUser) {
      throw new Error("Session administrateur non active.");
    }
    if (!newPassword || String(newPassword).length < 6) {
      throw new Error("Le nouveau mot de passe doit contenir au moins 6 caractères.");
    }
    const user = auth.currentUser;
    const credential = EmailAuthProvider.credential(user.email, currentPassword);
    await reauthenticateWithCredential(user, credential);
    await updatePassword(user, newPassword);
    return { ok: true, email: user.email };
  },

  async signOutAdmin() {
    if (!auth) return;
    await signOut(auth);
  },

  getCurrentAdmin() {
    if (!auth) return Promise.resolve(null);
    if (auth.currentUser) {
      return Promise.resolve(
        String(auth.currentUser.email || "").toLowerCase() === SUPER_ADMIN_EMAIL
          ? auth.currentUser
          : null
      );
    }
    return new Promise((resolve) => {
      const unsub = onAuthStateChanged(auth, (user) => {
        unsub();
        if (user && String(user.email || "").toLowerCase() === SUPER_ADMIN_EMAIL) {
          resolve(user);
        } else {
          resolve(null);
        }
      });
    });
  },

  async seedInitialDataIfEmpty() {
    if (!db || !window.BARAKA_CONFIG) return false;
    const cfg = window.BARAKA_CONFIG;
    const existingSettings = await api.getSettings();
    if (!existingSettings) {
      await api.saveSettings({
        foundedYear: (cfg.company && cfg.company.foundedYear) || "2024",
        rmbRateFcfa: cfg.rmbRateFcfa || 90,
        rates: {
          express: (cfg.rates && cfg.rates.express && cfg.rates.express.basePrice) || 11500,
          aerien: (cfg.rates && cfg.rates.aerien && cfg.rates.aerien.basePrice) || 8500,
          aerienSpecialSurcharge: 1500,
          maritime: (cfg.rates && cfg.rates.maritime && cfg.rates.maritime.basePrice) || 240000
        },
        cms: cfg.defaultCms || {}
      });
    }

    const existingShipments = await api.listShipments();
    if (existingShipments.length === 0 && cfg.demoTracking) {
      const demos = Object.values(cfg.demoTracking);
      for (const item of demos) {
        await api.saveShipment(Object.assign({ clientPhone: "221789235126" }, item));
      }
    }

    const existingProducts = await api.listProducts(false);
    if (existingProducts.length === 0 && Array.isArray(cfg.demoProducts)) {
      for (const prod of cfg.demoProducts) {
        await api.saveProduct(prod);
      }
    }

    const existingPartners = await api.listPartners();
    if (existingPartners.length === 0 && Array.isArray(cfg.demoPartners)) {
      for (const partner of cfg.demoPartners) {
        await api.savePartner(partner);
      }
      return true;
    }
    return false;
  }
};

window.BARAKA_FIREBASE = api;
window.BARAKA_FIREBASE_READY = initFirebase().catch(() => null);

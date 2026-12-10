/**
 * BARAKA TRANSIT — Intégration Firebase (Analytics, Cloud Firestore & Firebase Auth)
 * Projet Firebase : site-web-bt
 */
import { initializeApp, deleteApp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";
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
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";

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

function formatFirebaseAuthError(err) {
  const code = (err && err.code) || "";
  switch (code) {
    case "auth/network-request-failed":
      return "Connexion bloquée vers Firebase Auth. Vérifiez que la date/heure Windows est réglée en automatique et qu'aucun bloqueur/VPN ne coupe Google Firebase.";
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "E-mail ou mot de passe incorrect.";
    case "auth/email-already-in-use":
      return "Cette adresse e-mail possède déjà un compte Firebase Auth.";
    case "auth/weak-password":
      return "Le mot de passe doit contenir au moins 6 caractères.";
    case "auth/too-many-requests":
      return "Trop de tentatives. Patientez quelques instants avant de réessayer.";
    case "auth/operation-not-allowed":
      return "La méthode de connexion E-mail/Mot de passe n'est pas activée dans Firebase Console.";
    case "auth/unauthorized-domain":
      return "Ce domaine n'est pas encore autorisé dans Firebase Console → Authentication → Authorized domains.";
    default:
      return (err && err.message) || "Erreur Firebase.";
  }
}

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

  async listRoles() {
    if (!db) return [];
    const snap = await getDocs(collection(db, "roles"));
    const items = snap.docs.map((d) => d.data());
    if (items.length === 0 && window.BARAKA_CONFIG && Array.isArray(window.BARAKA_CONFIG.defaultRoles)) {
      return window.BARAKA_CONFIG.defaultRoles.slice();
    }
    return items;
  },

  async getRoleById(roleId) {
    if (!db || !roleId) return null;
    const snap = await getDoc(doc(db, "roles", String(roleId)));
    if (snap.exists()) return snap.data();
    const defRoles = (window.BARAKA_CONFIG && window.BARAKA_CONFIG.defaultRoles) || [];
    return defRoles.find((r) => r.id === roleId) || null;
  },

  async saveRole(role) {
    if (!db) throw new Error("Firestore non initialisé.");
    const cleanId = String(role.id || "")
      .trim()
      .toLowerCase();
    const record = {
      id: cleanId,
      name: String(role.name || "Rôle").trim(),
      description: String(role.description || "").trim(),
      permissions:
        cleanId === "super_admin"
          ? ALL_PERMISSIONS.slice()
          : Array.from(new Set((role.permissions || []).filter((p) => ALL_PERMISSIONS.includes(p)))),
      system: Boolean(role.system) || cleanId === "super_admin"
    };
    await setDoc(doc(db, "roles", cleanId), record, { merge: true });
    return record;
  },

  async deleteRole(roleId) {
    if (!db) throw new Error("Firestore non initialisé.");
    const cleanId = String(roleId || "").trim();
    if (cleanId === "super_admin") {
      throw new Error("Ce rôle système ne peut pas être supprimé.");
    }
    await deleteDoc(doc(db, "roles", cleanId));
    return cleanId;
  },

  async listUsers() {
    if (!db) return [];
    const snap = await getDocs(collection(db, "users"));
    return snap.docs.map((d) => d.data());
  },

  async getUserProfile(email) {
    if (!db || !email) return null;
    const lowerEmail = String(email).trim().toLowerCase();
    const snap = await getDoc(doc(db, "users", lowerEmail));
    return snap.exists() ? snap.data() : null;
  },

  async resolveAuthUserProfile(firebaseUser) {
    if (!firebaseUser || !firebaseUser.email) return null;
    const lowerEmail = String(firebaseUser.email).trim().toLowerCase();
    const roles = await api.listRoles();
    if (lowerEmail === SUPER_ADMIN_EMAIL) {
      let profile = await api.getUserProfile(lowerEmail);
      if (!profile) {
        profile = {
          id: "USR-001",
          name: "Super Admin BARAKA TRANSIT",
          email: lowerEmail,
          roleId: "super_admin",
          active: true,
          isProtected: true,
          createdAt: new Date().toISOString()
        };
        if (db) {
          await setDoc(doc(db, "users", lowerEmail), profile, { merge: true });
        }
      }
      return Object.assign({}, profile, {
        roleId: "super_admin",
        roleName: "Super Administrateur",
        permissions: ALL_PERMISSIONS.slice(),
        isProtected: true
      });
    }

    const profile = await api.getUserProfile(lowerEmail);
    if (!profile || profile.active === false) {
      return null;
    }
    const role = roles.find((r) => r.id === profile.roleId) || (await api.getRoleById(profile.roleId));
    const permissions =
      profile.roleId === "super_admin"
        ? ALL_PERMISSIONS.slice()
        : (role && Array.isArray(role.permissions) ? role.permissions : ["overview"]);
    return Object.assign({}, profile, {
      roleName: (role && role.name) || profile.roleId || "Utilisateur",
      permissions
    });
  },

  async createUser(payload) {
    if (!db || !auth) throw new Error("Firebase non initialisé.");
    const email = String(payload.email || "").trim().toLowerCase();
    const name = String(payload.name || "").trim();
    const password = String(payload.password || "");
    const roleId = String(payload.roleId || "gestionnaire_colis").trim();
    const active = payload.active !== false;

    if (!name || !email) throw new Error("Nom et e-mail requis.");
    if (password.length < 6) throw new Error("Le mot de passe doit contenir au moins 6 caractères.");

    const existing = await api.getUserProfile(email);
    if (existing) throw new Error("Un utilisateur avec cette adresse e-mail existe déjà.");

    let tempApp = null;
    try {
      tempApp = initializeApp(firebaseConfig, "baraka-user-creator-" + Date.now());
      const tempAuth = getAuth(tempApp);
      await createUserWithEmailAndPassword(tempAuth, email, password);
      await signOut(tempAuth);
    } catch (err) {
      if (!err || err.code !== "auth/email-already-in-use") {
        throw new Error(formatFirebaseAuthError(err));
      }
    } finally {
      if (tempApp) {
        await deleteApp(tempApp).catch(() => {});
      }
    }

    const nowIso = new Date().toISOString();
    const record = {
      id: "USR-" + String(Date.now()).slice(-4),
      name,
      email,
      roleId,
      active,
      isProtected: email === SUPER_ADMIN_EMAIL,
      createdAt: nowIso,
      updatedAt: nowIso
    };
    await setDoc(doc(db, "users", email), record, { merge: true });
    return record;
  },

  async updateUser(email, updates) {
    if (!db) throw new Error("Firestore non initialisé.");
    const lowerEmail = String(email || "").trim().toLowerCase();
    if (lowerEmail === SUPER_ADMIN_EMAIL) {
      if (updates.active === false) {
        throw new Error("Impossible de désactiver le Super Admin principal.");
      }
      if (updates.roleId && updates.roleId !== "super_admin") {
        throw new Error("Impossible de modifier le rôle du Super Admin principal.");
      }
    }
    const patch = Object.assign({}, updates, { updatedAt: new Date().toISOString() });
    await setDoc(doc(db, "users", lowerEmail), patch, { merge: true });
    return Object.assign({ email: lowerEmail }, patch);
  },

  async deleteUser(email) {
    if (!db) throw new Error("Firestore non initialisé.");
    const lowerEmail = String(email || "").trim().toLowerCase();
    if (lowerEmail === SUPER_ADMIN_EMAIL) {
      throw new Error("Le Super Admin principal ne peut pas être supprimé.");
    }
    await deleteDoc(doc(db, "users", lowerEmail));
    return lowerEmail;
  },

  async signInAdmin(email, password) {
    if (!auth) throw new Error("Firebase Auth non initialisé.");
    let cred;
    try {
      cred = await signInWithEmailAndPassword(auth, email, password);
    } catch (err) {
      throw new Error(formatFirebaseAuthError(err));
    }
    const profile = await api.resolveAuthUserProfile(cred.user);
    if (!profile) {
      await signOut(auth);
      throw new Error("Compte non autorisé ou désactivé par l'administrateur.");
    }
    return profile;
  },

  async changeAdminPassword(currentPassword, newPassword) {
    if (!auth || !auth.currentUser) {
      throw new Error("Session administrateur non active.");
    }
    if (!newPassword || String(newPassword).length < 6) {
      throw new Error("Le nouveau mot de passe doit contenir au moins 6 caractères.");
    }
    const user = auth.currentUser;
    try {
      const credential = EmailAuthProvider.credential(user.email, currentPassword);
      await reauthenticateWithCredential(user, credential);
      await updatePassword(user, newPassword);
    } catch (err) {
      throw new Error(formatFirebaseAuthError(err));
    }
    return { ok: true, email: user.email };
  },

  async signOutAdmin() {
    if (!auth) return;
    await signOut(auth);
  },

  getCurrentAdmin() {
    if (!auth) return Promise.resolve(null);
    if (auth.currentUser) {
      return api.resolveAuthUserProfile(auth.currentUser).catch(() => null);
    }
    return new Promise((resolve) => {
      const unsub = onAuthStateChanged(auth, async (user) => {
        unsub();
        if (!user) {
          resolve(null);
          return;
        }
        try {
          const profile = await api.resolveAuthUserProfile(user);
          resolve(profile);
        } catch {
          resolve(null);
        }
      });
    });
  },

  async seedInitialDataIfEmpty() {
    if (!db || !window.BARAKA_CONFIG) return false;
    const cfg = window.BARAKA_CONFIG;
    if (Array.isArray(cfg.defaultRoles)) {
      const roleSnap = await getDocs(collection(db, "roles"));
      if (roleSnap.empty) {
        for (const r of cfg.defaultRoles) {
          await api.saveRole(r);
        }
      }
    }
    const superSnap = await getDoc(doc(db, "users", SUPER_ADMIN_EMAIL));
    if (!superSnap.exists()) {
      await setDoc(
        doc(db, "users", SUPER_ADMIN_EMAIL),
        {
          id: "USR-001",
          name: "Super Admin BARAKA TRANSIT",
          email: SUPER_ADMIN_EMAIL,
          roleId: "super_admin",
          active: true,
          isProtected: true,
          createdAt: new Date().toISOString()
        },
        { merge: true }
      );
    }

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

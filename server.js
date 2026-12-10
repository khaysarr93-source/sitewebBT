/**
 * BARAKA TRANSIT — Serveur HTTP statique + API REST & Back-Office
 * Exécution : node server.js (port 3000 par défaut ou PORT=xxxx)
 */
const http = require("http");
const fs = require("fs");
const path = require("path");
const store = require("./data/store");

const ROOT = __dirname;
const PORT = parseInt(process.env.PORT || "3000", 10);
const MAX_BODY_BYTES = 3 * 1024 * 1024;

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".ico": "image/x-icon"
};

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  res.end(JSON.stringify(payload));
}

function parseJsonBody(req) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(new Error("BODY_TOO_LARGE"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        reject(new Error("INVALID_JSON"));
      }
    });
    req.on("error", reject);
  });
}

function requireAdmin(req, res) {
  const authHeader = req.headers.authorization || "";
  const match = /^Bearer\s+(.+)$/i.exec(authHeader);
  if (!match) {
    sendJson(res, 401, { error: "Authentification requise." });
    return null;
  }
  const payload = store.verifyToken(match[1].trim());
  if (!payload) {
    sendJson(res, 401, { error: "Session expirée ou invalide." });
    return null;
  }
  const db = store.readDb();
  const access = store.resolveUserAccess(db, payload.email);
  if (!access) {
    sendJson(res, 401, { error: "Compte désactivé ou session invalide." });
    return null;
  }
  return access;
}

function requirePerm(access, perm, res) {
  if (!access || !Array.isArray(access.permissions) || !access.permissions.includes(perm)) {
    sendJson(res, 403, { error: "Accès refusé : permission insuffisante (" + perm + ")." });
    return false;
  }
  return true;
}

function formatShortFrenchDate() {
  return new Date().toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  });
}

async function handleApi(req, res, urlPath) {
  const method = req.method || "GET";

  // 1. Santé & Configuration publique
  if (method === "GET" && urlPath === "/api/health") {
    return sendJson(res, 200, { ok: true, service: "BARAKA TRANSIT" });
  }

  if (method === "GET" && urlPath === "/api/settings") {
    const db = store.readDb();
    return sendJson(res, 200, { settings: db.settings });
  }

  // Catalogue public des produits publiés
  if (method === "GET" && urlPath === "/api/products") {
    const db = store.readDb();
    const products = (db.products || []).filter((p) => p.published !== false);
    return sendJson(res, 200, { products });
  }

  // Liste publique « Ils nous ont fait confiance »
  if (method === "GET" && urlPath === "/api/partners") {
    const db = store.readDb();
    return sendJson(res, 200, { partners: db.partners || [] });
  }

  // 2. Suivi public de colis
  if (method === "GET" && urlPath.startsWith("/api/tracking/")) {
    const code = decodeURIComponent(urlPath.slice("/api/tracking/".length)).trim().toUpperCase();
    if (!code) {
      return sendJson(res, 400, { error: "Code de suivi requis." });
    }
    const db = store.readDb();
    const shipment = (db.shipments || []).find((s) => String(s.code).toUpperCase() === code);
    if (!shipment) {
      return sendJson(res, 404, { error: "Colis introuvable", code });
    }
    return sendJson(res, 200, { shipment });
  }

  // 3. Soumission d'une demande de devis / contact
  if (method === "POST" && urlPath === "/api/inquiries") {
    let body;
    try {
      body = await parseJsonBody(req);
    } catch (err) {
      return sendJson(res, err.message === "BODY_TOO_LARGE" ? 413 : 400, {
        error: "Corps de requête JSON invalide."
      });
    }

    const name = String(body.name || "").trim();
    const phone = String(body.phone || "").trim();
    const email = String(body.email || "").trim();
    const service = String(body.service || "Demande générale").trim();
    const message = String(body.message || "").trim();

    if (!name || !phone || !message) {
      return sendJson(res, 400, {
        error: "Les champs nom, téléphone et message sont obligatoires."
      });
    }

    const db = store.readDb();
    db.inquiries = db.inquiries || [];
    const nextNum = 1001 + db.inquiries.length;
    const inquiry = {
      id: `DEM-${nextNum}`,
      name,
      phone,
      email,
      service,
      message,
      status: "Nouveau",
      createdAt: new Date().toISOString()
    };
    db.inquiries.unshift(inquiry);
    store.writeDb(db);
    return sendJson(res, 201, { inquiry });
  }

  // 4. Authentification Admin
  if (method === "POST" && urlPath === "/api/auth/login") {
    let body;
    try {
      body = await parseJsonBody(req);
    } catch {
      return sendJson(res, 400, { error: "Corps JSON invalide." });
    }

    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const db = store.readDb();
    const users = Array.isArray(db.users) ? db.users : [];
    const targetUser = users.find((u) => String(u.email || "").toLowerCase() === email);

    if (!targetUser) {
      return sendJson(res, 401, { error: "Identifiants incorrects." });
    }
    if (targetUser.active === false) {
      return sendJson(res, 403, {
        error: "Ce compte utilisateur est désactivé. Contactez l'administrateur."
      });
    }
    if (!store.verifyPassword(password, targetUser.passwordSalt, targetUser.passwordHash)) {
      return sendJson(res, 401, { error: "Identifiants incorrects." });
    }

    const access = store.resolveUserAccess(db, targetUser.email);
    if (!access) {
      return sendJson(res, 403, { error: "Accès refusé." });
    }

    const token = store.createToken(targetUser.email);
    return sendJson(res, 200, {
      token,
      email: targetUser.email,
      name: targetUser.name || "",
      role: access.role.id,
      roleName: access.role.name,
      permissions: access.permissions,
      user: store.sanitizeUser(targetUser, db.roles)
    });
  }

  // 5. Routes Admin protégées
  if (urlPath.startsWith("/api/admin/")) {
    const adminAccess = requireAdmin(req, res);
    if (!adminAccess) return;

    const db = store.readDb();

    if (method === "POST" && urlPath === "/api/admin/change-password") {
      let body;
      try {
        body = await parseJsonBody(req);
      } catch {
        return sendJson(res, 400, { error: "Corps JSON invalide." });
      }

      const currentPassword = String(body.currentPassword || "");
      const newPassword = String(body.newPassword || "");
      const targetUser = (db.users || []).find((u) => u.id === adminAccess.user.id);
      if (!targetUser) {
        return sendJson(res, 404, { error: "Utilisateur introuvable." });
      }

      if (!store.verifyPassword(currentPassword, targetUser.passwordSalt, targetUser.passwordHash)) {
        return sendJson(res, 401, { error: "Mot de passe actuel incorrect." });
      }
      if (newPassword.length < 6) {
        return sendJson(res, 400, { error: "Le nouveau mot de passe doit contenir au moins 6 caractères." });
      }

      const nextCreds = store.hashPassword(newPassword);
      targetUser.passwordSalt = nextCreds.salt;
      targetUser.passwordHash = nextCreds.hash;
      targetUser.updatedAt = new Date().toISOString();
      if (
        db.admin &&
        String(targetUser.email || "").toLowerCase() === String(db.admin.email || "").toLowerCase()
      ) {
        db.admin.passwordSalt = nextCreds.salt;
        db.admin.passwordHash = nextCreds.hash;
        db.admin.updatedAt = targetUser.updatedAt;
      }
      store.writeDb(db);
      return sendJson(res, 200, { ok: true, email: targetUser.email });
    }

    if (method === "GET" && urlPath === "/api/admin/overview") {
      const perms = adminAccess.permissions || [];
      const canOverview = perms.includes("overview");
      const shipments = db.shipments || [];
      const inquiries = db.inquiries || [];
      const products = db.products || [];
      const partners = db.partners || [];
      const stats = {
        totalShipments: shipments.length,
        inTransitShipments: shipments.filter((s) => s.statusTone !== "done").length,
        readyShipments: shipments.filter((s) => s.statusTone === "done").length,
        pendingInquiries: inquiries.filter((i) => i.status !== "Traité").length,
        totalProducts: products.length,
        publishedProducts: products.filter((p) => p.published !== false).length,
        totalPartners: partners.length,
        totalUsers: (db.users || []).length
      };
      return sendJson(res, 200, {
        stats,
        currentUser: store.sanitizeUser(adminAccess.user, db.roles),
        admin: { email: adminAccess.user.email, role: adminAccess.role.id },
        settings: db.settings,
        shipments: canOverview || perms.includes("shipments") ? shipments : [],
        inquiries: canOverview || perms.includes("inquiries") ? inquiries : [],
        products: canOverview || perms.includes("products") ? products : [],
        partners: canOverview || perms.includes("partners") ? partners : [],
        roles: db.roles || [],
        users: perms.includes("users")
          ? (db.users || []).map((u) => store.sanitizeUser(u, db.roles))
          : []
      });
    }

    if (method === "GET" && urlPath === "/api/admin/shipments") {
      if (!requirePerm(adminAccess, "shipments", res)) return;
      return sendJson(res, 200, { shipments: db.shipments || [] });
    }

    if (method === "POST" && urlPath === "/api/admin/shipments") {
      if (!requirePerm(adminAccess, "shipments", res)) return;
      let body;
      try {
        body = await parseJsonBody(req);
      } catch {
        return sendJson(res, 400, { error: "Corps JSON invalide." });
      }

      const client = String(body.client || "").trim();
      if (!client) {
        return sendJson(res, 400, { error: "Le nom du client est requis." });
      }

      db.shipments = db.shipments || [];
      const code = body.code
        ? String(body.code).trim().toUpperCase()
        : store.generateTrackingCode(db.shipments);

      if (db.shipments.some((s) => String(s.code).toUpperCase() === code)) {
        return sendJson(res, 409, { error: `Le code ${code} existe déjà.` });
      }

      const origin = String(body.origin || "Guangzhou, Chine").trim();
      const mode = String(body.mode || "Fret Aérien Chine–Sénégal").trim();
      const stepIndex = Math.min(5, Math.max(0, parseInt(body.currentStepIndex ?? 0, 10) || 0));
      const steps = store.buildDefaultSteps(origin, mode);
      steps[0].date = formatShortFrenchDate();

      const shipment = {
        code,
        client,
        clientPhone: String(body.clientPhone || "221789235126").replace(/\s+/g, ""),
        origin,
        destination: String(body.destination || "Dépôt Parcelles Assainies Unité 17, Dakar").trim(),
        mode,
        weightOrVolume: String(body.weightOrVolume || "À peser").trim(),
        eta: String(body.eta || "En cours de planification").trim(),
        proofPhotoUrl: String(body.proofPhotoUrl || "").trim(),
        amountFcfa: Math.max(0, Number(body.amountFcfa) || 0),
        paymentStatus: String(body.paymentStatus || "À régler au retrait").trim(),
        status: String(body.status || steps[stepIndex].title).trim(),
        statusTone: stepIndex >= 5 ? "done" : "active",
        currentStepIndex: stepIndex,
        updatedAt: new Date().toISOString(),
        steps
      };

      db.shipments.unshift(shipment);
      store.writeDb(db);
      return sendJson(res, 201, { shipment });
    }

    if (urlPath.startsWith("/api/admin/shipments/")) {
      if (!requirePerm(adminAccess, "shipments", res)) return;
      const code = decodeURIComponent(urlPath.slice("/api/admin/shipments/".length))
        .trim()
        .toUpperCase();
      db.shipments = db.shipments || [];
      const idx = db.shipments.findIndex((s) => String(s.code).toUpperCase() === code);
      if (idx === -1) {
        return sendJson(res, 404, { error: "Colis introuvable." });
      }

      if (method === "PUT") {
        let body;
        try {
          body = await parseJsonBody(req);
        } catch {
          return sendJson(res, 400, { error: "Corps JSON invalide." });
        }

        const target = db.shipments[idx];
        if (body.client !== undefined) target.client = String(body.client).trim() || target.client;
        if (body.clientPhone !== undefined) target.clientPhone = String(body.clientPhone).replace(/\s+/g, "");
        if (body.origin !== undefined) target.origin = String(body.origin).trim();
        if (body.destination !== undefined) target.destination = String(body.destination).trim();
        if (body.mode !== undefined) target.mode = String(body.mode).trim();
        if (body.weightOrVolume !== undefined) target.weightOrVolume = String(body.weightOrVolume).trim();
        if (body.eta !== undefined) target.eta = String(body.eta).trim();
        if (body.proofPhotoUrl !== undefined) target.proofPhotoUrl = String(body.proofPhotoUrl).trim();
        if (body.amountFcfa !== undefined) target.amountFcfa = Math.max(0, Number(body.amountFcfa) || 0);
        if (body.paymentStatus !== undefined) {
          target.paymentStatus = String(body.paymentStatus).trim() || "À régler au retrait";
        }

        if (body.currentStepIndex !== undefined) {
          const nextIndex = Math.min(5, Math.max(0, parseInt(body.currentStepIndex, 10) || 0));
          target.currentStepIndex = nextIndex;
          target.statusTone = nextIndex >= 5 ? "done" : "active";
          if (target.steps && target.steps[nextIndex]) {
            target.steps[nextIndex].date = String(body.stepDate || formatShortFrenchDate());
            if (body.stepDetail) {
              target.steps[nextIndex].detail = String(body.stepDetail).trim();
            }
            if (!body.status) {
              target.status = nextIndex >= 5 ? "Disponible au dépôt" : target.steps[nextIndex].title;
            }
          }
          if (nextIndex >= 5 && !body.eta) {
            target.eta = "Disponible dès maintenant";
          }
        }

        if (body.status !== undefined) target.status = String(body.status).trim();
        if (body.statusTone === "done" || body.statusTone === "active") {
          target.statusTone = body.statusTone;
        }

        target.updatedAt = new Date().toISOString();
        store.writeDb(db);
        return sendJson(res, 200, { shipment: target });
      }

      if (method === "DELETE") {
        const removed = db.shipments.splice(idx, 1)[0];
        store.writeDb(db);
        return sendJson(res, 200, { deleted: removed.code });
      }
    }

    if (method === "GET" && urlPath === "/api/admin/inquiries") {
      if (!requirePerm(adminAccess, "inquiries", res)) return;
      return sendJson(res, 200, { inquiries: db.inquiries || [] });
    }

    if (method === "PATCH" && urlPath.startsWith("/api/admin/inquiries/")) {
      if (!requirePerm(adminAccess, "inquiries", res)) return;
      const id = decodeURIComponent(urlPath.slice("/api/admin/inquiries/".length)).trim();
      let body;
      try {
        body = await parseJsonBody(req);
      } catch {
        return sendJson(res, 400, { error: "Corps JSON invalide." });
      }
      const allowedStatuses = ["Nouveau", "En cours", "Traité"];
      if (!allowedStatuses.includes(body.status)) {
        return sendJson(res, 400, { error: "Statut invalide." });
      }
      db.inquiries = db.inquiries || [];
      const inquiry = db.inquiries.find((i) => i.id === id);
      if (!inquiry) {
        return sendJson(res, 404, { error: "Demande introuvable." });
      }
      inquiry.status = body.status;
      store.writeDb(db);
      return sendJson(res, 200, { inquiry });
    }

    if (method === "PUT" && urlPath === "/api/admin/settings") {
      let body;
      try {
        body = await parseJsonBody(req);
      } catch {
        return sendJson(res, 400, { error: "Corps JSON invalide." });
      }

      const foundedYear = String(body.foundedYear || db.settings.foundedYear).trim();
      const rmbRateFcfa = Number(body.rmbRateFcfa ?? db.settings.rmbRateFcfa);
      const express = Number(body.rates?.express ?? db.settings.rates.express);
      const aerien = Number(body.rates?.aerien ?? db.settings.rates.aerien);
      const aerienSpecialSurcharge = Number(
        body.rates?.aerienSpecialSurcharge ?? db.settings.rates.aerienSpecialSurcharge
      );
      const maritime = Number(body.rates?.maritime ?? db.settings.rates.maritime);

      const ratesModified =
        foundedYear !== String(db.settings.foundedYear).trim() ||
        rmbRateFcfa !== Number(db.settings.rmbRateFcfa) ||
        express !== Number(db.settings.rates.express) ||
        aerien !== Number(db.settings.rates.aerien) ||
        aerienSpecialSurcharge !== Number(db.settings.rates.aerienSpecialSurcharge) ||
        maritime !== Number(db.settings.rates.maritime);

      if (ratesModified) {
        if (!requirePerm(adminAccess, "settings", res)) return;
      } else if (
        !adminAccess.permissions.includes("settings") &&
        !adminAccess.permissions.includes("cms")
      ) {
        return sendJson(res, 403, { error: "Accès refusé : permission insuffisante (cms ou settings)." });
      }

      if (
        !foundedYear ||
        ![rmbRateFcfa, express, aerien, maritime].every((n) => Number.isFinite(n) && n > 0) ||
        !Number.isFinite(aerienSpecialSurcharge) ||
        aerienSpecialSurcharge < 0
      ) {
        return sendJson(res, 400, { error: "Valeurs tarifaires invalides." });
      }

      const existingCms = db.settings.cms || store.getDefaultCms();
      let nextCms = existingCms;
      if (body.cms && typeof body.cms === "object") {
        nextCms = {
          identity: Object.assign({}, existingCms.identity, body.cms.identity || {}),
          socials: Array.isArray(body.cms.socials) ? body.cms.socials : existingCms.socials,
          delays: Object.assign({}, existingCms.delays, body.cms.delays || {}),
          home: Object.assign({}, existingCms.home, body.cms.home || {}),
          about: Object.assign({}, existingCms.about, body.cms.about || {}),
          services: Array.isArray(body.cms.services) ? body.cms.services : existingCms.services,
          testimonials: Array.isArray(body.cms.testimonials)
            ? body.cms.testimonials
            : existingCms.testimonials
        };
      }

      db.settings = {
        foundedYear,
        rmbRateFcfa,
        rates: {
          express,
          aerien,
          aerienSpecialSurcharge,
          maritime
        },
        cms: nextCms
      };
      store.writeDb(db);
      return sendJson(res, 200, { settings: db.settings });
    }

    // Gestion Admin des produits (CRUD)
    if (method === "GET" && urlPath === "/api/admin/products") {
      if (!requirePerm(adminAccess, "products", res)) return;
      return sendJson(res, 200, { products: db.products || [] });
    }

    if (method === "POST" && urlPath === "/api/admin/products") {
      if (!requirePerm(adminAccess, "products", res)) return;
      let body;
      try {
        body = await parseJsonBody(req);
      } catch (err) {
        return sendJson(res, err.message === "BODY_TOO_LARGE" ? 413 : 400, {
          error: "Corps JSON invalide ou image trop volumineuse."
        });
      }

      const name = String(body.name || "").trim();
      if (!name) {
        return sendJson(res, 400, { error: "Le nom du produit est obligatoire." });
      }

      db.products = db.products || [];
      const now = new Date().toISOString();
      const product = {
        id: store.generateProductId(db.products),
        name,
        category: String(body.category || "Autres").trim(),
        priceFcfa: Math.max(0, Number(body.priceFcfa) || 0),
        priceRmb: Math.max(0, Number(body.priceRmb) || 0),
        moq: String(body.moq || "1 unité").trim(),
        shippingMode: String(body.shippingMode || "Fret Aérien").trim(),
        imageUrl: String(body.imageUrl || "").trim(),
        description: String(body.description || "").trim(),
        published: body.published !== false,
        featured: Boolean(body.featured),
        createdAt: now,
        updatedAt: now
      };

      db.products.unshift(product);
      store.writeDb(db);
      return sendJson(res, 201, { product });
    }

    if (urlPath.startsWith("/api/admin/products/")) {
      if (!requirePerm(adminAccess, "products", res)) return;
      const id = decodeURIComponent(urlPath.slice("/api/admin/products/".length)).trim().toUpperCase();
      db.products = db.products || [];
      const idx = db.products.findIndex((p) => String(p.id).toUpperCase() === id);
      if (idx === -1) {
        return sendJson(res, 404, { error: "Produit introuvable." });
      }

      if (method === "PUT") {
        let body;
        try {
          body = await parseJsonBody(req);
        } catch (err) {
          return sendJson(res, err.message === "BODY_TOO_LARGE" ? 413 : 400, {
            error: "Corps JSON invalide ou image trop volumineuse."
          });
        }

        const target = db.products[idx];
        if (body.name !== undefined) target.name = String(body.name).trim() || target.name;
        if (body.category !== undefined) target.category = String(body.category).trim();
        if (body.priceFcfa !== undefined) target.priceFcfa = Math.max(0, Number(body.priceFcfa) || 0);
        if (body.priceRmb !== undefined) target.priceRmb = Math.max(0, Number(body.priceRmb) || 0);
        if (body.moq !== undefined) target.moq = String(body.moq).trim();
        if (body.shippingMode !== undefined) target.shippingMode = String(body.shippingMode).trim();
        if (body.imageUrl !== undefined) target.imageUrl = String(body.imageUrl).trim();
        if (body.description !== undefined) target.description = String(body.description).trim();
        if (body.published !== undefined) target.published = Boolean(body.published);
        if (body.featured !== undefined) target.featured = Boolean(body.featured);
        target.updatedAt = new Date().toISOString();

        store.writeDb(db);
        return sendJson(res, 200, { product: target });
      }

      if (method === "DELETE") {
        const removed = db.products.splice(idx, 1)[0];
        store.writeDb(db);
        return sendJson(res, 200, { deleted: removed.id });
      }
    }

    // Gestion Admin « Ils nous ont fait confiance » (partenaires / clients)
    if (method === "GET" && urlPath === "/api/admin/partners") {
      if (!requirePerm(adminAccess, "partners", res)) return;
      return sendJson(res, 200, { partners: db.partners || [] });
    }

    if (method === "POST" && urlPath === "/api/admin/partners") {
      if (!requirePerm(adminAccess, "partners", res)) return;
      let body;
      try {
        body = await parseJsonBody(req);
      } catch (err) {
        return sendJson(res, err.message === "BODY_TOO_LARGE" ? 413 : 400, {
          error: "Corps JSON invalide ou logo trop volumineux."
        });
      }

      const name = String(body.name || "").trim();
      if (!name) {
        return sendJson(res, 400, { error: "Le nom de l'entreprise ou du client est requis." });
      }

      const words = name.split(/\s+/).filter(Boolean);
      const initials =
        words.length >= 2
          ? (words[0][0] + words[1][0]).toUpperCase()
          : name.slice(0, 2).toUpperCase();

      db.partners = db.partners || [];
      const partner = {
        id: store.generatePartnerId(db.partners),
        name,
        sector: String(body.sector || "Importateur Chine–Sénégal").trim(),
        logoUrl: String(body.logoUrl || "").trim(),
        initials,
        createdAt: new Date().toISOString()
      };

      db.partners.unshift(partner);
      store.writeDb(db);
      return sendJson(res, 201, { partner });
    }

    if (method === "DELETE" && urlPath.startsWith("/api/admin/partners/")) {
      if (!requirePerm(adminAccess, "partners", res)) return;
      const id = decodeURIComponent(urlPath.slice("/api/admin/partners/".length)).trim().toUpperCase();
      db.partners = db.partners || [];
      const idx = db.partners.findIndex((p) => String(p.id).toUpperCase() === id);
      if (idx === -1) {
        return sendJson(res, 404, { error: "Partenaire introuvable." });
      }
      const removed = db.partners.splice(idx, 1)[0];
      store.writeDb(db);
      return sendJson(res, 200, { deleted: removed.id });
    }

    // Gestion des Utilisateurs & Rôles (RBAC)
    if (method === "GET" && urlPath === "/api/admin/users") {
      if (!requirePerm(adminAccess, "users", res)) return;
      return sendJson(res, 200, {
        users: (db.users || []).map((u) => store.sanitizeUser(u, db.roles)),
        roles: db.roles || []
      });
    }

    if (method === "POST" && urlPath === "/api/admin/users") {
      if (!requirePerm(adminAccess, "users", res)) return;
      let body;
      try {
        body = await parseJsonBody(req);
      } catch {
        return sendJson(res, 400, { error: "Corps JSON invalide." });
      }

      const name = String(body.name || "").trim();
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      const roleId = String(body.roleId || "").trim();
      const active = body.active !== false;

      if (!name || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return sendJson(res, 400, { error: "Nom complet et adresse e-mail valide requis." });
      }
      if (password.length < 6) {
        return sendJson(res, 400, { error: "Le mot de passe doit contenir au moins 6 caractères." });
      }
      const roles = Array.isArray(db.roles) ? db.roles : [];
      if (!roles.some((r) => r.id === roleId)) {
        return sendJson(res, 400, { error: "Rôle sélectionné invalide." });
      }
      db.users = db.users || [];
      if (db.users.some((u) => String(u.email || "").toLowerCase() === email)) {
        return sendJson(res, 409, { error: "Un utilisateur avec cette adresse e-mail existe déjà." });
      }

      const { salt, hash } = store.hashPassword(password);
      const nowIso = new Date().toISOString();
      const newUser = {
        id: store.generateUserId(db.users),
        name,
        email,
        roleId,
        active,
        isProtected: false,
        passwordSalt: salt,
        passwordHash: hash,
        createdAt: nowIso,
        updatedAt: nowIso
      };
      db.users.push(newUser);
      store.writeDb(db);
      return sendJson(res, 201, { user: store.sanitizeUser(newUser, roles) });
    }

    if (urlPath.startsWith("/api/admin/users/")) {
      if (!requirePerm(adminAccess, "users", res)) return;
      const targetId = decodeURIComponent(urlPath.slice("/api/admin/users/".length)).trim().toUpperCase();
      db.users = db.users || [];
      const idx = db.users.findIndex((u) => String(u.id || "").toUpperCase() === targetId);
      if (idx === -1) {
        return sendJson(res, 404, { error: "Utilisateur introuvable." });
      }
      const targetUser = db.users[idx];
      const isProtectedSuper =
        Boolean(targetUser.isProtected) ||
        String(targetUser.email || "").toLowerCase() === store.SUPER_ADMIN_EMAIL;

      if (method === "PATCH") {
        let body;
        try {
          body = await parseJsonBody(req);
        } catch {
          return sendJson(res, 400, { error: "Corps JSON invalide." });
        }

        if (body.name !== undefined) {
          targetUser.name = String(body.name).trim() || targetUser.name;
        }
        if (body.roleId !== undefined) {
          const nextRoleId = String(body.roleId).trim();
          if (isProtectedSuper && nextRoleId !== "super_admin") {
            return sendJson(res, 403, { error: "Impossible de modifier le rôle du Super Admin principal." });
          }
          if (!(db.roles || []).some((r) => r.id === nextRoleId)) {
            return sendJson(res, 400, { error: "Rôle invalide." });
          }
          targetUser.roleId = nextRoleId;
        }
        if (body.active !== undefined) {
          if (isProtectedSuper && body.active === false) {
            return sendJson(res, 403, { error: "Impossible de désactiver le Super Admin principal." });
          }
          if (targetUser.id === adminAccess.user.id && body.active === false) {
            return sendJson(res, 400, { error: "Vous ne pouvez pas désactiver votre propre compte." });
          }
          targetUser.active = Boolean(body.active);
        }
        if (body.newPassword !== undefined && String(body.newPassword).length > 0) {
          const newPw = String(body.newPassword);
          if (newPw.length < 6) {
            return sendJson(res, 400, { error: "Le nouveau mot de passe doit contenir au moins 6 caractères." });
          }
          const nextCreds = store.hashPassword(newPw);
          targetUser.passwordSalt = nextCreds.salt;
          targetUser.passwordHash = nextCreds.hash;
          if (isProtectedSuper && db.admin) {
            db.admin.passwordSalt = nextCreds.salt;
            db.admin.passwordHash = nextCreds.hash;
          }
        }
        targetUser.updatedAt = new Date().toISOString();
        store.writeDb(db);
        return sendJson(res, 200, { user: store.sanitizeUser(targetUser, db.roles) });
      }

      if (method === "DELETE") {
        if (isProtectedSuper) {
          return sendJson(res, 403, { error: "Le Super Admin principal ne peut pas être supprimé." });
        }
        if (targetUser.id === adminAccess.user.id) {
          return sendJson(res, 400, { error: "Vous ne pouvez pas supprimer votre propre compte." });
        }
        const removed = db.users.splice(idx, 1)[0];
        store.writeDb(db);
        return sendJson(res, 200, { deleted: removed.id });
      }
    }

    if (method === "GET" && urlPath === "/api/admin/roles") {
      if (!requirePerm(adminAccess, "users", res)) return;
      return sendJson(res, 200, { roles: db.roles || [] });
    }

    if (method === "POST" && urlPath === "/api/admin/roles") {
      if (!requirePerm(adminAccess, "users", res)) return;
      let body;
      try {
        body = await parseJsonBody(req);
      } catch {
        return sendJson(res, 400, { error: "Corps JSON invalide." });
      }

      const name = String(body.name || "").trim();
      const description = String(body.description || "").trim();
      const perms = Array.from(
        new Set(
          (Array.isArray(body.permissions) ? body.permissions : []).filter((p) =>
            store.ALL_PERMISSIONS.includes(p)
          )
        )
      );
      if (!name) {
        return sendJson(res, 400, { error: "Le nom du rôle est obligatoire." });
      }
      if (!perms.length) {
        return sendJson(res, 400, { error: "Sélectionnez au moins une permission pour ce rôle." });
      }

      db.roles = db.roles || store.getDefaultRoles();
      const role = {
        id: store.generateRoleId(name, db.roles),
        name,
        description,
        permissions: perms,
        system: false
      };
      db.roles.push(role);
      store.writeDb(db);
      return sendJson(res, 201, { role });
    }

    if (urlPath.startsWith("/api/admin/roles/")) {
      if (!requirePerm(adminAccess, "users", res)) return;
      const roleId = decodeURIComponent(urlPath.slice("/api/admin/roles/".length)).trim();
      db.roles = db.roles || [];
      const idx = db.roles.findIndex((r) => r.id === roleId);
      if (idx === -1) {
        return sendJson(res, 404, { error: "Rôle introuvable." });
      }
      const targetRole = db.roles[idx];

      if (method === "PATCH") {
        let body;
        try {
          body = await parseJsonBody(req);
        } catch {
          return sendJson(res, 400, { error: "Corps JSON invalide." });
        }
        if (body.name !== undefined) {
          targetRole.name = String(body.name).trim() || targetRole.name;
        }
        if (body.description !== undefined) {
          targetRole.description = String(body.description).trim();
        }
        if (Array.isArray(body.permissions)) {
          if (targetRole.id === "super_admin") {
            return sendJson(res, 403, { error: "Les permissions du rôle Super Administrateur ne peuvent pas être réduites." });
          }
          const nextPerms = Array.from(
            new Set(body.permissions.filter((p) => store.ALL_PERMISSIONS.includes(p)))
          );
          if (!nextPerms.length) {
            return sendJson(res, 400, { error: "Sélectionnez au moins une permission." });
          }
          targetRole.permissions = nextPerms;
        }
        store.writeDb(db);
        return sendJson(res, 200, { role: targetRole });
      }

      if (method === "DELETE") {
        if (targetRole.system) {
          return sendJson(res, 403, { error: "Ce rôle système ne peut pas être supprimé." });
        }
        if ((db.users || []).some((u) => u.roleId === targetRole.id)) {
          return sendJson(res, 409, {
            error: "Ce rôle est encore attribué à un ou plusieurs utilisateurs. Réassignez-les d'abord."
          });
        }
        const removed = db.roles.splice(idx, 1)[0];
        store.writeDb(db);
        return sendJson(res, 200, { deleted: removed.id });
      }
    }

    return sendJson(res, 404, { error: "Point d'accès admin inconnu." });
  }

  return sendJson(res, 404, { error: "Route API introuvable." });
}

function serveStatic(req, res, urlPath) {
  let safePath = path
    .normalize(decodeURIComponent(urlPath))
    .replace(/^([/\\])+/, "")
    .replace(/^(\.\.[/\\])+/, "");
  if (!safePath) {
    safePath = "index.html";
  }

  let filePath = path.join(ROOT, safePath);
  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Accès refusé");
    return;
  }

  const rel = path.relative(ROOT, filePath).replace(/\\/g, "/");
  const blockedFiles = new Set([
    "server.js",
    "firebase.json",
    ".firebaserc",
    "firestore.rules",
    "firestore.indexes.json",
    "vercel.json",
    ".vercelignore"
  ]);
  // Bloquer l'accès direct aux données serveur et fichiers de configuration sensibles
  if (rel === "data" || rel.startsWith("data/") || blockedFiles.has(rel)) {
    res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Accès refusé");
    return;
  }

  if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
    filePath = path.join(filePath, "index.html");
  }

  fs.readFile(filePath, (err, content) => {
    if (err) {
      if (err.code === "ENOENT") {
        const notFoundPage = path.join(ROOT, "404.html");
        fs.readFile(notFoundPage, (err404, html404) => {
          if (err404) {
            res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
            res.end("404 - Page introuvable");
          } else {
            res.writeHead(404, { "Content-Type": "text/html; charset=utf-8" });
            res.end(html404);
          }
        });
        return;
      }
      res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("500 - Erreur serveur");
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const headers = { "Content-Type": MIME_TYPES[ext] || "application/octet-stream" };
    if (ext === ".html" || ext === ".css" || ext === ".js") {
      headers["Cache-Control"] = "no-cache";
    }
    res.writeHead(200, headers);
    res.end(content);
  });
}

const server = http.createServer((req, res) => {
  const urlPath = (req.url || "/").split("?")[0];
  if (urlPath.startsWith("/api/")) {
    handleApi(req, res, urlPath).catch((err) => {
      console.error("API error:", err);
      sendJson(res, 500, { error: "Erreur interne du serveur." });
    });
    return;
  }
  serveStatic(req, res, urlPath);
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`BARAKA TRANSIT disponible sur http://127.0.0.1:${PORT}`);
});

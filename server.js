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
  return payload;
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

    if (
      !db.admin ||
      email !== String(db.admin.email).toLowerCase() ||
      !store.verifyPassword(password, db.admin.passwordSalt, db.admin.passwordHash)
    ) {
      return sendJson(res, 401, { error: "Identifiants incorrects." });
    }

    const token = store.createToken(db.admin.email);
    return sendJson(res, 200, {
      token,
      email: db.admin.email,
      role: db.admin.role || "super_admin"
    });
  }

  // 5. Routes Admin protégées
  if (urlPath.startsWith("/api/admin/")) {
    const adminUser = requireAdmin(req, res);
    if (!adminUser) return;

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

      if (!store.verifyPassword(currentPassword, db.admin.passwordSalt, db.admin.passwordHash)) {
        return sendJson(res, 401, { error: "Mot de passe actuel incorrect." });
      }
      if (newPassword.length < 6) {
        return sendJson(res, 400, { error: "Le nouveau mot de passe doit contenir au moins 6 caractères." });
      }

      const nextCreds = store.hashPassword(newPassword);
      db.admin.passwordSalt = nextCreds.salt;
      db.admin.passwordHash = nextCreds.hash;
      db.admin.updatedAt = new Date().toISOString();
      store.writeDb(db);
      return sendJson(res, 200, { ok: true, email: db.admin.email });
    }

    if (method === "GET" && urlPath === "/api/admin/overview") {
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
        totalPartners: partners.length
      };
      return sendJson(res, 200, {
        stats,
        admin: { email: db.admin.email, role: db.admin.role || "super_admin" },
        settings: db.settings,
        shipments,
        inquiries,
        products,
        partners
      });
    }

    if (method === "GET" && urlPath === "/api/admin/shipments") {
      return sendJson(res, 200, { shipments: db.shipments || [] });
    }

    if (method === "POST" && urlPath === "/api/admin/shipments") {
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
      return sendJson(res, 200, { inquiries: db.inquiries || [] });
    }

    if (method === "PATCH" && urlPath.startsWith("/api/admin/inquiries/")) {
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
      return sendJson(res, 200, { products: db.products || [] });
    }

    if (method === "POST" && urlPath === "/api/admin/products") {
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
      return sendJson(res, 200, { partners: db.partners || [] });
    }

    if (method === "POST" && urlPath === "/api/admin/partners") {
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

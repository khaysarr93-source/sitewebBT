/**
 * BARAKA TRANSIT — Affichage dynamique de la section « Ils nous ont fait confiance »
 */
(function () {
  "use strict";

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function getInitials(name, explicit) {
    if (explicit) return String(explicit).slice(0, 3).toUpperCase();
    const words = String(name || "").trim().split(/\s+/).filter(Boolean);
    if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
    return String(name || "BT").slice(0, 2).toUpperCase();
  }

  async function fetchPartners() {
    const fallback = (window.BARAKA_CONFIG && window.BARAKA_CONFIG.demoPartners) || [];
    if (window.location.protocol === "file:") {
      return fallback;
    }

    const fb = window.BARAKA_FIREBASE;
    if (fb && (fb.isCloudHosted || fb.isHostedOnFirebase) && window.BARAKA_FIREBASE_READY) {
      try {
        const readyFb = await window.BARAKA_FIREBASE_READY;
        const list = readyFb ? await readyFb.listPartners() : [];
        return list && list.length > 0 ? list : fallback;
      } catch {
        return fallback;
      }
    }

    try {
      const res = await fetch("/api/partners");
      if (!res.ok) return fallback;
      const data = await res.json();
      return Array.isArray(data.partners) ? data.partners : fallback;
    } catch {
      return fallback;
    }
  }

  function renderPartnerCard(partner) {
    const hasImg = Boolean(partner.logoUrl);
    const visual = hasImg
      ? '<div class="trust-logo-box has-image"><img src="' +
        escapeHtml(partner.logoUrl) +
        '" alt="' +
        escapeHtml(partner.name) +
        '" loading="lazy" /></div>'
      : '<div class="trust-logo-box"><span class="trust-monogram">' +
        escapeHtml(getInitials(partner.name, partner.initials)) +
        "</span></div>";

    return (
      '<article class="trust-card">' +
        visual +
        "<div>" +
          "<h3>" + escapeHtml(partner.name) + "</h3>" +
          '<p class="trust-sector">' + escapeHtml(partner.sector || "Importateur Chine–Sénégal") + "</p>" +
        "</div>" +
      "</article>"
    );
  }

  document.addEventListener("DOMContentLoaded", async function () {
    const grids = document.querySelectorAll("[data-partners-grid]");
    if (!grids.length) return;

    const partners = await fetchPartners();
    const html =
      partners.map(renderPartnerCard).join("") ||
      "<p>Partenaires en cours de mise à jour.</p>";

    grids.forEach(function (grid) {
      grid.innerHTML = html;
    });
  });
})();

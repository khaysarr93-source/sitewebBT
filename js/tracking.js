/**
 * BARAKA TRANSIT — Suivi de colis Chine -> Sénégal
 */
(function () {
  "use strict";

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  document.addEventListener("DOMContentLoaded", function () {
    const form = document.getElementById("trackingForm");
    const input = document.getElementById("trackingInput");
    const resultContainer = document.getElementById("trackingResult");
    const sampleButtons = document.querySelectorAll("[data-track-code]");

    if (!form || !input || !resultContainer || !window.BARAKA_CONFIG) return;

    const database = window.BARAKA_CONFIG.demoTracking || {};

    function renderShipment(shipment) {
      const badgeClass = shipment.statusTone === "done" ? "done" : "active";
      const stepsHtml = shipment.steps
        .map(function (step, index) {
          let stateClass = "";
          let marker = String(index + 1);
          if (index < shipment.currentStepIndex || (shipment.statusTone === "done" && index === shipment.currentStepIndex)) {
            stateClass = "is-done";
            marker = "✓";
          } else if (index === shipment.currentStepIndex) {
            stateClass = "is-current";
            marker = "•";
          }

          return (
            '<div class="timeline-step ' + stateClass + '">' +
              '<div class="timeline-dot" aria-hidden="true">' + marker + "</div>" +
              '<div class="timeline-head">' +
                "<strong>" + escapeHtml(step.title) + "</strong>" +
                '<span class="timeline-date">' + escapeHtml(step.date) + "</span>" +
              "</div>" +
              '<div class="timeline-location">' + escapeHtml(step.location) + "</div>" +
              "<p>" + escapeHtml(step.detail) + "</p>" +
            "</div>"
          );
        })
        .join("");

      const waUrl = window.buildWhatsAppUrl(
        "Bonjour BARAKA TRANSIT, je souhaite avoir une mise à jour sur mon colis " + shipment.code + "."
      );

      const proofHtml = shipment.proofPhotoUrl
        ? '<div class="tracking-proof-card">' +
            '<div>' +
              '<span class="card-tag" style="margin-bottom:8px;">Contrôle &amp; Pesée</span>' +
              '<h3 style="margin-bottom:6px;font-size:1.05rem;">Photo de vérification du colis</h3>' +
              '<p style="margin-bottom:12px;font-size:0.9rem;">Cliquez sur la photo pour l\'agrandir et vérifier votre colis pris en charge par BARAKA TRANSIT.</p>' +
              '<button type="button" class="btn btn-outline btn-sm no-print" id="openProofBtn">Agrandir la photo</button>' +
            "</div>" +
            '<img src="' + escapeHtml(shipment.proofPhotoUrl) + '" alt="Photo de pesée du colis ' + escapeHtml(shipment.code) + '" id="proofThumbImg" />' +
          "</div>"
        : "";

      resultContainer.innerHTML =
        '<div class="tracking-result-card">' +
          '<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:14px;">' +
            "<div>" +
              '<span class="eyebrow" style="margin-bottom:8px;">Code de suivi : ' + escapeHtml(shipment.code) + "</span>" +
              '<h2 style="margin-bottom:4px;">' + escapeHtml(shipment.mode) + "</h2>" +
              '<p style="margin-bottom:0;">Client : <strong>' + escapeHtml(shipment.client) + "</strong></p>" +
            "</div>" +
            '<span class="status-badge ' + badgeClass + '">' + escapeHtml(shipment.status) + "</span>" +
          "</div>" +
          '<div class="tracking-summary">' +
            '<div class="tracking-summary-item"><span>Origine</span><strong>' + escapeHtml(shipment.origin) + "</strong></div>" +
            '<div class="tracking-summary-item"><span>Destination</span><strong>' + escapeHtml(shipment.destination) + "</strong></div>" +
            '<div class="tracking-summary-item"><span>Poids / Volume</span><strong>' + escapeHtml(shipment.weightOrVolume) + "</strong></div>" +
            '<div class="tracking-summary-item"><span>Prévision</span><strong>' + escapeHtml(shipment.eta) + "</strong></div>" +
          "</div>" +
          proofHtml +
          '<h3 style="margin-bottom:20px;">Historique d\'acheminement (6 étapes)</h3>' +
          '<div class="timeline">' + stepsHtml + "</div>" +
          '<div style="margin-top:28px;padding-top:20px;border-top:1px solid var(--border);display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:14px;" class="no-print">' +
            '<p style="margin-bottom:0;font-size:0.92rem;">Besoin d\'un justificatif ou d\'organiser le retrait au dépôt Parcelles Assainies Unité 17 ?</p>' +
            '<div style="display:flex;flex-wrap:wrap;gap:10px;">' +
              '<button type="button" class="btn btn-outline btn-sm" id="printSlipBtn">Imprimer le bordereau</button>' +
              '<a class="btn btn-primary btn-sm" href="' + waUrl + '" target="_blank" rel="noopener noreferrer">Contacter le suivi sur WhatsApp</a>' +
            "</div>" +
          "</div>" +
        "</div>";

      if (shipment.proofPhotoUrl) {
        const showLightbox = function () {
          let box = document.getElementById("proofLightboxModal");
          if (!box) {
            box = document.createElement("div");
            box.id = "proofLightboxModal";
            box.className = "proof-lightbox no-print";
            box.innerHTML =
              '<div class="proof-lightbox-inner">' +
                '<button type="button" class="btn btn-gold btn-sm" id="closeLightboxBtn" style="position:absolute;top:14px;right:14px;">Fermer</button>' +
                '<img id="lightboxImg" src="" alt="Photo colis" />' +
              "</div>";
            document.body.appendChild(box);
            box.addEventListener("click", function (e) {
              if (e.target === box || e.target.id === "closeLightboxBtn") {
                box.hidden = true;
              }
            });
          }
          box.querySelector("#lightboxImg").src = shipment.proofPhotoUrl;
          box.hidden = false;
        };
        const thumbImg = document.getElementById("proofThumbImg");
        const openBtn = document.getElementById("openProofBtn");
        if (thumbImg) thumbImg.addEventListener("click", showLightbox);
        if (openBtn) openBtn.addEventListener("click", showLightbox);
      }

      const printBtn = document.getElementById("printSlipBtn");
      if (printBtn) {
        printBtn.addEventListener("click", function () {
          window.print();
        });
      }
    }

    function renderNotFound(code) {
      const waUrl = window.buildWhatsAppUrl(
        "Bonjour BARAKA TRANSIT, je souhaite suivre mon colis portant le numéro : " + code + ". Pouvez-vous me communiquer son statut ?"
      );

      resultContainer.innerHTML =
        '<div class="tracking-result-card">' +
          '<div class="alert alert-warning" style="margin-bottom:20px;">' +
            "<strong>Numéro de suivi « " + escapeHtml(code) + " » introuvable dans les dossiers de démonstration.</strong>" +
            '<p style="margin-top:6px;margin-bottom:0;">Si vous disposez d\'un bordereau BARAKA TRANSIT ou d\'un numéro de suivi fournisseur chinois (1688 / Alibaba / SF Express), notre équipe vous répond en direct sur WhatsApp.</p>' +
          "</div>" +
          '<div style="display:flex;flex-wrap:wrap;gap:12px;">' +
            '<a class="btn btn-primary" href="' + waUrl + '" target="_blank" rel="noopener noreferrer">Vérifier ce colis sur WhatsApp</a>' +
            '<button type="button" class="btn btn-outline" id="resetTrackDemoBtn">Tester un exemple (BRK-2026-001)</button>' +
          "</div>" +
        "</div>";

      const resetBtn = document.getElementById("resetTrackDemoBtn");
      if (resetBtn) {
        resetBtn.addEventListener("click", function () {
          lookup("BRK-2026-001");
        });
      }
    }

    async function lookup(rawCode) {
      const code = (rawCode || "").trim().toUpperCase();
      if (!code) {
        input.focus();
        return;
      }
      input.value = code;

      let shipment = null;
      const fb = window.BARAKA_FIREBASE;
      if (window.location.protocol !== "file:") {
        if (fb && fb.isHostedOnFirebase && window.BARAKA_FIREBASE_READY) {
          try {
            const readyFb = await window.BARAKA_FIREBASE_READY;
            shipment = readyFb ? await readyFb.getShipment(code) : null;
            if (!shipment && database[code]) {
              shipment = database[code];
            }
          } catch {
            shipment = database[code] || null;
          }
        } else {
          try {
            const res = await fetch("/api/tracking/" + encodeURIComponent(code));
            if (res.ok) {
              const data = await res.json();
              shipment = data.shipment || null;
            } else if (res.status === 404) {
              shipment = null;
            } else {
              shipment = database[code] || null;
            }
          } catch {
            shipment = database[code] || null;
          }
        }
      } else {
        shipment = database[code] || null;
      }

      if (fb) {
        fb.trackEvent("tracking_search", { code: code, found: Boolean(shipment) });
      }

      if (shipment) {
        renderShipment(shipment);
      } else {
        renderNotFound(code);
      }

      if (window.history && window.history.replaceState) {
        const nextUrl = window.location.pathname + "?code=" + encodeURIComponent(code);
        window.history.replaceState(null, "", nextUrl);
      }
    }

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      lookup(input.value);
    });

    sampleButtons.forEach(function (btn) {
      btn.addEventListener("click", function () {
        lookup(btn.getAttribute("data-track-code"));
      });
    });

    // Lecture automatique du paramètre ?code=
    const params = new URLSearchParams(window.location.search);
    const initialCode = params.get("code") || "BRK-2026-001";
    lookup(initialCode);
  });
})();

/**
 * BARAKA TRANSIT — Validation du formulaire de contact & envoi WhatsApp / E-mail
 */
(function () {
  "use strict";

  document.addEventListener("DOMContentLoaded", function () {
    const form = document.getElementById("contactForm");
    const feedback = document.getElementById("contactFeedback");
    if (!form || !feedback) return;

    const emailAddress =
      (window.BARAKA_CONFIG && window.BARAKA_CONFIG.company && window.BARAKA_CONFIG.company.email) ||
      "contact@barakatransit.com";

    form.addEventListener("submit", async function (event) {
      event.preventDefault();

      const name = (document.getElementById("contactName").value || "").trim();
      const phone = (document.getElementById("contactPhone").value || "").trim();
      const email = (document.getElementById("contactEmail").value || "").trim();
      const service = (document.getElementById("contactService").value || "").trim();
      const message = (document.getElementById("contactMessage").value || "").trim();

      if (!name || !phone || !message) {
        feedback.hidden = false;
        feedback.innerHTML =
          '<div class="alert alert-warning"><strong>Champs requis manquants :</strong> veuillez renseigner votre nom, votre numéro de téléphone / WhatsApp et votre message.</div>';
        return;
      }

      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        feedback.hidden = false;
        feedback.innerHTML =
          '<div class="alert alert-warning"><strong>Adresse e-mail invalide :</strong> vérifiez votre adresse e-mail ou laissez le champ vide si vous préférez être contacté sur WhatsApp.</div>';
        return;
      }

      let savedId = "";
      const fb = window.BARAKA_FIREBASE;
      if (window.location.protocol !== "file:") {
        if (fb && fb.isHostedOnFirebase && window.BARAKA_FIREBASE_READY) {
          try {
            const readyFb = await window.BARAKA_FIREBASE_READY;
            if (readyFb) {
              const created = await readyFb.createInquiry({ name, phone, email, service, message });
              savedId = (created && created.id) || "";
            }
          } catch {
            // Mode hors ligne ou règles : on continue vers l'envoi WhatsApp / E-mail
          }
        } else {
          try {
            const res = await fetch("/api/inquiries", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ name, phone, email, service, message })
            });
            if (res.ok) {
              const data = await res.json();
              savedId = (data.inquiry && data.inquiry.id) || "";
            }
          } catch {
            // Mode hors ligne : on continue vers l'envoi WhatsApp / E-mail
          }
        }
      }

      if (fb) {
        fb.trackEvent("quote_submitted", { service: service });
      }

      const formattedSummary =
        "Bonjour BARAKA TRANSIT,\n" +
        (savedId ? "Référence : " + savedId + "\n" : "") +
        "Nom : " + name + "\n" +
        "Téléphone / WhatsApp : " + phone + "\n" +
        (email ? "E-mail : " + email + "\n" : "") +
        "Service souhaité : " + service + "\n" +
        "Détails de la demande :\n" + message;

      const waUrl = window.buildWhatsAppUrl(formattedSummary);
      const mailSubject = encodeURIComponent("[BARAKA TRANSIT] Demande : " + service + " - " + name);
      const mailBody = encodeURIComponent(formattedSummary);
      const mailUrl = "mailto:" + emailAddress + "?subject=" + mailSubject + "&body=" + mailBody;

      feedback.hidden = false;
      feedback.innerHTML =
        '<div class="alert alert-success">' +
          "<strong>" + (savedId ? "Demande enregistrée (" + savedId + ") !" : "Demande prête à être transmise !") + "</strong>" +
          '<p style="margin:8px 0 14px;">' +
            (savedId
              ? "Votre dossier a bien été enregistré dans notre système. Vous pouvez aussi accélérer le traitement en l'envoyant directement sur WhatsApp ou par e-mail."
              : "Cliquez sur le bouton ci-dessous pour envoyer directement votre demande pré-remplie à notre équipe sur WhatsApp ou par e-mail.") +
          "</p>" +
          '<div style="display:flex;flex-wrap:wrap;gap:10px;">' +
            '<a class="btn btn-primary btn-sm" href="' + waUrl + '" target="_blank" rel="noopener noreferrer">Envoyer sur WhatsApp</a>' +
            '<a class="btn btn-outline btn-sm" href="' + mailUrl + '">Envoyer par e-mail</a>' +
          "</div>" +
        "</div>";
    });
  });
})();

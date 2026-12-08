/**
 * BARAKA TRANSIT — Constructeur de bon de commande multi-articles (Alibaba / 1688)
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

  document.addEventListener("DOMContentLoaded", function () {
    const form = document.getElementById("purchaseOrderForm");
    const itemsContainer = document.getElementById("orderItemsContainer");
    const addBtn = document.getElementById("addOrderItemBtn");
    const printBtn = document.getElementById("printOrderBtn");
    const feedback = document.getElementById("orderFeedback");

    if (!form || !itemsContainer || !addBtn) return;

    const fmt = new Intl.NumberFormat("fr-FR");
    const urlParams = new URLSearchParams(window.location.search);
    const prefillTitle = (urlParams.get("produit") || "").trim();
    const prefillRmb = Number(urlParams.get("rmb")) || 25;
    let items = [
      {
        link: "",
        title: prefillTitle,
        variant: "",
        qty: prefillTitle ? 1 : 10,
        unitPriceRmb: prefillRmb
      }
    ];

    function getRmbRate() {
      return (window.BARAKA_CONFIG && Number(window.BARAKA_CONFIG.rmbRateFcfa)) || 90;
    }

    function updateSummary() {
      const rate = getRmbRate();
      let totalQty = 0;
      let totalRmb = 0;

      items.forEach(function (item) {
        const q = Math.max(0, Number(item.qty) || 0);
        const p = Math.max(0, Number(item.unitPriceRmb) || 0);
        totalQty += q;
        totalRmb += q * p;
      });

      const totalFcfa = Math.round(totalRmb * rate);

      document.getElementById("orderLineCount").textContent = String(items.length);
      document.getElementById("orderTotalQty").textContent = totalQty + (totalQty > 1 ? " unités" : " unité");
      document.getElementById("orderTotalRmb").textContent = totalRmb.toFixed(2).replace(".", ",") + " RMB";
      document.getElementById("orderTotalFcfa").textContent = fmt.format(totalFcfa) + " FCFA";
    }

    function renderItems() {
      itemsContainer.innerHTML = items
        .map(function (item, idx) {
          const lineTotalRmb = ((Number(item.qty) || 0) * (Number(item.unitPriceRmb) || 0)).toFixed(2).replace(".", ",");
          return (
            '<div class="order-item-card" data-item-index="' + idx + '">' +
              '<div class="order-item-head">' +
                "<strong>Article #" + (idx + 1) + " — Sous-total : " + lineTotalRmb + " RMB</strong>" +
                (items.length > 1
                  ? '<button type="button" class="btn btn-danger btn-sm no-print" data-remove-index="' + idx + '">Retirer</button>'
                  : "") +
              "</div>" +
              '<div class="form-grid">' +
                '<div class="field">' +
                  '<label>Lien Alibaba / 1688 / Taobao</label>' +
                  '<input type="url" data-field="link" value="' + escapeHtml(item.link) + '" placeholder="https://detail.1688.com/..." />' +
                "</div>" +
                '<div class="form-row-2">' +
                  '<div class="field">' +
                    '<label>Nom du produit *</label>' +
                    '<input type="text" data-field="title" value="' + escapeHtml(item.title) + '" placeholder="Ex : Sac à main cuir PU" required />' +
                  "</div>" +
                  '<div class="field">' +
                    '<label>Couleur / Taille / Variante</label>' +
                    '<input type="text" data-field="variant" value="' + escapeHtml(item.variant) + '" placeholder="Ex : Noir, lot mixte" />' +
                  "</div>" +
                "</div>" +
                '<div class="form-row-2">' +
                  '<div class="field">' +
                    '<label>Quantité *</label>' +
                    '<input type="number" min="1" step="1" data-field="qty" value="' + escapeHtml(item.qty) + '" required />' +
                  "</div>" +
                  '<div class="field">' +
                    '<label>Prix unitaire (RMB) *</label>' +
                    '<input type="number" min="0.1" step="0.1" data-field="unitPriceRmb" value="' + escapeHtml(item.unitPriceRmb) + '" required />' +
                  "</div>" +
                "</div>" +
              "</div>" +
            "</div>"
          );
        })
        .join("");

      itemsContainer.querySelectorAll(".order-item-card").forEach(function (card) {
        const idx = parseInt(card.getAttribute("data-item-index"), 10);
        card.querySelectorAll("[data-field]").forEach(function (input) {
          input.addEventListener("input", function () {
            const field = input.getAttribute("data-field");
            items[idx][field] =
              field === "qty" || field === "unitPriceRmb" ? Number(input.value) : input.value;
            const sub = ((Number(items[idx].qty) || 0) * (Number(items[idx].unitPriceRmb) || 0))
              .toFixed(2)
              .replace(".", ",");
            card.querySelector(".order-item-head strong").textContent =
              "Article #" + (idx + 1) + " — Sous-total : " + sub + " RMB";
            updateSummary();
          });
        });
      });

      itemsContainer.querySelectorAll("[data-remove-index]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          const idx = parseInt(btn.getAttribute("data-remove-index"), 10);
          items.splice(idx, 1);
          renderItems();
          updateSummary();
        });
      });
    }

    addBtn.addEventListener("click", function () {
      items.push({ link: "", title: "", variant: "", qty: 5, unitPriceRmb: 20 });
      renderItems();
      updateSummary();
    });

    if (printBtn) {
      printBtn.addEventListener("click", function () {
        window.print();
      });
    }

    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      const clientName = (document.getElementById("orderClientName").value || "").trim();
      const clientPhone = (document.getElementById("orderClientPhone").value || "").trim();
      const shippingMode = document.getElementById("orderShippingMode").value;
      const deliveryMode = document.getElementById("orderDeliveryMode").value;
      const notes = (document.getElementById("orderNotes").value || "").trim();

      const validItems = items.filter(function (i) {
        return String(i.title || "").trim() && Number(i.qty) > 0 && Number(i.unitPriceRmb) > 0;
      });

      if (!clientName || !clientPhone || validItems.length === 0) {
        feedback.hidden = false;
        feedback.innerHTML =
          '<div class="alert alert-warning"><strong>Informations incomplètes :</strong> renseignez votre nom, votre téléphone WhatsApp et au moins un produit avec quantité et prix unitaire en RMB.</div>';
        return;
      }

      const rate = getRmbRate();
      let totalRmb = 0;
      const linesText = validItems
        .map(function (item, idx) {
          const sub = Number(item.qty) * Number(item.unitPriceRmb);
          totalRmb += sub;
          return (
            (idx + 1) + ". " + item.title.trim() +
            (item.variant ? " (" + item.variant.trim() + ")" : "") +
            " — Qté: " + item.qty + " × " + item.unitPriceRmb + " RMB = " + sub.toFixed(2) + " RMB" +
            (item.link ? "\n   Lien: " + item.link.trim() : "")
          );
        })
        .join("\n");

      const totalFcfa = Math.round(totalRmb * rate);
      const summaryMessage =
        "BON DE COMMANDE ALIBABA / 1688\n" +
        "Fret souhaité : " + shippingMode + "\n" +
        "Réception : " + deliveryMode + "\n" +
        "Articles :\n" + linesText + "\n" +
        "Total estimé : " + totalRmb.toFixed(2) + " RMB (" + fmt.format(totalFcfa) + " FCFA au taux de " + rate + ")\n" +
        (notes ? "Notes : " + notes : "");

      let savedId = "";
      const fb = window.BARAKA_FIREBASE;
      if (window.location.protocol !== "file:") {
        const inquiryPayload = {
          name: clientName,
          phone: clientPhone,
          email: "",
          service: "Achat de marchandises en Chine (Alibaba et 1688)",
          message: summaryMessage
        };
        if (fb && fb.isHostedOnFirebase && window.BARAKA_FIREBASE_READY) {
          try {
            const readyFb = await window.BARAKA_FIREBASE_READY;
            if (readyFb) {
              const created = await readyFb.createInquiry(inquiryPayload);
              savedId = (created && created.id) || "";
            }
          } catch {}
        } else {
          try {
            const res = await fetch("/api/inquiries", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(inquiryPayload)
            });
            if (res.ok) {
              const data = await res.json();
              savedId = (data.inquiry && data.inquiry.id) || "";
            }
          } catch {}
        }
      }

      if (fb) {
        fb.trackEvent("purchase_order_submitted", {
          items_count: validItems.length,
          total_rmb: Math.round(totalRmb)
        });
      }

      const waUrl = window.buildWhatsAppUrl(
        "Bonjour BARAKA TRANSIT,\n" +
          (savedId ? "Référence : " + savedId + "\n" : "") +
          "Client : " + clientName + " (" + clientPhone + ")\n\n" +
          summaryMessage
      );

      feedback.hidden = false;
      feedback.innerHTML =
        '<div class="alert alert-success">' +
          "<strong>" + (savedId ? "Bon de commande enregistré (" + escapeHtml(savedId) + ") !" : "Bon de commande prêt !") + "</strong>" +
          '<p style="margin:8px 0 14px;">Transmettez maintenant votre liste directement à notre équipe sur WhatsApp pour validation des frais de livraison Chine et du taux du jour.</p>' +
          '<div style="display:flex;flex-wrap:wrap;gap:10px;">' +
            '<a class="btn btn-primary btn-sm" href="' + waUrl + '" target="_blank" rel="noopener noreferrer">Envoyer sur WhatsApp</a>' +
            '<button type="button" class="btn btn-outline btn-sm" id="feedbackPrintOrderBtn">Imprimer</button>' +
          "</div>" +
        "</div>";

      const fbPrintBtn = document.getElementById("feedbackPrintOrderBtn");
      if (fbPrintBtn) {
        fbPrintBtn.addEventListener("click", function () {
          window.print();
        });
      }
    });

    window.addEventListener("baraka:settings-loaded", updateSummary);
    renderItems();
    updateSummary();
  });
})();

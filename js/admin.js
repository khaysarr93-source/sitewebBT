/**
 * BARAKA TRANSIT — Logique Back-Office Admin (Dual-Mode : Serveur local Node ou Firebase Cloud)
 */
(function () {
  "use strict";

  const TOKEN_KEY = "baraka_admin_token";

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatShortDate() {
    return new Date().toLocaleDateString("fr-FR", {
      day: "2-digit",
      month: "short",
      year: "numeric"
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    const loginSection = document.getElementById("adminLoginSection");
    const dashboardSection = document.getElementById("adminDashboardSection");
    const logoutBtn = document.getElementById("adminLogoutBtn");
    const loginForm = document.getElementById("adminLoginForm");
    const loginError = document.getElementById("adminLoginError");
    const toastEl = document.getElementById("adminToast");
    const backendBadge = document.getElementById("adminBackendBadge");

    if (!loginSection || !dashboardSection) return;

    const fb = window.BARAKA_FIREBASE;
    const useFirebase = Boolean(fb && (fb.isCloudHosted || fb.isHostedOnFirebase));

    if (backendBadge) {
      backendBadge.textContent = useFirebase
        ? "Mode : Vercel + Firebase (" + fb.projectId + ")"
        : "Mode : Serveur local";
    }

    let state = {
      shipments: [],
      inquiries: [],
      products: [],
      partners: [],
      settings: null
    };

    function getToken() {
      return sessionStorage.getItem(TOKEN_KEY) || "";
    }

    function setToken(token) {
      if (token) {
        sessionStorage.setItem(TOKEN_KEY, token);
      } else {
        sessionStorage.removeItem(TOKEN_KEY);
      }
    }

    function showToast(message, isError) {
      toastEl.hidden = false;
      toastEl.innerHTML =
        '<div class="alert ' + (isError ? "alert-warning" : "alert-success") + '">' + escapeHtml(message) + "</div>";
      setTimeout(function () {
        toastEl.hidden = true;
      }, 4500);
    }

    async function apiFetch(url, options) {
      const opts = options || {};
      const headers = Object.assign({ "Content-Type": "application/json" }, opts.headers || {});
      const token = getToken();
      if (token) {
        headers.Authorization = "Bearer " + token;
      }
      const res = await fetch(url, Object.assign({}, opts, { headers }));
      const data = await res.json().catch(function () {
        return {};
      });
      if (res.status === 401) {
        setToken("");
        switchToLogin();
        throw new Error(data.error || "Session expirée.");
      }
      if (!res.ok) {
        throw new Error(data.error || "Erreur serveur (" + res.status + ")");
      }
      return data;
    }

    function switchToLogin() {
      loginSection.hidden = false;
      dashboardSection.hidden = true;
      logoutBtn.hidden = true;
    }

    function switchToDashboard() {
      loginSection.hidden = true;
      dashboardSection.hidden = false;
      logoutBtn.hidden = false;
    }

    // Gestion des onglets
    document.querySelectorAll("[data-admin-tab]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const target = btn.getAttribute("data-admin-tab");
        document.querySelectorAll("[data-admin-tab]").forEach(function (b) {
          b.classList.toggle("active", b === btn);
        });
        document.querySelectorAll("[data-admin-panel]").forEach(function (panel) {
          panel.hidden = panel.getAttribute("data-admin-panel") !== target;
        });
      });
    });

    function renderOverview() {
      const shipments = state.shipments || [];
      const inquiries = state.inquiries || [];
      const products = state.products || [];
      document.getElementById("kpiTotalShipments").textContent = String(shipments.length);
      document.getElementById("kpiInTransit").textContent = String(
        shipments.filter(function (s) {
          return s.statusTone !== "done";
        }).length
      );
      document.getElementById("kpiReady").textContent = String(
        shipments.filter(function (s) {
          return s.statusTone === "done";
        }).length
      );
      const kpiProdEl = document.getElementById("kpiProducts");
      if (kpiProdEl) {
        kpiProdEl.textContent = String(
          products.filter(function (p) {
            return p.published !== false;
          }).length
        );
      }
      document.getElementById("kpiInquiries").textContent = String(
        inquiries.filter(function (i) {
          return i.status !== "Traité";
        }).length
      );

      document.getElementById("overviewShipmentsList").innerHTML =
        shipments
          .slice(0, 4)
          .map(function (s) {
            return (
              '<div style="padding:10px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;gap:12px;">' +
                "<div><strong>" + escapeHtml(s.code) + "</strong> — " + escapeHtml(s.client) + "<br/><small>" + escapeHtml(s.mode) + "</small></div>" +
                '<span class="status-badge ' + (s.statusTone === "done" ? "done" : "active") + '">' + escapeHtml(s.status) + "</span>" +
              "</div>"
            );
          })
          .join("") || "<p>Aucun colis enregistré.</p>";

      document.getElementById("overviewInquiriesList").innerHTML =
        inquiries
          .slice(0, 4)
          .map(function (i) {
            return (
              '<div style="padding:10px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;gap:12px;">' +
                "<div><strong>" + escapeHtml(i.name) + "</strong> (" + escapeHtml(i.phone) + ")<br/><small>" + escapeHtml(i.service) + "</small></div>" +
                '<span class="status-badge ' + (i.status === "Traité" ? "done" : "active") + '">' + escapeHtml(i.status) + "</span>" +
              "</div>"
            );
          })
          .join("") || "<p>Aucune demande enregistrée.</p>";
    }

    function renderShipmentsTable() {
      const filterEl = document.getElementById("shipmentSearchInput");
      const query = ((filterEl && filterEl.value) || "").trim().toLowerCase();
      const tbody = document.getElementById("shipmentsTableBody");

      const filtered = (state.shipments || []).filter(function (s) {
        if (!query) return true;
        return (
          String(s.code).toLowerCase().includes(query) ||
          String(s.client).toLowerCase().includes(query) ||
          String(s.origin).toLowerCase().includes(query)
        );
      });

      tbody.innerHTML = filtered
        .map(function (s) {
          const stepDisplay = Number(s.currentStepIndex || 0) + 1;
          const waText =
            "Bonjour " + s.client + ", mise à jour BARAKA TRANSIT pour votre colis " + s.code +
            " : " + s.status + " (" + s.eta + "). Suivi : Parcelles Assainies Unité 17.";
          const waUrl = window.buildWhatsAppUrl(waText, s.clientPhone || "221789235126");
          const canAdvance = stepDisplay < 6;

          return (
            "<tr>" +
              '<td><strong>' + escapeHtml(s.code) + "</strong></td>" +
              "<td><strong>" + escapeHtml(s.client) + "</strong><br/><small>" + escapeHtml(s.origin) + "</small></td>" +
              "<td>" + escapeHtml(s.mode) + "<br/><small>" + escapeHtml(s.weightOrVolume) + "</small></td>" +
              '<td><span class="status-badge ' + (s.statusTone === "done" ? "done" : "active") + '">Étape ' + stepDisplay + "/6 • " + escapeHtml(s.status) + "</span></td>" +
              '<td><div class="admin-actions-row">' +
                (canAdvance
                  ? '<button type="button" class="btn btn-primary btn-sm" data-advance-code="' + escapeHtml(s.code) + '" data-next-step="' + stepDisplay + '">Étape suivante</button>'
                  : "") +
                '<button type="button" class="btn btn-outline btn-sm" data-edit-code="' + escapeHtml(s.code) + '">Modifier</button>' +
                '<button type="button" class="btn btn-outline btn-sm" data-receipt-code="' + escapeHtml(s.code) + '">Reçu</button>' +
                '<a class="btn btn-outline btn-sm" href="' + waUrl + '" target="_blank" rel="noopener noreferrer">Notifier WhatsApp</a>' +
                '<button type="button" class="btn btn-danger btn-sm" data-delete-code="' + escapeHtml(s.code) + '">Supprimer</button>' +
              "</div></td>" +
            "</tr>"
          );
        })
        .join("");

      tbody.querySelectorAll("[data-advance-code]").forEach(function (btn) {
        btn.addEventListener("click", async function () {
          const code = btn.getAttribute("data-advance-code");
          const nextStep = parseInt(btn.getAttribute("data-next-step"), 10);
          try {
            if (useFirebase) {
              const readyFb = await window.BARAKA_FIREBASE_READY;
              const current = state.shipments.find(function (item) {
                return item.code === code;
              });
              if (!current) throw new Error("Colis introuvable.");
              const updated = Object.assign({}, current);
              updated.currentStepIndex = Math.min(5, nextStep);
              updated.statusTone = updated.currentStepIndex >= 5 ? "done" : "active";
              if (updated.steps && updated.steps[updated.currentStepIndex]) {
                updated.steps[updated.currentStepIndex].date = formatShortDate();
                updated.status =
                  updated.currentStepIndex >= 5
                    ? "Disponible au dépôt"
                    : updated.steps[updated.currentStepIndex].title;
              }
              if (updated.currentStepIndex >= 5) {
                updated.eta = "Disponible dès maintenant";
              }
              await readyFb.saveShipment(updated);
            } else {
              await apiFetch("/api/admin/shipments/" + encodeURIComponent(code), {
                method: "PUT",
                body: JSON.stringify({ currentStepIndex: nextStep })
              });
            }
            showToast("Colis " + code + " mis à jour à l'étape " + (nextStep + 1) + "/6.");
            await loadOverview();
          } catch (err) {
            showToast(err.message, true);
          }
        });
      });

      tbody.querySelectorAll("[data-edit-code]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          openEditModal(btn.getAttribute("data-edit-code"));
        });
      });

      tbody.querySelectorAll("[data-receipt-code]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          openReceiptModal(btn.getAttribute("data-receipt-code"));
        });
      });

      tbody.querySelectorAll("[data-delete-code]").forEach(function (btn) {
        btn.addEventListener("click", async function () {
          const code = btn.getAttribute("data-delete-code");
          try {
            if (useFirebase) {
              const readyFb = await window.BARAKA_FIREBASE_READY;
              await readyFb.deleteShipment(code);
            } else {
              await apiFetch("/api/admin/shipments/" + encodeURIComponent(code), {
                method: "DELETE"
              });
            }
            showToast("Colis " + code + " supprimé.");
            await loadOverview();
          } catch (err) {
            showToast(err.message, true);
          }
        });
      });
    }

    function renderInquiriesTable() {
      const tbody = document.getElementById("inquiriesTableBody");
      tbody.innerHTML = (state.inquiries || [])
        .map(function (i) {
          const cleanPhone = String(i.phone || "").replace(/\D+/g, "");
          const waPhone = cleanPhone.startsWith("221") ? cleanPhone : "221" + cleanPhone;
          const waUrl = window.buildWhatsAppUrl(
            "Bonjour " + i.name + ", suite à votre demande (" + i.id + ") auprès de BARAKA TRANSIT :",
            waPhone
          );
          return (
            "<tr>" +
              "<td><strong>" + escapeHtml(i.id) + "</strong></td>" +
              "<td><strong>" + escapeHtml(i.name) + "</strong><br/><small>" + escapeHtml(i.phone) + "</small></td>" +
              "<td><strong>" + escapeHtml(i.service) + "</strong><br/><small>" + escapeHtml(i.message) + "</small></td>" +
              '<td><select class="status-select" data-inquiry-id="' + escapeHtml(i.id) + '">' +
                '<option value="Nouveau"' + (i.status === "Nouveau" ? " selected" : "") + ">Nouveau</option>" +
                '<option value="En cours"' + (i.status === "En cours" ? " selected" : "") + ">En cours</option>" +
                '<option value="Traité"' + (i.status === "Traité" ? " selected" : "") + ">Traité</option>" +
              "</select></td>" +
              '<td><a class="btn btn-primary btn-sm" href="' + waUrl + '" target="_blank" rel="noopener noreferrer">Répondre WhatsApp</a></td>' +
            "</tr>"
          );
        })
        .join("");

      tbody.querySelectorAll("[data-inquiry-id]").forEach(function (select) {
        select.addEventListener("change", async function () {
          const id = select.getAttribute("data-inquiry-id");
          try {
            if (useFirebase) {
              const readyFb = await window.BARAKA_FIREBASE_READY;
              await readyFb.updateInquiryStatus(id, select.value);
            } else {
              await apiFetch("/api/admin/inquiries/" + encodeURIComponent(id), {
                method: "PATCH",
                body: JSON.stringify({ status: select.value })
              });
            }
            showToast("Statut de la demande " + id + " enregistré.");
            await loadOverview();
          } catch (err) {
            showToast(err.message, true);
          }
        });
      });
    }

    function populateSettingsForm() {
      const s = state.settings;
      if (!s) return;
      document.getElementById("setFoundedYear").value = s.foundedYear || "2024";
      document.getElementById("setRmbRate").value = s.rmbRateFcfa || 90;
      document.getElementById("setExpress").value = (s.rates && s.rates.express) || 11500;
      document.getElementById("setAerien").value = (s.rates && s.rates.aerien) || 8500;
      document.getElementById("setSpecial").value = (s.rates && s.rates.aerienSpecialSurcharge) ?? 1500;
      document.getElementById("setMaritime").value = (s.rates && s.rates.maritime) || 240000;
    }

    async function loadOverview() {
      if (useFirebase) {
        const readyFb = await window.BARAKA_FIREBASE_READY;
        await readyFb.seedInitialDataIfEmpty();
        const [shipments, inquiries, products, partners, settings] = await Promise.all([
          readyFb.listShipments(),
          readyFb.listInquiries(),
          readyFb.listProducts(false),
          readyFb.listPartners(),
          readyFb.getSettings()
        ]);
        state.shipments = shipments || [];
        state.inquiries = inquiries || [];
        state.products = products || [];
        state.partners = partners || [];
        state.settings = settings || null;
      } else {
        const data = await apiFetch("/api/admin/overview");
        state.shipments = data.shipments || [];
        state.inquiries = data.inquiries || [];
        state.products = data.products || [];
        state.partners = data.partners || [];
        state.settings = data.settings || null;
      }
      renderOverview();
      renderShipmentsTable();
      renderProductsTable();
      renderPartnersTable();
      renderInquiriesTable();
      populateSettingsForm();
    }

    loginForm.addEventListener("submit", async function (event) {
      event.preventDefault();
      loginError.hidden = true;
      const email = (document.getElementById("adminEmail").value || "").trim();
      const password = document.getElementById("adminPassword").value || "";
      try {
        if (useFirebase) {
          const readyFb = await window.BARAKA_FIREBASE_READY;
          const user = await readyFb.signInAdmin(email, password);
          document.getElementById("adminEmailDisplay").textContent = user.email || email;
        } else {
          const res = await fetch("/api/auth/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email, password })
          });
          const data = await res.json();
          if (!res.ok || !data.token) {
            throw new Error(data.error || "Connexion refusée.");
          }
          setToken(data.token);
          document.getElementById("adminEmailDisplay").textContent = data.email || email;
        }
        switchToDashboard();
        await loadOverview();
      } catch (err) {
        loginError.hidden = false;
        loginError.innerHTML = '<div class="alert alert-warning">' + escapeHtml(err.message) + "</div>";
      }
    });

    logoutBtn.addEventListener("click", async function () {
      if (useFirebase && window.BARAKA_FIREBASE_READY) {
        const readyFb = await window.BARAKA_FIREBASE_READY;
        if (readyFb) await readyFb.signOutAdmin();
      }
      setToken("");
      switchToLogin();
    });

    document.getElementById("refreshAdminBtn").addEventListener("click", function () {
      loadOverview().then(function () {
        showToast("Données actualisées.");
      });
    });

    document.getElementById("shipmentSearchInput").addEventListener("input", renderShipmentsTable);

    document.getElementById("createShipmentForm").addEventListener("submit", async function (event) {
      event.preventDefault();
      try {
        const proofFileInput = document.getElementById("newProofFile");
        const proofFile = proofFileInput && proofFileInput.files && proofFileInput.files[0];
        let proofPhotoUrl = ((document.getElementById("newProofUrl") && document.getElementById("newProofUrl").value) || "").trim();
        if (proofFile) {
          proofPhotoUrl = await compressImageFile(proofFile);
        }

        const payload = {
          code: (document.getElementById("newCode").value || "").trim().toUpperCase(),
          client: (document.getElementById("newClient").value || "").trim(),
          clientPhone: (document.getElementById("newPhone").value || "").trim() || "221789235126",
          origin: document.getElementById("newOrigin").value,
          mode: document.getElementById("newMode").value,
          weightOrVolume: (document.getElementById("newWeight").value || "").trim() || "À peser",
          eta: (document.getElementById("newEta").value || "").trim() || "En cours de planification",
          amountFcfa: Number((document.getElementById("newAmountFcfa") && document.getElementById("newAmountFcfa").value) || 0),
          paymentStatus: (document.getElementById("newPaymentStatus") && document.getElementById("newPaymentStatus").value) || "À régler au retrait",
          proofPhotoUrl
        };

        let createdCode = payload.code;
        if (useFirebase) {
          const readyFb = await window.BARAKA_FIREBASE_READY;
          if (!createdCode) {
            createdCode = "BRK-" + new Date().getFullYear() + "-" + String(state.shipments.length + 1).padStart(3, "0");
          }
          const steps = readyFb.buildDefaultSteps(payload.origin, payload.mode);
          steps[0].date = formatShortDate();
          await readyFb.saveShipment(
            Object.assign({}, payload, {
              code: createdCode,
              destination: "Dépôt Parcelles Assainies Unité 17, Dakar",
              status: steps[0].title,
              statusTone: "active",
              currentStepIndex: 0,
              steps
            })
          );
        } else {
          const res = await apiFetch("/api/admin/shipments", {
            method: "POST",
            body: JSON.stringify(payload)
          });
          createdCode = res.shipment.code;
        }
        event.target.reset();
        showToast("Nouveau colis créé : " + createdCode);
        await loadOverview();
      } catch (err) {
        showToast(err.message, true);
      }
    });

    document.getElementById("settingsForm").addEventListener("submit", async function (event) {
      event.preventDefault();
      const payload = {
        foundedYear: document.getElementById("setFoundedYear").value.trim(),
        rmbRateFcfa: Number(document.getElementById("setRmbRate").value),
        rates: {
          express: Number(document.getElementById("setExpress").value),
          aerien: Number(document.getElementById("setAerien").value),
          aerienSpecialSurcharge: Number(document.getElementById("setSpecial").value),
          maritime: Number(document.getElementById("setMaritime").value)
        }
      };
      try {
        if (useFirebase) {
          const readyFb = await window.BARAKA_FIREBASE_READY;
          await readyFb.saveSettings(payload);
        } else {
          await apiFetch("/api/admin/settings", {
            method: "PUT",
            body: JSON.stringify(payload)
          });
        }
        showToast("Paramètres et tarifs enregistrés avec succès.");
        await loadOverview();
      } catch (err) {
        showToast(err.message, true);
      }
    });

    // Modale d'édition complète d'un colis
    const editModal = document.getElementById("editShipmentModal");
    const editForm = document.getElementById("editShipmentForm");
    const closeEditBtn = document.getElementById("closeEditModalBtn");
    const cancelEditBtn = document.getElementById("cancelEditModalBtn");

    function openEditModal(code) {
      const shipment = (state.shipments || []).find(function (s) {
        return s.code === code;
      });
      if (!shipment || !editModal) return;

      document.getElementById("editCode").value = shipment.code;
      document.getElementById("editCodeBadge").textContent = shipment.code;
      document.getElementById("editClient").value = shipment.client || "";
      document.getElementById("editPhone").value = shipment.clientPhone || "";
      document.getElementById("editOrigin").value = shipment.origin || "";
      document.getElementById("editMode").value = shipment.mode || "";
      document.getElementById("editWeight").value = shipment.weightOrVolume || "";
      document.getElementById("editEta").value = shipment.eta || "";
      document.getElementById("editStepIndex").value = String(shipment.currentStepIndex || 0);
      document.getElementById("editStatus").value = shipment.status || "";
      document.getElementById("editAmountFcfa").value = shipment.amountFcfa || 0;
      document.getElementById("editPaymentStatus").value = shipment.paymentStatus || "À régler au retrait";
      document.getElementById("editProofUrl").value = shipment.proofPhotoUrl || "";
      document.getElementById("editProofFile").value = "";
      const activeStep = shipment.steps && shipment.steps[shipment.currentStepIndex || 0];
      document.getElementById("editStepDetail").value = (activeStep && activeStep.detail) || "";
      editModal.hidden = false;
    }

    function closeEditModal() {
      if (editModal) editModal.hidden = true;
    }

    if (closeEditBtn) closeEditBtn.addEventListener("click", closeEditModal);
    if (cancelEditBtn) cancelEditBtn.addEventListener("click", closeEditModal);
    if (editModal) {
      editModal.addEventListener("click", function (event) {
        if (event.target === editModal) closeEditModal();
      });
    }

    if (editForm) {
      editForm.addEventListener("submit", async function (event) {
        event.preventDefault();
        const code = document.getElementById("editCode").value;
        const stepIdx = parseInt(document.getElementById("editStepIndex").value, 10) || 0;
        const stepDetail = document.getElementById("editStepDetail").value.trim();

        try {
          const proofFileInput = document.getElementById("editProofFile");
          const proofFile = proofFileInput && proofFileInput.files && proofFileInput.files[0];
          let proofPhotoUrl = (document.getElementById("editProofUrl").value || "").trim();
          if (proofFile) {
            proofPhotoUrl = await compressImageFile(proofFile);
          }

          const payload = {
            client: document.getElementById("editClient").value.trim(),
            clientPhone: document.getElementById("editPhone").value.trim(),
            origin: document.getElementById("editOrigin").value.trim(),
            mode: document.getElementById("editMode").value.trim(),
            weightOrVolume: document.getElementById("editWeight").value.trim(),
            eta: document.getElementById("editEta").value.trim(),
            amountFcfa: Number(document.getElementById("editAmountFcfa").value) || 0,
            paymentStatus: document.getElementById("editPaymentStatus").value,
            proofPhotoUrl,
            currentStepIndex: stepIdx,
            status: document.getElementById("editStatus").value.trim(),
            stepDetail
          };

          if (useFirebase) {
            const readyFb = await window.BARAKA_FIREBASE_READY;
            const current = state.shipments.find(function (s) {
              return s.code === code;
            });
            const updated = Object.assign({}, current, payload);
            updated.statusTone = stepIdx >= 5 ? "done" : "active";
            if (updated.steps && updated.steps[stepIdx]) {
              updated.steps[stepIdx].date = formatShortDate();
              if (stepDetail) updated.steps[stepIdx].detail = stepDetail;
            }
            await readyFb.saveShipment(updated);
          } else {
            await apiFetch("/api/admin/shipments/" + encodeURIComponent(code), {
              method: "PUT",
              body: JSON.stringify(payload)
            });
          }
          closeEditModal();
          showToast("Colis " + code + " modifié avec succès.");
          await loadOverview();
        } catch (err) {
          showToast(err.message, true);
        }
      });
    }

    // Modale Reçu / Facture Officielle PDF-Imprimable
    const receiptModal = document.getElementById("receiptModal");
    const receiptPrintArea = document.getElementById("receiptPrintArea");
    const closeReceiptBtn = document.getElementById("closeReceiptModalBtn");
    const printReceiptBtn = document.getElementById("printReceiptBtn");
    const receiptWaBtn = document.getElementById("receiptWaBtn");

    function openReceiptModal(code) {
      const s = (state.shipments || []).find(function (item) {
        return item.code === code;
      });
      if (!s || !receiptModal || !receiptPrintArea) return;

      const receiptNum = "REC-" + s.code;
      const issuedDate = formatShortDate();
      const amountVal = Number(s.amountFcfa) || 0;
      const amountStr = amountVal > 0 ? fmtMoney.format(amountVal) + " FCFA" : "À confirmer selon devis";
      const payStatus = s.paymentStatus || "À régler au retrait";

      receiptPrintArea.innerHTML =
        '<div class="receipt-sheet">' +
          '<div class="receipt-head">' +
            '<div style="display:flex;align-items:center;gap:14px;">' +
              '<img src="./assets/images/logo.svg" alt="BARAKA TRANSIT" style="height:48px;width:auto;" />' +
              '<div style="font-size:0.84rem;color:var(--muted);">' +
                "<div><strong>Bureau :</strong> Ouest Foire, Dakar</div>" +
                "<div><strong>Dépôt :</strong> Parcelles Assainies Unité 17, Dakar</div>" +
                "<div><strong>Tél :</strong> 78 923 51 26 / 70 116 66 89 • contact@barakatransit.com</div>" +
              "</div>" +
            "</div>" +
            '<div style="text-align:right;">' +
              '<span class="eyebrow" style="margin-bottom:4px;">Reçu Officiel</span>' +
              '<div style="font-weight:800;font-size:1.05rem;color:var(--black);">' + escapeHtml(receiptNum) + "</div>" +
              '<div style="font-size:0.84rem;color:var(--muted);">Émis le ' + escapeHtml(issuedDate) + "</div>" +
            "</div>" +
          "</div>" +
          '<div class="receipt-grid">' +
            '<div class="receipt-box">' +
              '<strong style="display:block;margin-bottom:6px;color:var(--green-dark);">Client / Destinataire</strong>' +
              "<div>Nom : <strong>" + escapeHtml(s.client) + "</strong></div>" +
              "<div>Téléphone : " + escapeHtml(s.clientPhone || "Non renseigné") + "</div>" +
              "<div>Destination : " + escapeHtml(s.destination) + "</div>" +
            "</div>" +
            '<div class="receipt-box">' +
              '<strong style="display:block;margin-bottom:6px;color:var(--green-dark);">Détails Expédition</strong>' +
              "<div>Code suivi : <strong>" + escapeHtml(s.code) + "</strong></div>" +
              "<div>Origine : " + escapeHtml(s.origin) + "</div>" +
              "<div>Mode : " + escapeHtml(s.mode) + " • " + escapeHtml(s.weightOrVolume) + "</div>" +
              "<div>Statut : <strong>" + escapeHtml(s.status) + "</strong></div>" +
            "</div>" +
          "</div>" +
          '<div class="receipt-total-bar">' +
            "<div>" +
              '<div style="font-size:0.82rem;text-transform:uppercase;font-weight:700;color:var(--green-dark);">Montant fret / dossier</div>' +
              '<div class="receipt-total-amount">' + escapeHtml(amountStr) + "</div>" +
            "</div>" +
            '<span class="status-badge ' + (payStatus === "Payé" ? "done" : "active") + '">' + escapeHtml(payStatus) + "</span>" +
          "</div>" +
          '<div style="display:flex;justify-content:space-between;align-items:flex-end;gap:16px;font-size:0.84rem;color:var(--muted);padding-top:12px;border-top:1px dashed var(--border);">' +
            "<div>Merci pour votre confiance.<br/>Retrait des colis au dépôt Parcelles Assainies Unité 17 sur présentation de ce reçu ou du code de suivi.</div>" +
            '<div style="text-align:center;min-width:160px;border-top:1px solid var(--charcoal);padding-top:6px;color:var(--black);font-weight:600;">Cachet &amp; Signature BARAKA TRANSIT</div>' +
          "</div>" +
        "</div>";

      if (receiptWaBtn) {
        const waMsg =
          "Bonjour " + s.client + ", voici le récapitulatif de votre reçu BARAKA TRANSIT (" + receiptNum + ") :\n" +
          "- Code suivi : " + s.code + "\n" +
          "- Mode : " + s.mode + " (" + s.weightOrVolume + ")\n" +
          "- Montant : " + amountStr + " (" + payStatus + ")\n" +
          "- Statut actuel : " + s.status + "\n" +
          "Dépôt de retrait : Parcelles Assainies Unité 17, Dakar.";
        receiptWaBtn.setAttribute("href", window.buildWhatsAppUrl(waMsg, s.clientPhone || "221789235126"));
      }

      receiptModal.hidden = false;
    }

    function closeReceiptModal() {
      if (receiptModal) receiptModal.hidden = true;
      document.body.classList.remove("printing-receipt");
    }

    if (closeReceiptBtn) closeReceiptBtn.addEventListener("click", closeReceiptModal);
    if (receiptModal) {
      receiptModal.addEventListener("click", function (event) {
        if (event.target === receiptModal) closeReceiptModal();
      });
    }
    if (printReceiptBtn) {
      printReceiptBtn.addEventListener("click", function () {
        document.body.classList.add("printing-receipt");
        window.print();
        setTimeout(function () {
          document.body.classList.remove("printing-receipt");
        }, 400);
      });
    }

    // Export CSV compatible Excel (UTF-8 BOM + séparateur ;)
    function downloadCsv(filename, headers, rows) {
      const escapeCell = function (val) {
        return '"' + String(val === undefined || val === null ? "" : val).replace(/"/g, '""').replace(/\r?\n/g, " ") + '"';
      };
      const lines = [headers.map(escapeCell).join(";")].concat(
        rows.map(function (row) {
          return row.map(escapeCell).join(";");
        })
      );
      const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }

    const exportShipmentsBtn = document.getElementById("exportShipmentsCsvBtn");
    if (exportShipmentsBtn) {
      exportShipmentsBtn.addEventListener("click", function () {
        const today = new Date().toISOString().slice(0, 10);
        downloadCsv(
          "baraka-colis-" + today + ".csv",
          ["Code", "Client", "Téléphone", "Origine", "Destination", "Mode", "Poids/Volume", "Étape", "Statut", "Prévision"],
          (state.shipments || []).map(function (s) {
            return [
              s.code,
              s.client,
              s.clientPhone || "",
              s.origin,
              s.destination,
              s.mode,
              s.weightOrVolume,
              String((s.currentStepIndex || 0) + 1) + "/6",
              s.status,
              s.eta
            ];
          })
        );
      });
    }

    const exportInquiriesBtn = document.getElementById("exportInquiriesCsvBtn");
    if (exportInquiriesBtn) {
      exportInquiriesBtn.addEventListener("click", function () {
        const today = new Date().toISOString().slice(0, 10);
        downloadCsv(
          "baraka-demandes-" + today + ".csv",
          ["Référence", "Client", "Téléphone", "E-mail", "Service", "Statut", "Date", "Message"],
          (state.inquiries || []).map(function (i) {
            return [i.id, i.name, i.phone, i.email || "", i.service, i.status, i.createdAt || "", i.message];
          })
        );
      });
    }

    // =========================================================================
    // Gestion des produits (onglet Produits + compression image + modale)
    // =========================================================================
    function compressImageFile(file) {
      return new Promise(function (resolve, reject) {
        if (!file) {
          resolve("");
          return;
        }
        const reader = new FileReader();
        reader.onerror = function () {
          reject(new Error("Impossible de lire le fichier image."));
        };
        reader.onload = function (evt) {
          const img = new Image();
          img.onerror = function () {
            reject(new Error("Format d'image non pris en charge."));
          };
          img.onload = function () {
            const maxDim = 720;
            let w = img.width;
            let h = img.height;
            if (w > maxDim || h > maxDim) {
              if (w >= h) {
                h = Math.round((h * maxDim) / w);
                w = maxDim;
              } else {
                w = Math.round((w * maxDim) / h);
                h = maxDim;
              }
            }
            const canvas = document.createElement("canvas");
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext("2d");
            ctx.drawImage(img, 0, 0, w, h);
            resolve(canvas.toDataURL("image/jpeg", 0.78));
          };
          img.src = evt.target.result;
        };
        reader.readAsDataURL(file);
      });
    }

    const fmtMoney = new Intl.NumberFormat("fr-FR");

    function renderProductsTable() {
      const tbody = document.getElementById("productsTableBody");
      if (!tbody) return;

      const filterEl = document.getElementById("productSearchInput");
      const query = ((filterEl && filterEl.value) || "").trim().toLowerCase();

      const filtered = (state.products || []).filter(function (p) {
        if (!query) return true;
        return (
          String(p.id).toLowerCase().includes(query) ||
          String(p.name).toLowerCase().includes(query) ||
          String(p.category).toLowerCase().includes(query)
        );
      });

      tbody.innerHTML =
        filtered
          .map(function (p) {
            const isPub = p.published !== false;
            const thumb = p.imageUrl
              ? '<img src="' + escapeHtml(p.imageUrl) + '" alt="" class="product-thumb-sm" />'
              : '<div class="product-thumb-sm product-thumb-empty">BT</div>';
            const priceLine = p.priceFcfa
              ? fmtMoney.format(p.priceFcfa) + " FCFA"
              : "Sur devis";
            const rmbLine = p.priceRmb ? " • " + fmtMoney.format(p.priceRmb) + " RMB" : "";

            return (
              "<tr>" +
                '<td><div style="display:flex;align-items:center;gap:12px;">' +
                  thumb +
                  "<div><strong>" + escapeHtml(p.name) + "</strong><br/><small>" + escapeHtml(p.id) + (p.featured ? " • Accueil" : "") + "</small></div>" +
                "</div></td>" +
                "<td><strong>" + escapeHtml(p.category) + "</strong><br/><small>" + escapeHtml(p.shippingMode || "") + "</small></td>" +
                "<td><strong>" + escapeHtml(priceLine) + "</strong>" + escapeHtml(rmbLine) + "<br/><small>MOQ : " + escapeHtml(p.moq || "1") + "</small></td>" +
                '<td><span class="status-badge ' + (isPub ? "done" : "active") + '">' + (isPub ? "Visible" : "Masqué") + "</span></td>" +
                '<td><div class="admin-actions-row">' +
                  '<button type="button" class="btn btn-outline btn-sm" data-toggle-prod="' + escapeHtml(p.id) + '">' + (isPub ? "Masquer" : "Publier") + "</button>" +
                  '<button type="button" class="btn btn-primary btn-sm" data-edit-prod="' + escapeHtml(p.id) + '">Modifier</button>' +
                  '<button type="button" class="btn btn-danger btn-sm" data-delete-prod="' + escapeHtml(p.id) + '">Supprimer</button>' +
                "</div></td>" +
              "</tr>"
            );
          })
          .join("") || '<tr><td colspan="5">Aucun produit trouvé.</td></tr>';

      tbody.querySelectorAll("[data-toggle-prod]").forEach(function (btn) {
        btn.addEventListener("click", async function () {
          const id = btn.getAttribute("data-toggle-prod");
          const current = (state.products || []).find(function (p) {
            return p.id === id;
          });
          if (!current) return;
          const nextPub = current.published === false;
          try {
            if (useFirebase) {
              const readyFb = await window.BARAKA_FIREBASE_READY;
              await readyFb.saveProduct(Object.assign({}, current, { published: nextPub }));
            } else {
              await apiFetch("/api/admin/products/" + encodeURIComponent(id), {
                method: "PUT",
                body: JSON.stringify({ published: nextPub })
              });
            }
            showToast(nextPub ? "Produit publié sur le site." : "Produit masqué du site public.");
            await loadOverview();
          } catch (err) {
            showToast(err.message, true);
          }
        });
      });

      tbody.querySelectorAll("[data-edit-prod]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          openEditProdModal(btn.getAttribute("data-edit-prod"));
        });
      });

      tbody.querySelectorAll("[data-delete-prod]").forEach(function (btn) {
        btn.addEventListener("click", async function () {
          const id = btn.getAttribute("data-delete-prod");
          try {
            if (useFirebase) {
              const readyFb = await window.BARAKA_FIREBASE_READY;
              await readyFb.deleteProduct(id);
            } else {
              await apiFetch("/api/admin/products/" + encodeURIComponent(id), {
                method: "DELETE"
              });
            }
            showToast("Produit " + id + " supprimé.");
            await loadOverview();
          } catch (err) {
            showToast(err.message, true);
          }
        });
      });
    }

    const createProdForm = document.getElementById("createProductForm");
    if (createProdForm) {
      createProdForm.addEventListener("submit", async function (event) {
        event.preventDefault();
        try {
          const fileInput = document.getElementById("prodImageFile");
          const file = fileInput && fileInput.files && fileInput.files[0];
          let imageUrl = (document.getElementById("prodImageUrl").value || "").trim();
          if (file) {
            imageUrl = await compressImageFile(file);
          }

          const payload = {
            name: (document.getElementById("prodName").value || "").trim(),
            category: document.getElementById("prodCategory").value,
            shippingMode: document.getElementById("prodShipping").value,
            priceFcfa: Number(document.getElementById("prodPriceFcfa").value) || 0,
            priceRmb: Number(document.getElementById("prodPriceRmb").value) || 0,
            moq: (document.getElementById("prodMoq").value || "").trim() || "1 unité",
            imageUrl,
            description: (document.getElementById("prodDescription").value || "").trim(),
            published: document.getElementById("prodPublished").checked,
            featured: document.getElementById("prodFeatured").checked
          };

          if (useFirebase) {
            const readyFb = await window.BARAKA_FIREBASE_READY;
            await readyFb.saveProduct(payload);
          } else {
            await apiFetch("/api/admin/products", {
              method: "POST",
              body: JSON.stringify(payload)
            });
          }
          createProdForm.reset();
          document.getElementById("prodPublished").checked = true;
          document.getElementById("prodFeatured").checked = true;
          showToast("Produit ajouté et synchronisé !");
          await loadOverview();
        } catch (err) {
          showToast(err.message, true);
        }
      });
    }

    const prodSearchInput = document.getElementById("productSearchInput");
    if (prodSearchInput) {
      prodSearchInput.addEventListener("input", renderProductsTable);
    }

    const exportProdBtn = document.getElementById("exportProductsCsvBtn");
    if (exportProdBtn) {
      exportProdBtn.addEventListener("click", function () {
        const today = new Date().toISOString().slice(0, 10);
        downloadCsv(
          "baraka-produits-" + today + ".csv",
          ["ID", "Nom", "Catégorie", "Prix FCFA", "Prix RMB", "MOQ", "Fret", "Visible", "Accueil", "Description"],
          (state.products || []).map(function (p) {
            return [
              p.id,
              p.name,
              p.category,
              p.priceFcfa || 0,
              p.priceRmb || 0,
              p.moq || "",
              p.shippingMode || "",
              p.published !== false ? "Oui" : "Non",
              p.featured ? "Oui" : "Non",
              p.description || ""
            ];
          })
        );
      });
    }

    // Modale d'édition produit
    const editProdModal = document.getElementById("editProductModal");
    const editProdForm = document.getElementById("editProductForm");
    const closeEditProdBtn = document.getElementById("closeEditProdModalBtn");
    const cancelEditProdBtn = document.getElementById("cancelEditProdModalBtn");

    function openEditProdModal(id) {
      const prod = (state.products || []).find(function (p) {
        return p.id === id;
      });
      if (!prod || !editProdModal) return;

      document.getElementById("editProdId").value = prod.id;
      document.getElementById("editProdIdBadge").textContent = prod.id;
      document.getElementById("editProdName").value = prod.name || "";
      document.getElementById("editProdCategory").value = prod.category || "Autres";
      document.getElementById("editProdPriceFcfa").value = prod.priceFcfa || 0;
      document.getElementById("editProdPriceRmb").value = prod.priceRmb || 0;
      document.getElementById("editProdMoq").value = prod.moq || "";
      document.getElementById("editProdShipping").value = prod.shippingMode || "Fret Aérien";
      document.getElementById("editProdImageUrl").value = prod.imageUrl || "";
      document.getElementById("editProdImageFile").value = "";
      document.getElementById("editProdDescription").value = prod.description || "";
      document.getElementById("editProdPublished").checked = prod.published !== false;
      document.getElementById("editProdFeatured").checked = Boolean(prod.featured);
      editProdModal.hidden = false;
    }

    function closeEditProdModal() {
      if (editProdModal) editProdModal.hidden = true;
    }

    if (closeEditProdBtn) closeEditProdBtn.addEventListener("click", closeEditProdModal);
    if (cancelEditProdBtn) cancelEditProdBtn.addEventListener("click", closeEditProdModal);
    if (editProdModal) {
      editProdModal.addEventListener("click", function (event) {
        if (event.target === editProdModal) closeEditProdModal();
      });
    }

    if (editProdForm) {
      editProdForm.addEventListener("submit", async function (event) {
        event.preventDefault();
        const id = document.getElementById("editProdId").value;
        try {
          const fileInput = document.getElementById("editProdImageFile");
          const file = fileInput && fileInput.files && fileInput.files[0];
          let imageUrl = (document.getElementById("editProdImageUrl").value || "").trim();
          if (file) {
            imageUrl = await compressImageFile(file);
          }

          const payload = {
            name: document.getElementById("editProdName").value.trim(),
            category: document.getElementById("editProdCategory").value,
            priceFcfa: Number(document.getElementById("editProdPriceFcfa").value) || 0,
            priceRmb: Number(document.getElementById("editProdPriceRmb").value) || 0,
            moq: document.getElementById("editProdMoq").value.trim(),
            shippingMode: document.getElementById("editProdShipping").value,
            imageUrl,
            description: document.getElementById("editProdDescription").value.trim(),
            published: document.getElementById("editProdPublished").checked,
            featured: document.getElementById("editProdFeatured").checked
          };

          if (useFirebase) {
            const readyFb = await window.BARAKA_FIREBASE_READY;
            const current = (state.products || []).find(function (p) {
              return p.id === id;
            });
            await readyFb.saveProduct(Object.assign({}, current, payload));
          } else {
            await apiFetch("/api/admin/products/" + encodeURIComponent(id), {
              method: "PUT",
              body: JSON.stringify(payload)
            });
          }
          closeEditProdModal();
          showToast("Produit " + id + " mis à jour.");
          await loadOverview();
        } catch (err) {
          showToast(err.message, true);
        }
      });
    }

    // =========================================================================
    // Gestion « Ils nous ont fait confiance » (Confiance / Clients)
    // =========================================================================
    function renderPartnersTable() {
      const tbody = document.getElementById("partnersTableBody");
      if (!tbody) return;

      tbody.innerHTML =
        (state.partners || [])
          .map(function (p) {
            const thumb = p.logoUrl
              ? '<img src="' + escapeHtml(p.logoUrl) + '" alt="" class="product-thumb-sm" />'
              : '<div class="product-thumb-sm product-thumb-empty">' + escapeHtml(p.initials || "BT") + "</div>";
            return (
              "<tr>" +
                "<td><strong>" + escapeHtml(p.id) + "</strong></td>" +
                '<td><div style="display:flex;align-items:center;gap:12px;">' + thumb + "<strong>" + escapeHtml(p.name) + "</strong></div></td>" +
                "<td>" + escapeHtml(p.sector || "") + "</td>" +
                '<td><button type="button" class="btn btn-danger btn-sm" data-delete-partner="' + escapeHtml(p.id) + '">Supprimer</button></td>' +
              "</tr>"
            );
          })
          .join("") || '<tr><td colspan="4">Aucun partenaire enregistré.</td></tr>';

      tbody.querySelectorAll("[data-delete-partner]").forEach(function (btn) {
        btn.addEventListener("click", async function () {
          const id = btn.getAttribute("data-delete-partner");
          try {
            if (useFirebase) {
              const readyFb = await window.BARAKA_FIREBASE_READY;
              await readyFb.deletePartner(id);
            } else {
              await apiFetch("/api/admin/partners/" + encodeURIComponent(id), {
                method: "DELETE"
              });
            }
            showToast("Client retiré de la section confiance.");
            await loadOverview();
          } catch (err) {
            showToast(err.message, true);
          }
        });
      });
    }

    const createPartnerForm = document.getElementById("createPartnerForm");
    if (createPartnerForm) {
      createPartnerForm.addEventListener("submit", async function (event) {
        event.preventDefault();
        try {
          const fileInput = document.getElementById("partnerLogoFile");
          const file = fileInput && fileInput.files && fileInput.files[0];
          let logoUrl = (document.getElementById("partnerLogoUrl").value || "").trim();
          if (file) {
            logoUrl = await compressImageFile(file);
          }

          const name = (document.getElementById("partnerName").value || "").trim();
          const sector = (document.getElementById("partnerSector").value || "").trim() || "Importateur Chine–Sénégal";
          const words = name.split(/\s+/).filter(Boolean);
          const initials =
            words.length >= 2 ? (words[0][0] + words[1][0]).toUpperCase() : name.slice(0, 2).toUpperCase();

          if (useFirebase) {
            const readyFb = await window.BARAKA_FIREBASE_READY;
            await readyFb.savePartner({ name, sector, logoUrl, initials });
          } else {
            await apiFetch("/api/admin/partners", {
              method: "POST",
              body: JSON.stringify({ name, sector, logoUrl })
            });
          }
          createPartnerForm.reset();
          showToast("Entreprise ajoutée dans « Ils nous ont fait confiance » !");
          await loadOverview();
        } catch (err) {
          showToast(err.message, true);
        }
      });
    }

    // Reprise automatique de session
    if (useFirebase && window.BARAKA_FIREBASE_READY) {
      window.BARAKA_FIREBASE_READY.then(function (readyFb) {
        return readyFb ? readyFb.getCurrentAdmin() : null;
      }).then(function (user) {
        if (user) {
          document.getElementById("adminEmailDisplay").textContent = user.email || "";
          switchToDashboard();
          loadOverview().catch(function () {
            switchToLogin();
          });
        }
      });
    } else if (getToken()) {
      switchToDashboard();
      loadOverview().catch(function () {
        switchToLogin();
      });
    }
  });
})();

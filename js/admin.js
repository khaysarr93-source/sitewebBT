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
        const [shipments, inquiries, settings] = await Promise.all([
          readyFb.listShipments(),
          readyFb.listInquiries(),
          readyFb.getSettings()
        ]);
        state.shipments = shipments || [];
        state.inquiries = inquiries || [];
        state.settings = settings || null;
      } else {
        const data = await apiFetch("/api/admin/overview");
        state.shipments = data.shipments || [];
        state.inquiries = data.inquiries || [];
        state.settings = data.settings || null;
      }
      renderOverview();
      renderShipmentsTable();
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
      const payload = {
        code: (document.getElementById("newCode").value || "").trim().toUpperCase(),
        client: (document.getElementById("newClient").value || "").trim(),
        clientPhone: (document.getElementById("newPhone").value || "").trim() || "221789235126",
        origin: document.getElementById("newOrigin").value,
        mode: document.getElementById("newMode").value,
        weightOrVolume: (document.getElementById("newWeight").value || "").trim() || "À peser",
        eta: (document.getElementById("newEta").value || "").trim() || "En cours de planification"
      };
      try {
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
        const payload = {
          client: document.getElementById("editClient").value.trim(),
          clientPhone: document.getElementById("editPhone").value.trim(),
          origin: document.getElementById("editOrigin").value.trim(),
          mode: document.getElementById("editMode").value.trim(),
          weightOrVolume: document.getElementById("editWeight").value.trim(),
          eta: document.getElementById("editEta").value.trim(),
          currentStepIndex: stepIdx,
          status: document.getElementById("editStatus").value.trim(),
          stepDetail
        };

        try {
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

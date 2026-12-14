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

    if (!loginSection || !dashboardSection) return;

    const fb = window.BARAKA_FIREBASE;
    const useFirebase = Boolean(fb && (fb.isCloudHosted || fb.isHostedOnFirebase));

    let state = {
      currentUser: null,
      shipments: [],
      inquiries: [],
      products: [],
      partners: [],
      roles: [],
      users: [],
      settings: null
    };

    function getPermLabels() {
      return (
        (window.BARAKA_CONFIG && window.BARAKA_CONFIG.permissionLabels) || {
          overview: "Vue d'ensemble",
          shipments: "Gestion des colis",
          products: "Catalogue Produits",
          partners: "Confiance / Clients",
          inquiries: "Demandes clients",
          cms: "Contenu du site",
          settings: "Paramètres & Tarifs",
          users: "Utilisateurs & Rôles"
        }
      );
    }

    function hasPerm(perm) {
      if (!state.currentUser) return false;
      if (
        String(state.currentUser.email || "").toLowerCase() === "ngouyefama17@gmail.com" ||
        state.currentUser.roleId === "super_admin"
      ) {
        return true;
      }
      return Array.isArray(state.currentUser.permissions) && state.currentUser.permissions.includes(perm);
    }

    function applyRolePermissionsUI() {
      const badge = document.getElementById("adminRoleBadge");
      const emailDisplay = document.getElementById("adminEmailDisplay");
      if (state.currentUser && emailDisplay) {
        emailDisplay.textContent = state.currentUser.email || "";
      }
      if (badge && state.currentUser) {
        badge.textContent =
          state.currentUser.roleId === "super_admin"
            ? "Super Admin • Accès complet"
            : (state.currentUser.roleName || "Équipe") + " • Accès ciblé";
      }

      const publicSettingsCard = document.getElementById("publicSettingsCard");
      if (publicSettingsCard) {
        publicSettingsCard.hidden = !hasPerm("settings");
      }

      let activeTabStillVisible = false;
      let firstVisibleTab = null;
      document.querySelectorAll("[data-admin-tab]").forEach(function (btn) {
        const tab = btn.getAttribute("data-admin-tab");
        const allowed = tab === "settings" ? true : hasPerm(tab);
        btn.hidden = !allowed;
        if (allowed && !firstVisibleTab) firstVisibleTab = btn;
        if (allowed && btn.classList.contains("active")) activeTabStillVisible = true;
      });

      if (!activeTabStillVisible && firstVisibleTab) {
        firstVisibleTab.click();
      }
    }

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

    function getEffectiveCms() {
      const defaults = (window.BARAKA_CONFIG && window.BARAKA_CONFIG.defaultCms) || {};
      const current = (state.settings && state.settings.cms) || {};
      return {
        identity: Object.assign({}, defaults.identity || {}, current.identity || {}),
        socials: Array.isArray(current.socials) ? current.socials : defaults.socials || [],
        delays: Object.assign({}, defaults.delays || {}, current.delays || {}),
        home: Object.assign({}, defaults.home || {}, current.home || {}),
        about: Object.assign({}, defaults.about || {}, current.about || {}),
        services: Array.isArray(current.services) ? current.services : defaults.services || [],
        testimonials: Array.isArray(current.testimonials) ? current.testimonials : defaults.testimonials || []
      };
    }

    async function saveSettingsPayload(partial) {
      const s = state.settings || {};
      const existingCms = getEffectiveCms();
      const nextCms = partial.cms
        ? {
            identity: Object.assign({}, existingCms.identity, partial.cms.identity || {}),
            socials: Array.isArray(partial.cms.socials) ? partial.cms.socials : existingCms.socials,
            delays: Object.assign({}, existingCms.delays, partial.cms.delays || {}),
            home: Object.assign({}, existingCms.home, partial.cms.home || {}),
            about: Object.assign({}, existingCms.about, partial.cms.about || {}),
            services: Array.isArray(partial.cms.services) ? partial.cms.services : existingCms.services,
            testimonials: Array.isArray(partial.cms.testimonials)
              ? partial.cms.testimonials
              : existingCms.testimonials
          }
        : existingCms;

      const payload = {
        foundedYear: partial.foundedYear || s.foundedYear || "2024",
        rmbRateFcfa: Number(partial.rmbRateFcfa ?? s.rmbRateFcfa ?? 90),
        rates: partial.rates || s.rates || {
          express: 11500,
          aerien: 8500,
          aerienSpecialSurcharge: 1500,
          maritime: 240000
        },
        cms: nextCms
      };

      if (useFirebase) {
        const readyFb = await window.BARAKA_FIREBASE_READY;
        await readyFb.saveSettings(payload);
      } else {
        await apiFetch("/api/admin/settings", {
          method: "PUT",
          body: JSON.stringify(payload)
        });
      }
      return payload;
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

      const cms = getEffectiveCms();
      const dExp = document.getElementById("setDelayExpress");
      const dAer = document.getElementById("setDelayAerien");
      const dMar = document.getElementById("setDelayMaritime");
      if (dExp) dExp.value = cms.delays.express || "3 à 5 jours ouvrés";
      if (dAer) dAer.value = cms.delays.aerien || "7 à 10 jours ouvrés";
      if (dMar) dMar.value = cms.delays.maritime || "35 à 45 jours";
    }

    function renderCmsServicesEditor(services) {
      const box = document.getElementById("cmsServicesContainer");
      if (!box) return;
      box.innerHTML = services
        .map(function (srv, idx) {
          return (
            '<div class="order-item-card" data-cms-srv-idx="' + idx + '">' +
              '<div class="order-item-head">' +
                "<strong>Service #" + (idx + 1) + "</strong>" +
                '<button type="button" class="btn btn-danger btn-sm" data-del-srv="' + idx + '">Supprimer</button>' +
              "</div>" +
              '<div class="form-grid">' +
                '<div class="form-row-2">' +
                  '<div class="field"><label>Badge / Tag</label><input type="text" data-srv-field="tag" value="' + escapeHtml(srv.tag || "") + '" /></div>' +
                  '<div class="field"><label>Titre</label><input type="text" data-srv-field="title" value="' + escapeHtml(srv.title || "") + '" /></div>' +
                "</div>" +
                '<div class="field"><label>Résumé</label><textarea rows="2" data-srv-field="summary">' + escapeHtml(srv.summary || "") + "</textarea></div>" +
                '<div class="field"><label>Points clés (un par ligne)</label><textarea rows="3" data-srv-field="bullets">' + escapeHtml((srv.bullets || []).join("\n")) + "</textarea></div>" +
                '<div class="field"><label>Message WhatsApp pré-rempli</label><input type="text" data-srv-field="waMessage" value="' + escapeHtml(srv.waMessage || "") + '" /></div>' +
              "</div>" +
            "</div>"
          );
        })
        .join("");

      box.querySelectorAll("[data-del-srv]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          const idx = parseInt(btn.getAttribute("data-del-srv"), 10);
          const cms = getEffectiveCms();
          cms.services.splice(idx, 1);
          renderCmsServicesEditor(cms.services);
        });
      });
    }

    function renderCmsSocialsEditor(socials) {
      const box = document.getElementById("cmsSocialsContainer");
      if (!box) return;
      const platforms = [
        { value: "facebook", label: "Facebook" },
        { value: "instagram", label: "Instagram" },
        { value: "tiktok", label: "TikTok" },
        { value: "youtube", label: "YouTube" },
        { value: "linkedin", label: "LinkedIn" },
        { value: "x", label: "X / Twitter" },
        { value: "autre", label: "Autre" }
      ];
      box.innerHTML =
        (socials || [])
          .map(function (soc, idx) {
            const optsHtml = platforms
              .map(function (p) {
                const selected = (soc.platform || "autre") === p.value ? " selected" : "";
                return '<option value="' + p.value + '"' + selected + ">" + escapeHtml(p.label) + "</option>";
              })
              .join("");
            return (
              '<div class="order-item-card" data-soc-idx="' + idx + '">' +
                '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:10px;">' +
                  '<strong>Réseau #' + (idx + 1) + " — " + escapeHtml(soc.name || "Réseau") + "</strong>" +
                  '<button type="button" class="btn btn-danger btn-sm" data-del-soc="' + idx + '">Supprimer</button>' +
                "</div>" +
                '<div class="form-row-3">' +
                  '<div class="field"><label>Plateforme</label><select data-soc-field="platform">' + optsHtml + "</select></div>" +
                  '<div class="field"><label>Nom affiché</label><input type="text" data-soc-field="name" value="' + escapeHtml(soc.name || "") + '" /></div>' +
                  '<div class="field"><label>URL complète</label><input type="url" data-soc-field="url" value="' + escapeHtml(soc.url || "") + '" /></div>' +
                "</div>" +
              "</div>"
            );
          })
          .join("") || "<p>Aucun réseau social enregistré.</p>";

      box.querySelectorAll("[data-del-soc]").forEach(function (btn) {
        btn.addEventListener("click", async function () {
          const idx = parseInt(btn.getAttribute("data-del-soc"), 10);
          const cms = getEffectiveCms();
          cms.socials.splice(idx, 1);
          try {
            await saveSettingsPayload({ cms: { socials: cms.socials } });
            showToast("Réseau social supprimé.");
            await loadOverview();
          } catch (err) {
            showToast(err.message, true);
          }
        });
      });
    }

    function renderCmsTestimonialsEditor(testimonials) {
      const box = document.getElementById("cmsTestimonialsContainer");
      if (!box) return;
      box.innerHTML =
        testimonials
          .map(function (t, idx) {
            return (
              '<div class="order-item-card" style="display:flex;justify-content:space-between;align-items:flex-start;gap:14px;">' +
                "<div>" +
                  "<strong>" + escapeHtml(t.name) + "</strong> — <small>" + escapeHtml(t.role || "") + "</small>" +
                  '<p style="margin:6px 0 0;font-size:0.9rem;">' + escapeHtml(t.quote) + "</p>" +
                "</div>" +
                '<button type="button" class="btn btn-danger btn-sm" data-del-tst="' + idx + '">Supprimer</button>' +
              "</div>"
            );
          })
          .join("") || "<p>Aucun témoignage enregistré.</p>";

      box.querySelectorAll("[data-del-tst]").forEach(function (btn) {
        btn.addEventListener("click", async function () {
          const idx = parseInt(btn.getAttribute("data-del-tst"), 10);
          const cms = getEffectiveCms();
          cms.testimonials.splice(idx, 1);
          try {
            await saveSettingsPayload({ cms: { testimonials: cms.testimonials } });
            showToast("Témoignage supprimé.");
            await loadOverview();
          } catch (err) {
            showToast(err.message, true);
          }
        });
      });
    }

    function populateCmsForms() {
      const cms = getEffectiveCms();
      if (!document.getElementById("cmsCompanyName")) return;

      document.getElementById("cmsCompanyName").value = cms.identity.companyName || "";
      document.getElementById("cmsHours").value = cms.identity.hours || "";
      document.getElementById("cmsTagline").value = cms.identity.tagline || "";
      document.getElementById("cmsOfficeAddress").value = cms.identity.officeAddress || "";
      document.getElementById("cmsWarehouseAddress").value = cms.identity.warehouseAddress || "";
      document.getElementById("cmsPhone1").value = cms.identity.phone1 || "";
      document.getElementById("cmsWa1").value = cms.identity.whatsappPrimary || "";
      document.getElementById("cmsPhone2").value = cms.identity.phone2 || "";
      document.getElementById("cmsEmail").value = cms.identity.email || "";
      const nineaEl = document.getElementById("cmsNinea");
      if (nineaEl) {
        nineaEl.value = cms.identity.ninea || "";
      }
      document.getElementById("cmsLogoUrl").value = cms.identity.logoUrl || "";
      document.getElementById("cmsPrimaryColor").value = cms.identity.primaryColor || "#0F6B4B";
      document.getElementById("cmsAccentColor").value = cms.identity.accentColor || "#D4A017";
      const showClockEl = document.getElementById("cmsShowClock");
      if (showClockEl) {
        showClockEl.value = cms.identity.showClock === false ? "false" : "true";
      }
      const clockTzEl = document.getElementById("cmsClockTimezone");
      if (clockTzEl) {
        clockTzEl.value = cms.identity.clockTimezone || "local";
      }

      document.getElementById("cmsHeroEyebrow").value = cms.home.heroEyebrow || "";
      document.getElementById("cmsHeroTitle").value = cms.home.heroTitle || "";
      document.getElementById("cmsHeroLead").value = cms.home.heroLead || "";
      document.getElementById("cmsHeroImageUrl").value = cms.home.heroImageUrl || "";
      document.getElementById("cmsAboutTitle").value = cms.home.aboutTitle || "";
      document.getElementById("cmsAboutText1").value = cms.home.aboutText1 || "";
      document.getElementById("cmsAboutText2").value = cms.home.aboutText2 || "";
      document.getElementById("cmsWarehouseImageUrl").value = cms.home.warehouseImageUrl || "";
      document.getElementById("cmsCtaTitle").value = cms.home.ctaTitle || "";
      document.getElementById("cmsCtaText").value = cms.home.ctaText || "";

      document.getElementById("cmsStoryTitle").value = cms.about.storyTitle || "";
      document.getElementById("cmsStoryP1").value = cms.about.storyP1 || "";
      document.getElementById("cmsStoryP2").value = cms.about.storyP2 || "";
      document.getElementById("cmsMission").value = cms.about.mission || "";
      document.getElementById("cmsVision").value = cms.about.vision || "";

      const commitBox = document.getElementById("cmsCommitmentsEditor");
      if (commitBox) {
        commitBox.innerHTML = (cms.about.commitments || [])
          .map(function (c, i) {
            return (
              '<div class="form-row-2" data-commit-idx="' + i + '">' +
                '<div class="field"><label>Engagement ' + (i + 1) + ' — Titre</label><input type="text" data-commit-title value="' + escapeHtml(c.title || "") + '" /></div>' +
                '<div class="field"><label>Engagement ' + (i + 1) + ' — Texte</label><input type="text" data-commit-text value="' + escapeHtml(c.text || "") + '" /></div>' +
              "</div>"
            );
          })
          .join("");
      }

      renderCmsSocialsEditor(cms.socials || []);
      renderCmsServicesEditor(cms.services || []);
      renderCmsTestimonialsEditor(cms.testimonials || []);
    }

    async function loadOverview() {
      if (useFirebase) {
        const readyFb = await window.BARAKA_FIREBASE_READY;
        if (hasPerm("settings") || hasPerm("cms")) {
          await readyFb.seedInitialDataIfEmpty().catch(function () {});
        }
        const [shipments, inquiries, products, partners, settings, roles, users] = await Promise.all([
          hasPerm("overview") || hasPerm("shipments") ? readyFb.listShipments() : Promise.resolve([]),
          hasPerm("overview") || hasPerm("inquiries") ? readyFb.listInquiries() : Promise.resolve([]),
          hasPerm("overview") || hasPerm("products") ? readyFb.listProducts(false) : Promise.resolve([]),
          hasPerm("overview") || hasPerm("partners") ? readyFb.listPartners() : Promise.resolve([]),
          readyFb.getSettings(),
          readyFb.listRoles(),
          hasPerm("users") ? readyFb.listUsers() : Promise.resolve([])
        ]);
        state.shipments = shipments || [];
        state.inquiries = inquiries || [];
        state.products = products || [];
        state.partners = partners || [];
        state.settings = settings || null;
        state.roles = roles || [];
        state.users = users || [];
      } else {
        const data = await apiFetch("/api/admin/overview");
        if (data.currentUser) {
          state.currentUser = data.currentUser;
        }
        state.shipments = data.shipments || [];
        state.inquiries = data.inquiries || [];
        state.products = data.products || [];
        state.partners = data.partners || [];
        state.settings = data.settings || null;
        state.roles = data.roles || [];
        state.users = data.users || [];
      }
      applyRolePermissionsUI();
      renderOverview();
      renderShipmentsTable();
      renderProductsTable();
      renderPartnersTable();
      renderInquiriesTable();
      populateSettingsForm();
      populateCmsForms();
      renderUsersAndRoles();
    }

    loginForm.addEventListener("submit", async function (event) {
      event.preventDefault();
      loginError.hidden = true;
      const email = (document.getElementById("adminEmail").value || "").trim();
      const password = document.getElementById("adminPassword").value || "";
      try {
        if (useFirebase) {
          const readyFb = await window.BARAKA_FIREBASE_READY;
          const userProfile = await readyFb.signInAdmin(email, password);
          state.currentUser = userProfile;
          document.getElementById("adminEmailDisplay").textContent = userProfile.email || email;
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
          state.currentUser = data.user || {
            email: data.email || email,
            name: data.name || "",
            roleId: data.role || "super_admin",
            roleName: data.roleName || "Super Administrateur",
            permissions: data.permissions || []
          };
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
      state.currentUser = null;
      const emailDisplay = document.getElementById("adminEmailDisplay");
      if (emailDisplay) emailDisplay.textContent = "—";
      loginForm.reset();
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
      try {
        await saveSettingsPayload({
          foundedYear: document.getElementById("setFoundedYear").value.trim(),
          rmbRateFcfa: Number(document.getElementById("setRmbRate").value),
          rates: {
            express: Number(document.getElementById("setExpress").value),
            aerien: Number(document.getElementById("setAerien").value),
            aerienSpecialSurcharge: Number(document.getElementById("setSpecial").value),
            maritime: Number(document.getElementById("setMaritime").value)
          },
          cms: {
            delays: {
              express: document.getElementById("setDelayExpress").value.trim(),
              aerien: document.getElementById("setDelayAerien").value.trim(),
              maritime: document.getElementById("setDelayMaritime").value.trim()
            }
          }
        });
        showToast("Paramètres et tarifs enregistrés avec succès.");
        await loadOverview();
      } catch (err) {
        showToast(err.message, true);
      }
    });

    // Gestionnaires CMS (Contenu du site complet)
    const resetColorsBtn = document.getElementById("resetColorsBtn");
    if (resetColorsBtn) {
      resetColorsBtn.addEventListener("click", function () {
        document.getElementById("cmsPrimaryColor").value = "#0F6B4B";
        document.getElementById("cmsAccentColor").value = "#D4A017";
      });
    }

    const cmsIdentityForm = document.getElementById("cmsIdentityForm");
    if (cmsIdentityForm) {
      cmsIdentityForm.addEventListener("submit", async function (event) {
        event.preventDefault();
        try {
          const fileInput = document.getElementById("cmsLogoFile");
          const file = fileInput && fileInput.files && fileInput.files[0];
          let logoUrl = document.getElementById("cmsLogoUrl").value.trim();
          if (file) logoUrl = await compressImageFile(file, "logo");

          await saveSettingsPayload({
            cms: {
              identity: {
                companyName: document.getElementById("cmsCompanyName").value.trim(),
                hours: document.getElementById("cmsHours").value.trim(),
                tagline: document.getElementById("cmsTagline").value.trim(),
                officeAddress: document.getElementById("cmsOfficeAddress").value.trim(),
                warehouseAddress: document.getElementById("cmsWarehouseAddress").value.trim(),
                phone1: document.getElementById("cmsPhone1").value.trim(),
                whatsappPrimary: document.getElementById("cmsWa1").value.replace(/\D+/g, ""),
                phone2: document.getElementById("cmsPhone2").value.trim(),
                email: document.getElementById("cmsEmail").value.trim(),
                ninea: (document.getElementById("cmsNinea")?.value || "").trim(),
                logoUrl,
                primaryColor: document.getElementById("cmsPrimaryColor").value,
                accentColor: document.getElementById("cmsAccentColor").value,
                showClock: (document.getElementById("cmsShowClock")?.value || "true") !== "false",
                clockTimezone: document.getElementById("cmsClockTimezone")?.value || "local"
              }
            }
          });
          if (fileInput) clearFileUploadFeedback(fileInput);
          showToast("Identité, coordonnées et couleurs mises à jour sur tout le site.");
          await loadOverview();
        } catch (err) {
          showToast(err.message, true);
        }
      });
    }

    const cmsHomeForm = document.getElementById("cmsHomeForm");
    if (cmsHomeForm) {
      cmsHomeForm.addEventListener("submit", async function (event) {
        event.preventDefault();
        try {
          const heroInput = document.getElementById("cmsHeroImageFile");
          const heroFile = heroInput && heroInput.files && heroInput.files[0];
          let heroImageUrl = document.getElementById("cmsHeroImageUrl").value.trim();
          if (heroFile) heroImageUrl = await compressImageFile(heroFile, "banner");

          const whInput = document.getElementById("cmsWarehouseImageFile");
          const whFile = whInput && whInput.files && whInput.files[0];
          let warehouseImageUrl = document.getElementById("cmsWarehouseImageUrl").value.trim();
          if (whFile) warehouseImageUrl = await compressImageFile(whFile, "banner");

          await saveSettingsPayload({
            cms: {
              home: {
                heroEyebrow: document.getElementById("cmsHeroEyebrow").value.trim(),
                heroTitle: document.getElementById("cmsHeroTitle").value.trim(),
                heroLead: document.getElementById("cmsHeroLead").value.trim(),
                heroImageUrl,
                aboutTitle: document.getElementById("cmsAboutTitle").value.trim(),
                aboutText1: document.getElementById("cmsAboutText1").value.trim(),
                aboutText2: document.getElementById("cmsAboutText2").value.trim(),
                warehouseImageUrl,
                ctaTitle: document.getElementById("cmsCtaTitle").value.trim(),
                ctaText: document.getElementById("cmsCtaText").value.trim()
              }
            }
          });
          if (heroInput) clearFileUploadFeedback(heroInput);
          if (whInput) clearFileUploadFeedback(whInput);
          showToast("Page d'accueil mise à jour avec succès.");
          await loadOverview();
        } catch (err) {
          showToast(err.message, true);
        }
      });
    }

    const cmsAboutForm = document.getElementById("cmsAboutForm");
    if (cmsAboutForm) {
      cmsAboutForm.addEventListener("submit", async function (event) {
        event.preventDefault();
        try {
          const commitments = Array.from(document.querySelectorAll("[data-commit-idx]")).map(function (row) {
            return {
              title: row.querySelector("[data-commit-title]").value.trim(),
              text: row.querySelector("[data-commit-text]").value.trim()
            };
          });

          await saveSettingsPayload({
            cms: {
              about: {
                storyTitle: document.getElementById("cmsStoryTitle").value.trim(),
                storyP1: document.getElementById("cmsStoryP1").value.trim(),
                storyP2: document.getElementById("cmsStoryP2").value.trim(),
                mission: document.getElementById("cmsMission").value.trim(),
                vision: document.getElementById("cmsVision").value.trim(),
                commitments
              }
            }
          });
          showToast("Page À propos mise à jour avec succès.");
          await loadOverview();
        } catch (err) {
          showToast(err.message, true);
        }
      });
    }

    const addCmsServiceBtn = document.getElementById("addCmsServiceBtn");
    if (addCmsServiceBtn) {
      addCmsServiceBtn.addEventListener("click", function () {
        const cms = getEffectiveCms();
        const nextNum = cms.services.length + 1;
        cms.services.push({
          id: "SRV-" + String(nextNum).padStart(2, "0"),
          tag: "Service " + String(nextNum).padStart(2, "0"),
          title: "Nouveau service",
          summary: "Description du service...",
          bullets: ["Point clé 1", "Point clé 2"],
          waMessage: "Bonjour BARAKA TRANSIT, je souhaite obtenir un devis."
        });
        renderCmsServicesEditor(cms.services);
      });
    }

    const saveCmsServicesBtn = document.getElementById("saveCmsServicesBtn");
    if (saveCmsServicesBtn) {
      saveCmsServicesBtn.addEventListener("click", async function () {
        try {
          const services = Array.from(document.querySelectorAll("[data-cms-srv-idx]")).map(function (card, i) {
            const bulletsRaw = card.querySelector("[data-srv-field='bullets']").value || "";
            return {
              id: "SRV-" + String(i + 1).padStart(2, "0"),
              tag: card.querySelector("[data-srv-field='tag']").value.trim(),
              title: card.querySelector("[data-srv-field='title']").value.trim(),
              summary: card.querySelector("[data-srv-field='summary']").value.trim(),
              bullets: bulletsRaw
                .split(/\r?\n/)
                .map(function (line) {
                  return line.trim();
                })
                .filter(Boolean),
              waMessage: card.querySelector("[data-srv-field='waMessage']").value.trim()
            };
          });
          await saveSettingsPayload({ cms: { services } });
          showToast("Liste des services mise à jour sur le site.");
          await loadOverview();
        } catch (err) {
          showToast(err.message, true);
        }
      });
    }

    const saveCmsSocialsBtn = document.getElementById("saveCmsSocialsBtn");
    if (saveCmsSocialsBtn) {
      saveCmsSocialsBtn.addEventListener("click", async function () {
        try {
          const cards = Array.from(document.querySelectorAll("#cmsSocialsContainer [data-soc-idx]"));
          const socials = [];
          for (let i = 0; i < cards.length; i++) {
            const card = cards[i];
            const platform = card.querySelector("[data-soc-field='platform']").value || "autre";
            const name = card.querySelector("[data-soc-field='name']").value.trim() || platform;
            const url = card.querySelector("[data-soc-field='url']").value.trim();
            if (!url) continue;
            if (!/^https?:\/\//i.test(url)) {
              throw new Error("Chaque URL de réseau social doit commencer par http:// ou https://.");
            }
            socials.push({
              id: "SOC-" + String(i + 1).padStart(2, "0"),
              platform,
              name,
              url
            });
          }
          await saveSettingsPayload({ cms: { socials } });
          showToast("Réseaux sociaux mis à jour sur tout le site.");
          await loadOverview();
        } catch (err) {
          showToast(err.message, true);
        }
      });
    }

    const addSocialForm = document.getElementById("addSocialForm");
    if (addSocialForm) {
      addSocialForm.addEventListener("submit", async function (event) {
        event.preventDefault();
        try {
          const platform = document.getElementById("newSocialPlatform").value || "autre";
          const name = document.getElementById("newSocialName").value.trim();
          const url = document.getElementById("newSocialUrl").value.trim();
          if (!name || !/^https?:\/\//i.test(url)) {
            throw new Error("Renseignez un nom et une URL valide commençant par https:// ou http://.");
          }
          const cms = getEffectiveCms();
          cms.socials.push({
            id: "SOC-" + String(Date.now()).slice(-5),
            platform,
            name,
            url
          });
          await saveSettingsPayload({ cms: { socials: cms.socials } });
          addSocialForm.reset();
          showToast("Nouveau réseau social ajouté sur le site !");
          await loadOverview();
        } catch (err) {
          showToast(err.message, true);
        }
      });
    }

    const addTstForm = document.getElementById("addTestimonialForm");
    if (addTstForm) {
      addTstForm.addEventListener("submit", async function (event) {
        event.preventDefault();
        try {
          const cms = getEffectiveCms();
          cms.testimonials.unshift({
            id: "TST-" + String(Date.now()).slice(-4),
            name: document.getElementById("tstName").value.trim(),
            role: document.getElementById("tstRole").value.trim() || "Client BARAKA TRANSIT • Dakar",
            quote: document.getElementById("tstQuote").value.trim(),
            rating: 5
          });
          await saveSettingsPayload({ cms: { testimonials: cms.testimonials } });
          addTstForm.reset();
          showToast("Témoignage ajouté sur la page d'accueil !");
          await loadOverview();
        } catch (err) {
          showToast(err.message, true);
        }
      });
    }

    const changePasswordForm = document.getElementById("changePasswordForm");
    if (changePasswordForm) {
      changePasswordForm.addEventListener("submit", async function (event) {
        event.preventDefault();
        const currentPassword = document.getElementById("currentPassword").value || "";
        const newPassword = document.getElementById("newPassword").value || "";
        const confirmNewPassword = document.getElementById("confirmNewPassword").value || "";

        if (newPassword.length < 6) {
          showToast("Le nouveau mot de passe doit contenir au moins 6 caractères.", true);
          return;
        }
        if (newPassword !== confirmNewPassword) {
          showToast("La confirmation du nouveau mot de passe ne correspond pas.", true);
          return;
        }

        try {
          if (useFirebase) {
            const readyFb = await window.BARAKA_FIREBASE_READY;
            await readyFb.changeAdminPassword(currentPassword, newPassword);
          } else {
            await apiFetch("/api/admin/change-password", {
              method: "POST",
              body: JSON.stringify({ currentPassword, newPassword })
            });
          }
          changePasswordForm.reset();
          showToast("Mot de passe Super Admin modifié avec succès.");
        } catch (err) {
          showToast(err.message, true);
        }
      });
    }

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
      const cmsId = (getEffectiveCms().identity) || {};
      const amountVal = Number(s.amountFcfa) || 0;
      const amountStr = amountVal > 0 ? fmtMoney.format(amountVal) + " FCFA" : "À confirmer selon devis";
      const payStatus = s.paymentStatus || "À régler au retrait";

      receiptPrintArea.innerHTML =
        '<div class="receipt-sheet">' +
          '<div class="receipt-head">' +
            '<div style="display:flex;align-items:center;gap:14px;">' +
              '<img src="' + escapeHtml(cmsId.logoUrl || "./assets/images/logo.svg") + '" alt="BARAKA TRANSIT" style="height:48px;width:auto;" />' +
              '<div style="font-size:0.84rem;color:var(--muted);">' +
                "<div><strong>Bureau :</strong> " + escapeHtml(cmsId.officeAddress || "Ouest Foire, Dakar") + "</div>" +
                "<div><strong>Dépôt :</strong> " + escapeHtml(cmsId.warehouseAddress || "Parcelles Assainies Unité 17, Dakar") + "</div>" +
                "<div><strong>Tél :</strong> " + escapeHtml(cmsId.phone1 || "78 923 51 26") + " / " + escapeHtml(cmsId.phone2 || "70 116 66 89") + " • " + escapeHtml(cmsId.email || "contact@barakatransit.com") + "</div>" +
                (cmsId.ninea ? "<div><strong>NINEA / RCCM :</strong> " + escapeHtml(cmsId.ninea) + "</div>" : "") +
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
    // Compression adaptative automatique des images & gestion des produits
    // =========================================================================
    const IMAGE_PRESETS = {
      logo: { maxDim: 480, maxBytes: 120 * 1024, preserveAlpha: true },
      banner: { maxDim: 1100, maxBytes: 240 * 1024, preserveAlpha: false },
      product: { maxDim: 960, maxBytes: 220 * 1024, preserveAlpha: false }
    };

    const compressedImageCache = typeof WeakMap !== "undefined" ? new WeakMap() : null;
    const compressedMetaCache = typeof WeakMap !== "undefined" ? new WeakMap() : null;

    let supportsWebpCache = null;
    function browserSupportsWebp() {
      if (supportsWebpCache !== null) return supportsWebpCache;
      try {
        const c = document.createElement("canvas");
        c.width = 2;
        c.height = 2;
        supportsWebpCache = c.toDataURL("image/webp", 0.8).indexOf("data:image/webp") === 0;
      } catch {
        supportsWebpCache = false;
      }
      return supportsWebpCache;
    }

    function formatFileSize(bytes) {
      const b = Number(bytes) || 0;
      if (b < 1024) return b + " o";
      if (b < 1024 * 1024) return Math.round(b / 1024) + " Ko";
      return (b / (1024 * 1024)).toFixed(1).replace(".", ",") + " Mo";
    }

    function clearFileUploadFeedback(inputEl) {
      if (!inputEl) return;
      inputEl.value = "";
      const note = inputEl.parentElement && inputEl.parentElement.querySelector(".upload-compress-info");
      if (note) note.remove();
    }

    function clearFormUploadNotes(formEl) {
      if (!formEl) return;
      formEl.querySelectorAll(".upload-compress-info").forEach(function (n) {
        n.remove();
      });
    }

    function readFileAsDataUrl(file) {
      return new Promise(function (resolve, reject) {
        const reader = new FileReader();
        reader.onerror = function () {
          reject(new Error("Impossible de lire le fichier image."));
        };
        reader.onload = function (evt) {
          resolve(evt.target.result);
        };
        reader.readAsDataURL(file);
      });
    }

    function loadImageElement(file) {
      return new Promise(function (resolve, reject) {
        const hasObjectUrl = typeof URL !== "undefined" && typeof URL.createObjectURL === "function";
        const src = hasObjectUrl ? URL.createObjectURL(file) : null;
        const img = new Image();

        function cleanup() {
          if (src) {
            try {
              URL.revokeObjectURL(src);
            } catch {
              // Ignorer
            }
          }
        }

        img.onerror = function () {
          cleanup();
          reject(new Error("Format d'image non pris en charge."));
        };
        img.onload = function () {
          cleanup();
          resolve(img);
        };

        if (src) {
          img.src = src;
        } else {
          readFileAsDataUrl(file)
            .then(function (dataUrl) {
              img.src = dataUrl;
            })
            .catch(reject);
        }
      });
    }

    async function compressImageFile(file, presetName) {
      if (!file) return "";
      const presetKey = IMAGE_PRESETS[presetName] ? presetName : "product";
      const cfgPreset = IMAGE_PRESETS[presetKey];

      if (compressedImageCache && compressedImageCache.has(file)) {
        const cached = compressedImageCache.get(file);
        if (cached && cached.presetKey === presetKey) {
          return cached.dataUrl;
        }
      }

      if (file.type === "image/svg+xml" && file.size <= cfgPreset.maxBytes) {
        const svgUrl = await readFileAsDataUrl(file);
        if (compressedImageCache) {
          compressedImageCache.set(file, { presetKey, dataUrl: svgUrl });
        }
        if (compressedMetaCache) {
          compressedMetaCache.set(file, {
            originalSize: file.size,
            finalSize: svgUrl.length,
            width: "SVG",
            height: "",
            format: "SVG"
          });
        }
        return svgUrl;
      }

      const img = await loadImageElement(file);
      let w = img.naturalWidth || img.width || 1;
      let h = img.naturalHeight || img.height || 1;
      if (w > cfgPreset.maxDim || h > cfgPreset.maxDim) {
        if (w >= h) {
          h = Math.max(1, Math.round((h * cfgPreset.maxDim) / w));
          w = cfgPreset.maxDim;
        } else {
          w = Math.max(1, Math.round((w * cfgPreset.maxDim) / h));
          h = cfgPreset.maxDim;
        }
      }

      const useWebp = browserSupportsWebp();
      const mimeType = useWebp ? "image/webp" : "image/jpeg";
      const qualities = [0.82, 0.72, 0.62, 0.52, 0.42];
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");

      let bestDataUrl = "";
      let finalW = w;
      let finalH = h;

      for (let round = 0; round < 5; round++) {
        canvas.width = finalW;
        canvas.height = finalH;
        if (!useWebp || !cfgPreset.preserveAlpha) {
          ctx.fillStyle = "#FFFFFF";
          ctx.fillRect(0, 0, finalW, finalH);
        } else {
          ctx.clearRect(0, 0, finalW, finalH);
        }
        ctx.drawImage(img, 0, 0, finalW, finalH);

        for (let q = 0; q < qualities.length; q++) {
          bestDataUrl = canvas.toDataURL(mimeType, qualities[q]);
          if (bestDataUrl.length <= cfgPreset.maxBytes) {
            break;
          }
        }
        if (bestDataUrl.length <= cfgPreset.maxBytes || Math.max(finalW, finalH) <= 260) {
          break;
        }
        finalW = Math.max(200, Math.round(finalW * 0.78));
        finalH = Math.max(200, Math.round(finalH * 0.78));
      }

      if (compressedImageCache) {
        compressedImageCache.set(file, { presetKey, dataUrl: bestDataUrl });
      }
      if (compressedMetaCache) {
        compressedMetaCache.set(file, {
          originalSize: file.size,
          finalSize: Math.round((bestDataUrl.length * 3) / 4),
          width: finalW,
          height: finalH,
          format: useWebp ? "WebP" : "JPEG"
        });
      }
      return bestDataUrl;
    }

    const INPUT_COMPRESS_PRESETS = {
      cmsLogoFile: "logo",
      partnerLogoFile: "logo",
      cmsHeroImageFile: "banner",
      cmsWarehouseImageFile: "banner"
    };

    document.querySelectorAll("input[type='file'][accept*='image']").forEach(function (inputEl) {
      inputEl.addEventListener("change", async function () {
        const parent = inputEl.parentElement;
        let note = parent && parent.querySelector(".upload-compress-info");
        const file = inputEl.files && inputEl.files[0];
        if (!file) {
          if (note) note.remove();
          return;
        }
        if (parent && !note) {
          note = document.createElement("small");
          note.className = "upload-compress-info";
          parent.appendChild(note);
        }
        if (note) {
          note.classList.remove("is-error");
          note.textContent = "Compression de " + formatFileSize(file.size) + " en cours...";
        }
        const preset = INPUT_COMPRESS_PRESETS[inputEl.id] || "product";
        try {
          await compressImageFile(file, preset);
          const meta = compressedMetaCache && compressedMetaCache.get(file);
          if (note && meta) {
            const dimLabel = meta.height ? meta.width + "×" + meta.height : meta.width;
            note.textContent =
              "Optimisée (" +
              meta.format +
              " " +
              dimLabel +
              ") : " +
              formatFileSize(meta.originalSize) +
              " → " +
              formatFileSize(meta.finalSize);
          }
        } catch (err) {
          if (note) {
            note.classList.add("is-error");
            note.textContent = err.message || "Image invalide.";
          }
        }
      });
    });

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
          clearFormUploadNotes(createProdForm);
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
            logoUrl = await compressImageFile(file, "logo");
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
          clearFormUploadNotes(createPartnerForm);
          showToast("Entreprise ajoutée dans « Ils nous ont fait confiance » !");
          await loadOverview();
        } catch (err) {
          showToast(err.message, true);
        }
      });
    }

    function renderUsersAndRoles() {
      const permLabels = getPermLabels();
      const roles = Array.isArray(state.roles) ? state.roles : [];
      const users = Array.isArray(state.users) ? state.users : [];

      // 1. Checkboxes permissions pour créer/modifier un rôle
      const permBox = document.getElementById("rolePermissionsCheckboxes");
      if (permBox && !permBox.hasChildNodes()) {
        permBox.innerHTML = Object.keys(permLabels)
          .map(function (key) {
            return (
              '<label class="perm-checkbox">' +
                '<input type="checkbox" name="rolePerm" value="' + escapeHtml(key) + '" />' +
                "<span>" + escapeHtml(permLabels[key]) + "</span>" +
              "</label>"
            );
          })
          .join("");
      }

      // 2. Liste des rôles dans le formulaire création d'utilisateur
      const roleSelect = document.getElementById("userRoleSelect");
      if (roleSelect) {
        const prevVal = roleSelect.value;
        roleSelect.innerHTML = roles
          .map(function (r) {
            return '<option value="' + escapeHtml(r.id) + '">' + escapeHtml(r.name) + "</option>";
          })
          .join("");
        if (prevVal && roles.some(function (r) { return r.id === prevVal; })) {
          roleSelect.value = prevVal;
        } else if (roles.some(function (r) { return r.id === "gestionnaire_colis"; })) {
          roleSelect.value = "gestionnaire_colis";
        }
      }

      // 3. Tableau des utilisateurs
      const tbody = document.getElementById("usersTableBody");
      if (tbody) {
        tbody.innerHTML =
          users
            .map(function (u) {
              const isProtected =
                Boolean(u.isProtected) ||
                String(u.email || "").toLowerCase() === "ngouyefama17@gmail.com";
              const isSelf = state.currentUser && String(state.currentUser.email).toLowerCase() === String(u.email).toLowerCase();
              const isActive = u.active !== false;
              const userIdentifier = useFirebase ? u.email : u.id;

              const roleOptions = roles
                .map(function (r) {
                  const sel = r.id === u.roleId ? " selected" : "";
                  return '<option value="' + escapeHtml(r.id) + '"' + sel + ">" + escapeHtml(r.name) + "</option>";
                })
                .join("");

              const roleCell = isProtected
                ? "<strong>" + escapeHtml(u.roleName || "Super Administrateur") + "</strong>"
                : '<select class="inline-select" data-user-role="' + escapeHtml(userIdentifier) + '">' + roleOptions + "</select>";

              const statusBadge = isActive
                ? '<span class="status-badge done">Actif</span>'
                : '<span class="status-badge">Désactivé</span>';

              let actionsHtml = "";
              if (!isProtected && !isSelf) {
                actionsHtml +=
                  '<button type="button" class="btn btn-outline btn-sm" data-toggle-user="' +
                  escapeHtml(userIdentifier) +
                  '" data-next-active="' +
                  (!isActive ? "true" : "false") +
                  '">' +
                  (isActive ? "Désactiver" : "Réactiver") +
                  "</button> ";
              }
              if (!useFirebase) {
                actionsHtml +=
                  '<button type="button" class="btn btn-outline btn-sm" data-reset-user-pw="' +
                  escapeHtml(u.id) +
                  '" data-user-email="' +
                  escapeHtml(u.email) +
                  '">Mot de passe</button> ';
              }
              if (!isProtected && !isSelf) {
                actionsHtml +=
                  '<button type="button" class="btn btn-danger btn-sm" data-delete-user="' +
                  escapeHtml(userIdentifier) +
                  '">Supprimer</button>';
              }
              if (!actionsHtml) {
                actionsHtml = '<span style="font-size:0.82rem;color:var(--muted);">Compte protégé</span>';
              }

              return (
                "<tr>" +
                  "<td><strong>" + escapeHtml(u.id || "USR") + "</strong></td>" +
                  "<td>" + escapeHtml(u.name || "—") + (isSelf ? ' <small style="color:var(--green);">(Vous)</small>' : "") + "</td>" +
                  "<td>" + escapeHtml(u.email) + "</td>" +
                  "<td>" + roleCell + "</td>" +
                  "<td>" + statusBadge + "</td>" +
                  '<td style="display:flex;flex-wrap:wrap;gap:6px;">' + actionsHtml + "</td>" +
                "</tr>"
              );
            })
            .join("") || '<tr><td colspan="6">Aucun utilisateur enregistré.</td></tr>';

        tbody.querySelectorAll("[data-user-role]").forEach(function (sel) {
          sel.addEventListener("change", async function () {
            const target = sel.getAttribute("data-user-role");
            const roleId = sel.value;
            try {
              if (useFirebase) {
                const readyFb = await window.BARAKA_FIREBASE_READY;
                await readyFb.updateUser(target, { roleId });
              } else {
                await apiFetch("/api/admin/users/" + encodeURIComponent(target), {
                  method: "PATCH",
                  body: JSON.stringify({ roleId })
                });
              }
              showToast("Rôle utilisateur mis à jour.");
              await loadOverview();
            } catch (err) {
              showToast(err.message, true);
              await loadOverview();
            }
          });
        });

        tbody.querySelectorAll("[data-toggle-user]").forEach(function (btn) {
          btn.addEventListener("click", async function () {
            const target = btn.getAttribute("data-toggle-user");
            const active = btn.getAttribute("data-next-active") === "true";
            try {
              if (useFirebase) {
                const readyFb = await window.BARAKA_FIREBASE_READY;
                await readyFb.updateUser(target, { active });
              } else {
                await apiFetch("/api/admin/users/" + encodeURIComponent(target), {
                  method: "PATCH",
                  body: JSON.stringify({ active })
                });
              }
              showToast(active ? "Compte utilisateur réactivé." : "Compte utilisateur désactivé.");
              await loadOverview();
            } catch (err) {
              showToast(err.message, true);
            }
          });
        });

        tbody.querySelectorAll("[data-reset-user-pw]").forEach(function (btn) {
          btn.addEventListener("click", async function () {
            const targetId = btn.getAttribute("data-reset-user-pw");
            const userEmail = btn.getAttribute("data-user-email");
            const newPassword = window.prompt(
              "Nouveau mot de passe pour " + userEmail + " (minimum 6 caractères) :"
            );
            if (!newPassword) return;
            try {
              await apiFetch("/api/admin/users/" + encodeURIComponent(targetId), {
                method: "PATCH",
                body: JSON.stringify({ newPassword })
              });
              showToast("Mot de passe réinitialisé pour " + userEmail + ".");
            } catch (err) {
              showToast(err.message, true);
            }
          });
        });

        tbody.querySelectorAll("[data-delete-user]").forEach(function (btn) {
          btn.addEventListener("click", async function () {
            const target = btn.getAttribute("data-delete-user");
            if (!window.confirm("Supprimer définitivement cet utilisateur ?")) return;
            try {
              if (useFirebase) {
                const readyFb = await window.BARAKA_FIREBASE_READY;
                await readyFb.deleteUser(target);
              } else {
                await apiFetch("/api/admin/users/" + encodeURIComponent(target), {
                  method: "DELETE"
                });
              }
              showToast("Utilisateur supprimé.");
              await loadOverview();
            } catch (err) {
              showToast(err.message, true);
            }
          });
        });
      }

      // 4. Liste des rôles configurés
      const rolesBox = document.getElementById("rolesListContainer");
      if (rolesBox) {
        rolesBox.innerHTML =
          roles
            .map(function (r) {
              const userCount = users.filter(function (u) { return u.roleId === r.id; }).length;
              const pills = (r.permissions || [])
                .map(function (p) {
                  return '<span class="perm-pill">' + escapeHtml(permLabels[p] || p) + "</span>";
                })
                .join("");
              const isSystem = Boolean(r.system) || r.id === "super_admin";
              const actions = isSystem
                ? '<span class="eyebrow eyebrow-gold" style="margin-bottom:0;">Rôle système complet</span>'
                : '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
                    '<button type="button" class="btn btn-outline btn-sm" data-edit-role="' + escapeHtml(r.id) + '">Modifier</button>' +
                    '<button type="button" class="btn btn-danger btn-sm" data-delete-role="' + escapeHtml(r.id) + '">Supprimer</button>' +
                  "</div>";

              return (
                '<div class="order-item-card">' +
                  '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;">' +
                    "<div>" +
                      "<strong>" + escapeHtml(r.name) + "</strong> <small style=\"color:var(--muted);\">(" + userCount + " utilisateur" + (userCount > 1 ? "s" : "") + ")</small>" +
                      (r.description ? '<p style="margin:4px 0 0;font-size:0.88rem;color:var(--muted);">' + escapeHtml(r.description) + "</p>" : "") +
                    "</div>" +
                    actions +
                  "</div>" +
                  '<div class="perm-pills">' + pills + "</div>" +
                "</div>"
              );
            })
            .join("") || "<p>Aucun rôle configuré.</p>";

        rolesBox.querySelectorAll("[data-edit-role]").forEach(function (btn) {
          btn.addEventListener("click", function () {
            const roleId = btn.getAttribute("data-edit-role");
            const r = roles.find(function (item) { return item.id === roleId; });
            if (!r) return;
            document.getElementById("editRoleId").value = r.id;
            document.getElementById("roleName").value = r.name || "";
            document.getElementById("roleDescription").value = r.description || "";
            document.querySelectorAll("#rolePermissionsCheckboxes input[name='rolePerm']").forEach(function (cb) {
              cb.checked = Array.isArray(r.permissions) && r.permissions.includes(cb.value);
            });
            document.getElementById("saveRoleBtn").textContent = "Mettre à jour le rôle";
            document.getElementById("cancelRoleEditBtn").hidden = false;
            document.getElementById("roleName").focus();
          });
        });

        rolesBox.querySelectorAll("[data-delete-role]").forEach(function (btn) {
          btn.addEventListener("click", async function () {
            const roleId = btn.getAttribute("data-delete-role");
            if (users.some(function (u) { return u.roleId === roleId; })) {
              showToast("Réassignez d'abord les utilisateurs ayant ce rôle avant de le supprimer.", true);
              return;
            }
            if (!window.confirm("Supprimer ce rôle personnalisé ?")) return;
            try {
              if (useFirebase) {
                const readyFb = await window.BARAKA_FIREBASE_READY;
                await readyFb.deleteRole(roleId);
              } else {
                await apiFetch("/api/admin/roles/" + encodeURIComponent(roleId), {
                  method: "DELETE"
                });
              }
              showToast("Rôle supprimé.");
              await loadOverview();
            } catch (err) {
              showToast(err.message, true);
            }
          });
        });
      }
    }

    const createUserForm = document.getElementById("createUserForm");
    if (createUserForm) {
      createUserForm.addEventListener("submit", async function (event) {
        event.preventDefault();
        try {
          const payload = {
            name: document.getElementById("userFullName").value.trim(),
            email: document.getElementById("userEmail").value.trim().toLowerCase(),
            password: document.getElementById("userPassword").value,
            roleId: document.getElementById("userRoleSelect").value,
            active: document.getElementById("userActiveSelect").value !== "false"
          };
          if (useFirebase) {
            const readyFb = await window.BARAKA_FIREBASE_READY;
            await readyFb.createUser(payload);
          } else {
            await apiFetch("/api/admin/users", {
              method: "POST",
              body: JSON.stringify(payload)
            });
          }
          createUserForm.reset();
          showToast("Utilisateur créé avec succès !");
          await loadOverview();
        } catch (err) {
          showToast(err.message, true);
        }
      });
    }

    const cancelRoleEditBtn = document.getElementById("cancelRoleEditBtn");
    function resetRoleForm() {
      const form = document.getElementById("roleForm");
      if (form) form.reset();
      const editIdEl = document.getElementById("editRoleId");
      if (editIdEl) editIdEl.value = "";
      const saveBtn = document.getElementById("saveRoleBtn");
      if (saveBtn) saveBtn.textContent = "Créer le rôle";
      if (cancelRoleEditBtn) cancelRoleEditBtn.hidden = true;
    }
    if (cancelRoleEditBtn) {
      cancelRoleEditBtn.addEventListener("click", resetRoleForm);
    }

    const roleForm = document.getElementById("roleForm");
    if (roleForm) {
      roleForm.addEventListener("submit", async function (event) {
        event.preventDefault();
        try {
          const editRoleId = (document.getElementById("editRoleId").value || "").trim();
          const name = document.getElementById("roleName").value.trim();
          const description = document.getElementById("roleDescription").value.trim();
          const permissions = Array.from(
            document.querySelectorAll("#rolePermissionsCheckboxes input[name='rolePerm']:checked")
          ).map(function (cb) { return cb.value; });

          if (!permissions.length) {
            throw new Error("Cochez au moins une permission pour ce rôle.");
          }

          if (useFirebase) {
            const readyFb = await window.BARAKA_FIREBASE_READY;
            const roleId =
              editRoleId ||
              (name
                .toLowerCase()
                .normalize("NFD")
                .replace(/[\u0300-\u036f]/g, "")
                .replace(/[^a-z0-9]+/g, "_")
                .replace(/^_+|_+$/g, "") ||
                "role_" + Date.now());
            await readyFb.saveRole({ id: roleId, name, description, permissions, system: false });
          } else if (editRoleId) {
            await apiFetch("/api/admin/roles/" + encodeURIComponent(editRoleId), {
              method: "PATCH",
              body: JSON.stringify({ name, description, permissions })
            });
          } else {
            await apiFetch("/api/admin/roles", {
              method: "POST",
              body: JSON.stringify({ name, description, permissions })
            });
          }
          resetRoleForm();
          showToast(editRoleId ? "Rôle mis à jour !" : "Nouveau rôle créé !");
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
          state.currentUser = user;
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

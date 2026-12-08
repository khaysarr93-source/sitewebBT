/**
 * BARAKA TRANSIT — Scripts globaux (navigation, WhatsApp, hydratation CMS complète, PWA)
 */
(function () {
  "use strict";

  const cfg = window.BARAKA_CONFIG || {};

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function getInitials(name) {
    const words = String(name || "").trim().split(/\s+/).filter(Boolean);
    if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
    return String(name || "BT").slice(0, 2).toUpperCase();
  }

  function getPrimaryWa() {
    return (cfg.company && cfg.company.whatsappPrimary) || "221789235126";
  }

  window.buildWhatsAppUrl = function (message, phone) {
    const target = phone || getPrimaryWa();
    const text = encodeURIComponent(
      message || "Bonjour BARAKA TRANSIT, je souhaite obtenir des informations sur vos services Chine–Sénégal."
    );
    return "https://wa.me/" + target + "?text=" + text;
  };

  window.openWhatsApp = function (message, phone) {
    window.open(window.buildWhatsAppUrl(message, phone), "_blank", "noopener,noreferrer");
  };

  function resolvePath(cms, pathStr) {
    const parts = String(pathStr || "").split(".");
    let cur = cms;
    for (let i = 0; i < parts.length; i++) {
      if (!cur || typeof cur !== "object") return undefined;
      cur = cur[parts[i]];
    }
    return cur;
  }

  document.addEventListener("DOMContentLoaded", function () {
    // 1. Navigation mobile
    const toggle = document.getElementById("menuToggle");
    const navLinks = document.getElementById("navLinks");

    if (toggle && navLinks) {
      toggle.addEventListener("click", function () {
        const isOpen = navLinks.classList.toggle("is-open");
        toggle.setAttribute("aria-expanded", String(isOpen));
      });

      document.addEventListener("click", function (event) {
        if (!navLinks.classList.contains("is-open")) return;
        if (!navLinks.contains(event.target) && !toggle.contains(event.target)) {
          navLinks.classList.remove("is-open");
          toggle.setAttribute("aria-expanded", "false");
        }
      });

      document.addEventListener("keydown", function (event) {
        if (event.key === "Escape" && navLinks.classList.contains("is-open")) {
          navLinks.classList.remove("is-open");
          toggle.setAttribute("aria-expanded", "false");
        }
      });
    }

    // 2. Ombre du header au défilement
    const header = document.getElementById("siteHeader");
    if (header) {
      const updateHeader = function () {
        header.classList.toggle("is-scrolled", window.scrollY > 10);
      };
      updateHeader();
      window.addEventListener("scroll", updateHeader, { passive: true });
    }

    // 3. Hydratation dynamique (année, horloge temps réel, tarifs, délais, identité & CMS complet)
    const yearEl = document.getElementById("currentYear");
    if (yearEl) {
      yearEl.textContent = String(new Date().getFullYear());
    }

    const clockConfig = {
      showClock: true,
      clockTimezone: "local"
    };

    const topStripInner = document.querySelector(".top-strip-inner");
    if (topStripInner && !topStripInner.querySelector("[data-live-clock]")) {
      const stripGroups = topStripInner.querySelectorAll(".top-strip-items");
      const targetGroup = stripGroups.length ? stripGroups[stripGroups.length - 1] : topStripInner;
      const autoClock = document.createElement("span");
      autoClock.className = "top-strip-item top-strip-clock";
      autoClock.setAttribute("data-live-clock", "");
      autoClock.setAttribute("aria-label", "Date et heure actuelles");
      targetGroup.appendChild(autoClock);
    }

    function formatClockParts(now, tz) {
      const dateOpts = { weekday: "short", day: "numeric", month: "short", year: "numeric" };
      const timeOpts = { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false };
      if (tz && tz !== "local") {
        dateOpts.timeZone = tz;
        timeOpts.timeZone = tz;
      }
      let dateStr;
      let timeStr;
      try {
        dateStr = new Intl.DateTimeFormat("fr-FR", dateOpts).format(now);
        timeStr = new Intl.DateTimeFormat("fr-FR", timeOpts).format(now);
      } catch {
        dateStr = new Intl.DateTimeFormat("fr-FR", {
          weekday: "short",
          day: "numeric",
          month: "short",
          year: "numeric"
        }).format(now);
        timeStr = new Intl.DateTimeFormat("fr-FR", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false
        }).format(now);
      }
      if (dateStr) {
        dateStr = dateStr.charAt(0).toUpperCase() + dateStr.slice(1);
      }
      return { dateStr, timeStr };
    }

    function formatShortTime(now, tz) {
      try {
        return new Intl.DateTimeFormat("fr-FR", {
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
          timeZone: tz
        }).format(now);
      } catch {
        return "";
      }
    }

    const CLOCK_ICON_SVG =
      '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true">' +
      '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>';

    function renderLiveClocks() {
      const topStrip = document.querySelector(".top-strip");
      if (topStrip) {
        topStrip.classList.toggle("clock-hidden", !clockConfig.showClock);
      }
      const clockEls = document.querySelectorAll("[data-live-clock]");
      if (!clockEls.length) return;

      if (!clockConfig.showClock) {
        clockEls.forEach(function (el) {
          el.hidden = true;
          el.classList.add("clock-hidden");
        });
        return;
      }

      const now = new Date();
      const tzMode = clockConfig.clockTimezone || "local";
      let dateText = "";
      let timeText = "";

      if (tzMode === "dual") {
        const dakar = formatClockParts(now, "Africa/Dakar");
        const chineTime = formatShortTime(now, "Asia/Shanghai");
        dateText = dakar.dateStr;
        timeText = "Dakar " + dakar.timeStr + (chineTime ? " | Chine " + chineTime : "");
      } else if (tzMode === "Africa/Dakar") {
        const dakar = formatClockParts(now, "Africa/Dakar");
        dateText = dakar.dateStr;
        timeText = "Dakar " + dakar.timeStr;
      } else {
        const local = formatClockParts(now, "local");
        dateText = local.dateStr;
        timeText = local.timeStr;
      }

      const html =
        CLOCK_ICON_SVG +
        '<span class="clock-date">' +
        escapeHtml(dateText) +
        "</span>" +
        '<span class="clock-sep">•</span>' +
        '<span class="clock-time">' +
        escapeHtml(timeText) +
        "</span>";

      clockEls.forEach(function (el) {
        el.hidden = false;
        el.classList.remove("clock-hidden");
        el.innerHTML = html;
      });
    }

    renderLiveClocks();
    setInterval(renderLiveClocks, 1000);

    function refreshWhatsAppLinks() {
      document.querySelectorAll("[data-wa-message]").forEach(function (el) {
        const msg = el.getAttribute("data-wa-message");
        if (el.tagName === "A") {
          el.setAttribute("href", window.buildWhatsAppUrl(msg));
          el.setAttribute("target", "_blank");
          el.setAttribute("rel", "noopener noreferrer");
        }
      });
    }

    function safeExternalUrl(url) {
      const val = String(url || "").trim();
      return /^https?:\/\//i.test(val) ? val : "";
    }

    function getSocialSvg(platform) {
      switch (String(platform || "").toLowerCase()) {
        case "facebook":
          return '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"/></svg>';
        case "instagram":
          return '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="2" width="20" height="20" rx="5" ry="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"/></svg>';
        case "tiktok":
          return '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1 0-5.78c.3 0 .59.05.86.13V9a6.34 6.34 0 0 0-.86-.06A6.34 6.34 0 1 0 15.83 15.3V8.67a8.18 8.18 0 0 0 4.76 1.52V6.69h-1z"/></svg>';
        case "youtube":
          return '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M23.5 6.19a3 3 0 0 0-2.12-2.12C19.5 3.56 12 3.56 12 3.56s-7.5 0-9.38.51A3 3 0 0 0 .5 6.19 31.2 31.2 0 0 0 0 12a31.2 31.2 0 0 0 .5 5.81 3 3 0 0 0 2.12 2.12c1.88.51 9.38.51 9.38.51s7.5 0 9.38-.51a3 3 0 0 0 2.12-2.12A31.2 31.2 0 0 0 24 12a31.2 31.2 0 0 0-.5-5.81zM9.6 15.57V8.43L15.82 12 9.6 15.57z"/></svg>';
        case "linkedin":
          return '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-4 0v7h-4v-7a6 6 0 0 1 6-6z"/><rect x="2" y="9" width="4" height="12"/><circle cx="4" cy="4" r="2"/></svg>';
        case "x":
          return '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18.24 2.25h3.3l-7.22 8.26L22.82 21.75h-6.65l-5.21-6.82-5.96 6.82H1.7l7.72-8.84L1.25 2.25h6.82l4.71 6.23 5.46-6.23z"/></svg>';
        default:
          return '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>';
      }
    }

    function ensureFooterLegalAndSocials() {
      const topStripInner = document.querySelector(".top-strip-inner");
      if (topStripInner && !topStripInner.querySelector("[data-cms-socials]")) {
        const groups = topStripInner.querySelectorAll(".top-strip-items");
        const targetGroup = groups.length ? groups[groups.length - 1] : topStripInner;
        const topSoc = document.createElement("div");
        topSoc.className = "top-strip-item top-strip-socials";
        topSoc.setAttribute("data-cms-socials", "compact");
        topSoc.setAttribute("aria-label", "Réseaux sociaux BARAKA TRANSIT");
        const clockEl = targetGroup.querySelector("[data-live-clock]");
        if (clockEl) {
          targetGroup.insertBefore(topSoc, clockEl);
        } else {
          targetGroup.appendChild(topSoc);
        }
      }

      const footerBrandCol = document.querySelector(".site-footer .footer-grid > div:first-child");
      if (!footerBrandCol) return;
      if (!footerBrandCol.querySelector("[data-cms-ninea]")) {
        const nineaP = document.createElement("p");
        nineaP.className = "footer-legal-id";
        nineaP.setAttribute("data-cms-ninea", "");
        footerBrandCol.appendChild(nineaP);
      }
      if (!footerBrandCol.querySelector("[data-cms-socials]")) {
        const socDiv = document.createElement("div");
        socDiv.className = "social-links";
        socDiv.setAttribute("data-cms-socials", "");
        socDiv.setAttribute("aria-label", "Réseaux sociaux BARAKA TRANSIT");
        footerBrandCol.appendChild(socDiv);
      }
    }

    function renderDynamicCmsSections(cms) {
      if (!cms) return;

      // Vitrine des services sur l'accueil
      const servicesPreviewEl = document.querySelector("[data-services-preview]");
      if (servicesPreviewEl && Array.isArray(cms.services) && cms.services.length > 0) {
        const firstFive = cms.services.slice(0, 5);
        const rest = cms.services.slice(5);
        let cardsHtml = firstFive
          .map(function (srv) {
            return (
              '<article class="card">' +
                '<span class="card-tag">' + escapeHtml(srv.tag || "") + "</span>" +
                "<h3>" + escapeHtml(srv.title || "") + "</h3>" +
                "<p>" + escapeHtml(srv.summary || "") + "</p>" +
              "</article>"
            );
          })
          .join("");
        if (rest.length > 0) {
          const combinedTitle = rest
            .map(function (s) {
              return s.title;
            })
            .join(" & ");
          cardsHtml +=
            '<article class="card">' +
              '<span class="card-tag">06 &amp; 07 • Suivi &amp; Douane</span>' +
              "<h3>" + escapeHtml(combinedTitle) + "</h3>" +
              "<p>" + escapeHtml(rest[0].summary || "") + "</p>" +
            "</article>";
        }
        servicesPreviewEl.innerHTML = cardsHtml;
      }

      // Page Nos services complète
      const servicesFullEl = document.querySelector("[data-services-full]");
      if (servicesFullEl && Array.isArray(cms.services) && cms.services.length > 0) {
        const staticService7 = document.getElementById("staticService7Card");
        if (staticService7) staticService7.hidden = true;
        servicesFullEl.innerHTML = cms.services
          .map(function (srv, idx) {
            const bulletsHtml = (srv.bullets || [])
              .map(function (b) {
                return (
                  '<li><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg><span>' +
                  escapeHtml(b) +
                  "</span></li>"
                );
              })
              .join("");
            const isFirst = idx === 0;
            const waUrl = window.buildWhatsAppUrl(
              srv.waMessage || "Bonjour BARAKA TRANSIT, je souhaite un devis pour : " + srv.title
            );
            const actionHtml = isFirst
              ? '<div style="display:flex;flex-wrap:wrap;gap:10px;">' +
                  '<a href="./commande.html" class="btn btn-primary btn-sm">Créer un bon de commande</a>' +
                  '<a href="' + waUrl + '" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-sm">Demander sur WhatsApp</a>' +
                "</div>"
              : '<a href="' + waUrl + '" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-sm">Demander sur WhatsApp</a>';

            return (
              '<article class="card">' +
                '<span class="card-tag">' + escapeHtml(srv.tag || ("Service " + (idx + 1))) + "</span>" +
                "<h3>" + (idx + 1) + ". " + escapeHtml(srv.title) + "</h3>" +
                "<p>" + escapeHtml(srv.summary || "") + "</p>" +
                '<ul class="check-list">' + bulletsHtml + "</ul>" +
                actionHtml +
              "</article>"
            );
          })
          .join("");
      }

      // Témoignages sur l'accueil
      const testimonialsGrid = document.querySelector("[data-testimonials-grid]");
      if (testimonialsGrid && Array.isArray(cms.testimonials) && cms.testimonials.length > 0) {
        testimonialsGrid.innerHTML = cms.testimonials
          .map(function (t) {
            const stars = "★★★★★".slice(0, Math.max(1, Math.min(5, Number(t.rating) || 5)));
            return (
              '<article class="testimonial-card">' +
                "<div>" +
                  '<div class="testimonial-stars" aria-label="5 étoiles sur 5">' + stars + "</div>" +
                  '<p class="testimonial-quote">' + escapeHtml(t.quote || "") + "</p>" +
                "</div>" +
                '<div class="testimonial-author">' +
                  '<div class="testimonial-avatar">' + escapeHtml(getInitials(t.name)) + "</div>" +
                  "<div><strong>" + escapeHtml(t.name) + "</strong><span>" + escapeHtml(t.role || "") + "</span></div>" +
                "</div>" +
              "</article>"
            );
          })
          .join("");
      }

      // Engagements sur À propos
      const commitmentsGrid = document.querySelector("[data-commitments-grid]");
      if (commitmentsGrid && cms.about && Array.isArray(cms.about.commitments)) {
        commitmentsGrid.innerHTML = cms.about.commitments
          .map(function (c) {
            return (
              '<article class="card">' +
                "<h3>" + escapeHtml(c.title || "") + "</h3>" +
                "<p>" + escapeHtml(c.text || "") + "</p>" +
              "</article>"
            );
          })
          .join("");
      }
    }

    function applyLiveSettings() {
      const fmt = new Intl.NumberFormat("fr-FR");
      document.querySelectorAll("[data-founded-year]").forEach(function (el) {
        if (cfg.company && cfg.company.foundedYear) {
          el.textContent = cfg.company.foundedYear;
        }
      });

      if (cfg.rates) {
        document.querySelectorAll("[data-rate-express]").forEach(function (el) {
          el.textContent = fmt.format(cfg.rates.express.basePrice);
        });
        document.querySelectorAll("[data-rate-aerien]").forEach(function (el) {
          el.textContent = fmt.format(cfg.rates.aerien.basePrice);
        });
        document.querySelectorAll("[data-rate-maritime]").forEach(function (el) {
          el.textContent = fmt.format(cfg.rates.maritime.basePrice);
        });
        document.querySelectorAll("[data-delay-express]").forEach(function (el) {
          el.textContent = cfg.rates.express.delay;
        });
        document.querySelectorAll("[data-delay-aerien]").forEach(function (el) {
          el.textContent = cfg.rates.aerien.delay;
        });
        document.querySelectorAll("[data-delay-maritime]").forEach(function (el) {
          el.textContent = cfg.rates.maritime.delay;
        });
      }

      document.querySelectorAll("[data-rmb-rate]").forEach(function (el) {
        if (cfg.rmbRateFcfa) {
          el.textContent = fmt.format(cfg.rmbRateFcfa);
        }
      });

      const cms = cfg.cms || cfg.defaultCms;
      ensureFooterLegalAndSocials();
      if (cms) {
        if (cms.identity) {
          if (cms.identity.primaryColor) {
            document.documentElement.style.setProperty("--green", cms.identity.primaryColor);
          }
          if (cms.identity.accentColor) {
            document.documentElement.style.setProperty("--gold", cms.identity.accentColor);
          }
          if (cms.identity.whatsappPrimary && cfg.company) {
            cfg.company.whatsappPrimary = cms.identity.whatsappPrimary;
          }
          if (cms.identity.whatsappSecondary && cfg.company) {
            cfg.company.whatsappSecondary = cms.identity.whatsappSecondary;
          }
          if (cms.identity.email && cfg.company) {
            cfg.company.email = cms.identity.email;
          }

          document.querySelectorAll("[data-cms-tel='1']").forEach(function (el) {
            if (cms.identity.phone1) {
              el.textContent = cms.identity.phone1;
              el.setAttribute("href", "tel:+221" + cms.identity.phone1.replace(/\D+/g, ""));
            }
          });
          document.querySelectorAll("[data-cms-tel='2']").forEach(function (el) {
            if (cms.identity.phone2) {
              el.textContent = cms.identity.phone2;
              el.setAttribute("href", "tel:+221" + cms.identity.phone2.replace(/\D+/g, ""));
            }
          });
          document.querySelectorAll("[data-cms-email]").forEach(function (el) {
            if (cms.identity.email) {
              el.textContent = cms.identity.email;
              el.setAttribute("href", "mailto:" + cms.identity.email);
            }
          });
          if (cms.identity.logoUrl) {
            document.querySelectorAll("[data-cms-img='logo']").forEach(function (img) {
              img.src = cms.identity.logoUrl;
            });
          }
          if (typeof cms.identity.showClock === "boolean") {
            clockConfig.showClock = cms.identity.showClock;
          }
          if (cms.identity.clockTimezone) {
            clockConfig.clockTimezone = cms.identity.clockTimezone;
          }
          renderLiveClocks();

          const nineaText = String(cms.identity.ninea || "").trim();
          document.querySelectorAll("[data-cms-ninea]").forEach(function (el) {
            if (nineaText) {
              el.hidden = false;
              el.textContent = "NINEA / RCCM : " + nineaText;
            } else {
              el.hidden = true;
            }
          });
        }

        const socialsList = Array.isArray(cms.socials)
          ? cms.socials
          : (cfg.defaultCms && cfg.defaultCms.socials) || [];
        const validSocials = socialsList.filter(function (s) {
          return s && safeExternalUrl(s.url);
        });
        document.querySelectorAll("[data-cms-socials]").forEach(function (container) {
          if (!validSocials.length) {
            container.hidden = true;
            container.innerHTML = "";
            return;
          }
          const isCompact = container.getAttribute("data-cms-socials") === "compact";
          const linkClass = isCompact ? "top-social-btn" : "social-pill";
          container.hidden = false;
          container.innerHTML = validSocials
            .map(function (soc) {
              const safeUrl = safeExternalUrl(soc.url);
              const label = soc.name || soc.platform || "Réseau social";
              return (
                '<a class="' +
                linkClass +
                '" href="' +
                escapeHtml(safeUrl) +
                '" target="_blank" rel="noopener noreferrer" title="' +
                escapeHtml(label) +
                '" aria-label="' +
                escapeHtml(label) +
                '">' +
                getSocialSvg(soc.platform) +
                "<span>" +
                escapeHtml(label) +
                "</span></a>"
              );
            })
            .join("");
        });

        if (cms.home) {
          if (cms.home.heroImageUrl) {
            document.querySelectorAll("[data-cms-img='hero']").forEach(function (img) {
              img.src = cms.home.heroImageUrl;
            });
          }
          if (cms.home.warehouseImageUrl) {
            document.querySelectorAll("[data-cms-img='warehouse']").forEach(function (img) {
              img.src = cms.home.warehouseImageUrl;
            });
          }
        }

        document.querySelectorAll("[data-cms]").forEach(function (el) {
          const val = resolvePath(cms, el.getAttribute("data-cms"));
          if (typeof val === "string" && val.trim() !== "") {
            el.textContent = val;
          }
        });

        renderDynamicCmsSections(cms);
      }

      refreshWhatsAppLinks();
    }

    function applyRemoteSettings(s) {
      if (!s) return;
      if (s.foundedYear && cfg.company) cfg.company.foundedYear = s.foundedYear;
      if (s.rmbRateFcfa) cfg.rmbRateFcfa = Number(s.rmbRateFcfa);
      if (s.rates && cfg.rates) {
        if (s.rates.express) cfg.rates.express.basePrice = Number(s.rates.express);
        if (s.rates.aerien) cfg.rates.aerien.basePrice = Number(s.rates.aerien);
        if (s.rates.maritime) cfg.rates.maritime.basePrice = Number(s.rates.maritime);
        if (s.rates.aerienSpecialSurcharge !== undefined && cfg.rates.aerien.surcharges) {
          const extra = Number(s.rates.aerienSpecialSurcharge);
          cfg.rates.aerien.surcharges.batterie.extraPerKg = extra;
          cfg.rates.aerien.surcharges.liquide.extraPerKg = extra;
        }
      }
      if (s.cms) {
        cfg.cms = s.cms;
        if (s.cms.delays && cfg.rates) {
          if (s.cms.delays.express) cfg.rates.express.delay = s.cms.delays.express;
          if (s.cms.delays.aerien) cfg.rates.aerien.delay = s.cms.delays.aerien;
          if (s.cms.delays.maritime) cfg.rates.maritime.delay = s.cms.delays.maritime;
        }
      }
      applyLiveSettings();
      window.dispatchEvent(new CustomEvent("baraka:settings-loaded", { detail: s }));
    }

    applyLiveSettings();

    if (window.location.protocol !== "file:") {
      const fb = window.BARAKA_FIREBASE;
      if (fb && (fb.isCloudHosted || fb.isHostedOnFirebase) && window.BARAKA_FIREBASE_READY) {
        window.BARAKA_FIREBASE_READY.then(function (readyFb) {
          return readyFb ? readyFb.getSettings() : null;
        })
          .then(applyRemoteSettings)
          .catch(function () {});
      } else {
        fetch("/api/settings")
          .then(function (res) {
            return res.ok ? res.json() : null;
          })
          .then(function (data) {
            if (data && data.settings) applyRemoteSettings(data.settings);
          })
          .catch(function () {});
      }
    }

    // 4. Formulaire rapide de suivi sur l'accueil
    const quickTrackForm = document.getElementById("heroTrackForm");
    if (quickTrackForm) {
      quickTrackForm.addEventListener("submit", function (event) {
        event.preventDefault();
        const input = quickTrackForm.querySelector("input[name='code']");
        const code = input ? input.value.trim().toUpperCase() : "";
        if (!code) {
          if (input) input.focus();
          return;
        }
        window.location.href = "./suivi.html?code=" + encodeURIComponent(code);
      });
    }

    // 5. Boutons WhatsApp déclaratifs [data-wa-message] + suivi Analytics
    document.querySelectorAll("[data-wa-message]").forEach(function (el) {
      const msg = el.getAttribute("data-wa-message");
      if (el.tagName === "A") {
        el.setAttribute("href", window.buildWhatsAppUrl(msg));
        el.setAttribute("target", "_blank");
        el.setAttribute("rel", "noopener noreferrer");
        el.addEventListener("click", function () {
          if (window.BARAKA_FIREBASE) {
            window.BARAKA_FIREBASE.trackEvent("whatsapp_click", {
              page: window.location.pathname
            });
          }
        });
      } else {
        el.addEventListener("click", function () {
          if (window.BARAKA_FIREBASE) {
            window.BARAKA_FIREBASE.trackEvent("whatsapp_click", {
              page: window.location.pathname
            });
          }
          window.openWhatsApp(msg);
        });
      }
    });

    // 6. Révélation douce au défilement avec repli immédiat
    const revealEls = document.querySelectorAll(".reveal");
    if ("IntersectionObserver" in window && revealEls.length > 0) {
      const observer = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              entry.target.classList.add("is-visible");
              observer.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.08 }
      );
      revealEls.forEach(function (el) {
        observer.observe(el);
      });
    } else {
      revealEls.forEach(function (el) {
        el.classList.add("is-visible");
      });
    }

    // 7. Enregistrement du Service Worker PWA
    if (
      (window.location.protocol === "http:" || window.location.protocol === "https:") &&
      "serviceWorker" in navigator
    ) {
      navigator.serviceWorker.register("./sw.js").catch(function () {});
    }
  });
})();

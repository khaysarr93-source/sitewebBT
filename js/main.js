/**
 * BARAKA TRANSIT — Scripts globaux (navigation, WhatsApp, suivi rapide, animations)
 */
(function () {
  "use strict";

  const cfg = window.BARAKA_CONFIG || {};
  const primaryWa = (cfg.company && cfg.company.whatsappPrimary) || "221789235126";

  /**
   * Construit une URL WhatsApp pré-remplie.
   */
  window.buildWhatsAppUrl = function (message, phone) {
    const target = phone || primaryWa;
    const text = encodeURIComponent(
      message || "Bonjour BARAKA TRANSIT, je souhaite obtenir des informations sur vos services Chine–Sénégal."
    );
    return "https://wa.me/" + target + "?text=" + text;
  };

  /**
   * Ouvre WhatsApp dans un nouvel onglet avec un message personnalisé.
   */
  window.openWhatsApp = function (message, phone) {
    window.open(window.buildWhatsAppUrl(message, phone), "_blank", "noopener,noreferrer");
  };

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

    // 3. Hydratation dynamique de la date de création, des tarifs et de l'année courante
    const yearEl = document.getElementById("currentYear");
    if (yearEl) {
      yearEl.textContent = String(new Date().getFullYear());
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
      }
      document.querySelectorAll("[data-rmb-rate]").forEach(function (el) {
        if (cfg.rmbRateFcfa) {
          el.textContent = fmt.format(cfg.rmbRateFcfa);
        }
      });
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
      applyLiveSettings();
      window.dispatchEvent(new CustomEvent("baraka:settings-loaded", { detail: s }));
    }

    applyLiveSettings();

    if (window.location.protocol !== "file:") {
      const fb = window.BARAKA_FIREBASE;
      if (fb && fb.isHostedOnFirebase && window.BARAKA_FIREBASE_READY) {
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
          .catch(function () {
            // Mode statique / hors ligne : on conserve les valeurs par défaut de config.js
          });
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

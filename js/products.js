/**
 * BARAKA TRANSIT — Affichage dynamique des produits publiés (Accueil & Catalogue)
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

  async function fetchPublishedProducts() {
    const fallback = (window.BARAKA_CONFIG && window.BARAKA_CONFIG.demoProducts) || [];
    if (window.location.protocol === "file:") {
      return fallback.filter(function (p) {
        return p.published !== false;
      });
    }

    const fb = window.BARAKA_FIREBASE;
    if (fb && (fb.isCloudHosted || fb.isHostedOnFirebase) && window.BARAKA_FIREBASE_READY) {
      try {
        const readyFb = await window.BARAKA_FIREBASE_READY;
        const list = readyFb ? await readyFb.listProducts(true) : [];
        return list && list.length > 0 ? list : fallback;
      } catch {
        return fallback;
      }
    }

    try {
      const res = await fetch("/api/products");
      if (!res.ok) return fallback;
      const data = await res.json();
      return Array.isArray(data.products) ? data.products : fallback;
    } catch {
      return fallback;
    }
  }

  function getProductPresentation(product) {
    const fmt = new Intl.NumberFormat("fr-FR");
    const priceFcfaText = product.priceFcfa ? fmt.format(product.priceFcfa) + " FCFA" : "Sur devis";
    const priceRmbText = product.priceRmb ? "(" + fmt.format(product.priceRmb) + " RMB)" : "";

    const mediaHtml = product.imageUrl
      ? '<img src="' + escapeHtml(product.imageUrl) + '" alt="' + escapeHtml(product.name) + '" loading="lazy" />'
      : '<div class="product-placeholder">' +
          '<img src="./assets/images/logo-officiel.svg" alt="BARAKA TRANSIT" />' +
          "<small>Sélection Chine–Sénégal</small>" +
        "</div>";

    const waMsg =
      "Bonjour BARAKA TRANSIT, je souhaite commander le produit suivant :\n" +
      "- Référence : " + product.id + "\n" +
      "- Produit : " + product.name + "\n" +
      "- Prix affiché : " + priceFcfaText + (priceRmbText ? " " + priceRmbText : "") + "\n" +
      "- Fret : " + (product.shippingMode || "Fret Aérien");
    const waUrl = window.buildWhatsAppUrl ? window.buildWhatsAppUrl(waMsg) : "#";
    const orderUrl =
      "./commande.html?produit=" +
      encodeURIComponent(product.name) +
      (product.priceRmb ? "&rmb=" + encodeURIComponent(product.priceRmb) : "");

    return { priceFcfaText, priceRmbText, mediaHtml, waUrl, orderUrl };
  }

  function renderProductCard(product) {
    const info = getProductPresentation(product);

    return (
      '<article class="product-card">' +
        '<div class="product-media">' +
          info.mediaHtml +
          '<span class="product-shipping-badge">' + escapeHtml(product.shippingMode || "Fret Aérien") + "</span>" +
        "</div>" +
        '<div class="product-body">' +
          '<span class="card-tag" style="align-self:flex-start;">' + escapeHtml(product.category || "Chine") + "</span>" +
          "<h3>" + escapeHtml(product.name) + "</h3>" +
          '<p style="font-size:0.92rem;margin-bottom:6px;">' + escapeHtml(product.description || "") + "</p>" +
          '<div class="product-price-row">' +
            '<span class="product-price">' + escapeHtml(info.priceFcfaText) + "</span>" +
            (info.priceRmbText ? '<span class="product-price-rmb">' + escapeHtml(info.priceRmbText) + "</span>" : "") +
          "</div>" +
          '<div class="product-meta">Minimum (MOQ) : ' + escapeHtml(product.moq || "1 unité") + "</div>" +
          '<div class="product-actions">' +
            '<a href="' + info.waUrl + '" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm">Commander</a>' +
            '<a href="' + info.orderUrl + '" class="btn btn-outline btn-sm">Bon de commande</a>' +
          "</div>" +
        "</div>" +
      "</article>"
    );
  }

  function renderProductSlide(product) {
    const info = getProductPresentation(product);

    return (
      '<div class="product-slide">' +
        '<article class="product-slide-card">' +
          '<div class="product-slide-media">' +
            info.mediaHtml +
            '<span class="product-shipping-badge">' + escapeHtml(product.shippingMode || "Fret Aérien") + "</span>" +
          "</div>" +
          '<div class="product-slide-body">' +
            '<span class="card-tag" style="align-self:flex-start;margin-bottom:10px;">' + escapeHtml(product.category || "Chine") + "</span>" +
            "<h3>" + escapeHtml(product.name) + "</h3>" +
            '<p class="product-slide-desc">' + escapeHtml(product.description || "") + "</p>" +
            '<div class="product-price-row">' +
              '<span class="product-price">' + escapeHtml(info.priceFcfaText) + "</span>" +
              (info.priceRmbText ? '<span class="product-price-rmb">' + escapeHtml(info.priceRmbText) + "</span>" : "") +
            "</div>" +
            '<div class="product-meta">Minimum (MOQ) : ' + escapeHtml(product.moq || "1 unité") + "</div>" +
            '<div class="product-slide-actions">' +
              '<a href="' + info.waUrl + '" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm">Commander sur WhatsApp</a>' +
              '<a href="' + info.orderUrl + '" class="btn btn-outline btn-sm">Bon de commande</a>' +
            "</div>" +
          "</div>" +
        "</article>" +
      "</div>"
    );
  }

  document.addEventListener("DOMContentLoaded", async function () {
    const featuredGrid = document.getElementById("featuredProductsGrid");
    const catalogGrid = document.getElementById("catalogProductsGrid");
    if (!featuredGrid && !catalogGrid) return;

    const allProducts = await fetchPublishedProducts();

    // 1. Diaporama Accueil (jusqu'à 12 produits publiés, en priorisant featured)
    if (featuredGrid) {
      const sorted = allProducts.slice().sort(function (a, b) {
        return (b.featured ? 1 : 0) - (a.featured ? 1 : 0);
      });
      const shown = sorted.slice(0, 12);
      const carousel = document.getElementById("productsCarousel");

      if (carousel) {
        const prevBtn = document.getElementById("productsPrevBtn");
        const nextBtn = document.getElementById("productsNextBtn");
        const footer = document.getElementById("productsCarouselFooter");
        const dotsBox = document.getElementById("productsCarouselDots");
        const counterEl = document.getElementById("productsCarouselCounter");
        const pauseBtn = document.getElementById("productsPauseBtn");
        const total = shown.length;

        if (total === 0) {
          featuredGrid.innerHTML =
            '<div class="product-slide"><div class="card" style="text-align:center;">Aucun produit publié pour le moment.</div></div>';
          if (prevBtn) prevBtn.hidden = true;
          if (nextBtn) nextBtn.hidden = true;
          if (footer) footer.hidden = true;
        } else {
          featuredGrid.innerHTML = shown.map(renderProductSlide).join("");
          let currentIndex = 0;
          let isPaused = false;
          let timerId = null;

          if (total <= 1) {
            if (prevBtn) prevBtn.hidden = true;
            if (nextBtn) nextBtn.hidden = true;
            if (footer) footer.hidden = true;
          } else {
            if (prevBtn) prevBtn.hidden = false;
            if (nextBtn) nextBtn.hidden = false;
            if (footer) footer.hidden = false;
            if (dotsBox) {
              dotsBox.innerHTML = shown
                .map(function (p, i) {
                  return (
                    '<button type="button" class="carousel-dot' +
                    (i === 0 ? " active" : "") +
                    '" data-slide-idx="' +
                    i +
                    '" aria-label="Afficher ' +
                    escapeHtml(p.name) +
                    '" aria-selected="' +
                    (i === 0 ? "true" : "false") +
                    '"></button>'
                  );
                })
                .join("");
            }
          }

          function goToSlide(idx) {
            currentIndex = (idx + total) % total;
            featuredGrid.style.transform = "translateX(-" + currentIndex * 100 + "%)";
            if (dotsBox) {
              dotsBox.querySelectorAll(".carousel-dot").forEach(function (dot, i) {
                const active = i === currentIndex;
                dot.classList.toggle("active", active);
                dot.setAttribute("aria-selected", active ? "true" : "false");
              });
            }
            if (counterEl) {
              counterEl.textContent = currentIndex + 1 + " / " + total;
            }
          }

          function stopTimer() {
            if (timerId) {
              clearInterval(timerId);
              timerId = null;
            }
          }

          function startTimer() {
            stopTimer();
            if (total > 1 && !isPaused) {
              timerId = setInterval(function () {
                goToSlide(currentIndex + 1);
              }, 4500);
            }
          }

          goToSlide(0);
          startTimer();

          if (prevBtn) {
            prevBtn.addEventListener("click", function () {
              goToSlide(currentIndex - 1);
              startTimer();
            });
          }
          if (nextBtn) {
            nextBtn.addEventListener("click", function () {
              goToSlide(currentIndex + 1);
              startTimer();
            });
          }
          if (dotsBox) {
            dotsBox.querySelectorAll(".carousel-dot").forEach(function (dot) {
              dot.addEventListener("click", function () {
                const targetIdx = parseInt(dot.getAttribute("data-slide-idx"), 10) || 0;
                goToSlide(targetIdx);
                startTimer();
              });
            });
          }
          if (pauseBtn) {
            pauseBtn.addEventListener("click", function () {
              isPaused = !isPaused;
              pauseBtn.textContent = isPaused ? "Lecture" : "Pause";
              pauseBtn.setAttribute(
                "aria-label",
                isPaused ? "Reprendre le diaporama" : "Mettre en pause le diaporama"
              );
              if (isPaused) {
                stopTimer();
              } else {
                startTimer();
              }
            });
          }

          carousel.addEventListener("mouseenter", stopTimer);
          carousel.addEventListener("mouseleave", startTimer);

          let touchStartX = 0;
          carousel.addEventListener(
            "touchstart",
            function (e) {
              if (e.changedTouches && e.changedTouches[0]) {
                touchStartX = e.changedTouches[0].clientX;
              }
            },
            { passive: true }
          );
          carousel.addEventListener(
            "touchend",
            function (e) {
              if (!e.changedTouches || !e.changedTouches[0] || total <= 1) return;
              const diff = e.changedTouches[0].clientX - touchStartX;
              if (Math.abs(diff) >= 40) {
                goToSlide(diff < 0 ? currentIndex + 1 : currentIndex - 1);
                startTimer();
              }
            },
            { passive: true }
          );
        }
      } else {
        featuredGrid.innerHTML =
          shown.map(renderProductCard).join("") ||
          '<p style="grid-column:1/-1;text-align:center;">Aucun produit publié pour le moment.</p>';
      }
    }

    // 2. Catalogue complet filtrable (produits.html)
    if (catalogGrid) {
      const pillsContainer = document.getElementById("categoryFilterPills");
      const searchInput = document.getElementById("catalogSearchInput");
      let activeCategory = "Tous";

      const categories = ["Tous"].concat(
        Array.from(
          new Set(
            allProducts
              .map(function (p) {
                return p.category;
              })
              .filter(Boolean)
          )
        )
      );

      if (pillsContainer) {
        pillsContainer.innerHTML = categories
          .map(function (cat) {
            return (
              '<button type="button" class="filter-pill' +
              (cat === activeCategory ? " active" : "") +
              '" data-cat="' +
              escapeHtml(cat) +
              '">' +
              escapeHtml(cat) +
              "</button>"
            );
          })
          .join("");

        pillsContainer.querySelectorAll("[data-cat]").forEach(function (btn) {
          btn.addEventListener("click", function () {
            activeCategory = btn.getAttribute("data-cat");
            pillsContainer.querySelectorAll(".filter-pill").forEach(function (b) {
              b.classList.toggle("active", b === btn);
            });
            renderCatalog();
          });
        });
      }

      function renderCatalog() {
        const q = ((searchInput && searchInput.value) || "").trim().toLowerCase();
        const filtered = allProducts.filter(function (p) {
          const matchCat = activeCategory === "Tous" || p.category === activeCategory;
          const matchQuery =
            !q ||
            String(p.name).toLowerCase().includes(q) ||
            String(p.description || "").toLowerCase().includes(q) ||
            String(p.category || "").toLowerCase().includes(q);
          return matchCat && matchQuery;
        });

        catalogGrid.innerHTML =
          filtered.map(renderProductCard).join("") ||
          '<div class="card" style="grid-column:1/-1;text-align:center;"><h3>Aucun produit ne correspond à votre recherche</h3><p style="margin-bottom:0;">Essayez une autre catégorie ou créez un bon de commande personnalisé Alibaba / 1688.</p></div>';
      }

      if (searchInput) {
        searchInput.addEventListener("input", renderCatalog);
      }

      renderCatalog();
    }
  });
})();

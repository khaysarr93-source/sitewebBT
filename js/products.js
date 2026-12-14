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

  document.addEventListener("DOMContentLoaded", async function () {
    const featuredGrid = document.getElementById("featuredProductsGrid");
    const catalogGrid = document.getElementById("catalogProductsGrid");
    if (!featuredGrid && !catalogGrid) return;

    const allProducts = await fetchPublishedProducts();

    // 1. Carrousel multi-cartes Accueil (3 cartes sur PC, 2 sur tablette, 1 sur mobile)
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
            '<div class="product-slide"><div class="card" style="text-align:center;width:100%;">Aucun produit publié pour le moment.</div></div>';
          if (prevBtn) prevBtn.hidden = true;
          if (nextBtn) nextBtn.hidden = true;
          if (footer) footer.hidden = true;
        } else {
          let currentIndex = 0;
          let isPaused = false;
          let isTransitioning = false;
          let transitionGuard = null;
          let timerId = null;

          function getVisibleCount() {
            if (window.innerWidth > 1024) return 3;
            if (window.innerWidth > 680) return 2;
            return 1;
          }

          let lastVisibleCount = getVisibleCount();

          function buildSlides() {
            const visibleCount = getVisibleCount();
            lastVisibleCount = visibleCount;
            const cloneCount = total >= 2 ? Math.min(visibleCount, total) : 0;
            const items = total >= 2 ? shown.concat(shown.slice(0, cloneCount)) : shown;
            featuredGrid.innerHTML = items
              .map(function (p) {
                return '<div class="product-slide">' + renderProductCard(p) + "</div>";
              })
              .join("");
          }

          buildSlides();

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

          function getStepWidth() {
            const firstSlide = featuredGrid.querySelector(".product-slide");
            if (!firstSlide) return 0;
            return firstSlide.getBoundingClientRect().width + 20;
          }

          function updateIndicators(logicalIdx) {
            const normalized = ((logicalIdx % total) + total) % total;
            if (dotsBox) {
              dotsBox.querySelectorAll(".carousel-dot").forEach(function (dot, i) {
                const active = i === normalized;
                dot.classList.toggle("active", active);
                dot.setAttribute("aria-selected", active ? "true" : "false");
              });
            }
            if (counterEl) {
              counterEl.textContent = normalized + 1 + " / " + total;
            }
          }

          function applyTransform(idx, animate) {
            const step = getStepWidth();
            featuredGrid.style.transition = animate
              ? "transform 0.52s cubic-bezier(0.22, 1, 0.36, 1)"
              : "none";
            featuredGrid.style.transform = "translateX(-" + idx * step + "px)";
          }

          function clearGuard() {
            if (transitionGuard) {
              clearTimeout(transitionGuard);
              transitionGuard = null;
            }
          }

          function settleForwardLoop() {
            clearGuard();
            if (currentIndex >= total) {
              currentIndex = 0;
              applyTransform(0, false);
            }
            isTransitioning = false;
          }

          featuredGrid.addEventListener("transitionend", function (e) {
            if (e.target === featuredGrid && e.propertyName === "transform") {
              settleForwardLoop();
            }
          });

          function goToNext() {
            if (total <= 1 || isTransitioning) return;
            isTransitioning = true;
            currentIndex += 1;
            applyTransform(currentIndex, true);
            updateIndicators(currentIndex);
            clearGuard();
            transitionGuard = setTimeout(settleForwardLoop, 600);
          }

          function goToPrev() {
            if (total <= 1 || isTransitioning) return;
            isTransitioning = true;
            if (currentIndex === 0) {
              currentIndex = total;
              applyTransform(total, false);
              void featuredGrid.offsetWidth;
            }
            currentIndex -= 1;
            applyTransform(currentIndex, true);
            updateIndicators(currentIndex);
            clearGuard();
            transitionGuard = setTimeout(function () {
              isTransitioning = false;
            }, 600);
          }

          function goToSlide(idx) {
            if (total <= 1 || isTransitioning) return;
            const target = ((idx % total) + total) % total;
            isTransitioning = true;
            currentIndex = target;
            applyTransform(currentIndex, true);
            updateIndicators(currentIndex);
            clearGuard();
            transitionGuard = setTimeout(function () {
              isTransitioning = false;
            }, 600);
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
              timerId = setInterval(goToNext, 3800);
            }
          }

          applyTransform(0, false);
          updateIndicators(0);
          startTimer();

          if (prevBtn) {
            prevBtn.addEventListener("click", function () {
              goToPrev();
              startTimer();
            });
          }
          if (nextBtn) {
            nextBtn.addEventListener("click", function () {
              goToNext();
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
                if (diff < 0) {
                  goToNext();
                } else {
                  goToPrev();
                }
                startTimer();
              }
            },
            { passive: true }
          );

          let resizeTimer = null;
          window.addEventListener("resize", function () {
            clearTimeout(resizeTimer);
            resizeTimer = setTimeout(function () {
              const nextVisible = getVisibleCount();
              if (nextVisible !== lastVisibleCount) {
                buildSlides();
              }
              currentIndex = currentIndex % total;
              applyTransform(currentIndex, false);
              updateIndicators(currentIndex);
            }, 150);
          });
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

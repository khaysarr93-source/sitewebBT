/**
 * BARAKA TRANSIT — Simulateur interactif de tarifs Chine -> Sénégal
 */
(function () {
  "use strict";

  document.addEventListener("DOMContentLoaded", function () {
    const root = document.getElementById("freightCalculator");
    if (!root || !window.BARAKA_CONFIG) return;

    const rates = window.BARAKA_CONFIG.rates;
    const fmt = new Intl.NumberFormat("fr-FR");

    let activeMode = "aerien";

    const tabButtons = root.querySelectorAll("[data-calc-mode]");
    const weightGroup = document.getElementById("calcWeightGroup");
    const cargoTypeGroup = document.getElementById("calcCargoTypeGroup");
    const maritimeGroup = document.getElementById("calcMaritimeGroup");
    const weightInput = document.getElementById("calcWeight");
    const cargoTypeSelect = document.getElementById("calcCargoType");
    const cbmInput = document.getElementById("calcCbm");
    const dimL = document.getElementById("calcDimL");
    const dimW = document.getElementById("calcDimW");
    const dimH = document.getElementById("calcDimH");
    const dimQty = document.getElementById("calcDimQty");

    const totalEl = document.getElementById("calcTotal");
    const modeLabelEl = document.getElementById("calcModeLabel");
    const volumeLabelEl = document.getElementById("calcVolumeLabel");
    const unitRateLabelEl = document.getElementById("calcUnitRateLabel");
    const delayLabelEl = document.getElementById("calcDelayLabel");
    const waBtn = document.getElementById("calcWaBtn");

    function setMode(mode) {
      activeMode = mode;
      tabButtons.forEach(function (btn) {
        const isCurrent = btn.getAttribute("data-calc-mode") === mode;
        btn.classList.toggle("active", isCurrent);
        btn.setAttribute("aria-selected", String(isCurrent));
      });

      const isSea = mode === "maritime";
      weightGroup.hidden = isSea;
      cargoTypeGroup.hidden = mode !== "aerien";
      maritimeGroup.hidden = !isSea;

      calculate();
    }

    function syncDimensionsToCbm() {
      const l = parseFloat(dimL.value) || 0;
      const w = parseFloat(dimW.value) || 0;
      const h = parseFloat(dimH.value) || 0;
      const qty = Math.max(1, parseInt(dimQty.value, 10) || 1);
      if (l > 0 && w > 0 && h > 0) {
        const computed = ((l * w * h) / 1000000) * qty;
        cbmInput.value = Math.max(0.1, computed).toFixed(2);
      }
      calculate();
    }

    function calculate() {
      let unitPrice = 0;
      let quantity = 0;
      let quantityText = "";
      let delayText = "";
      let modeTitle = "";
      let cargoDetail = "";

      if (activeMode === "express") {
        modeTitle = rates.express.label;
        unitPrice = rates.express.basePrice;
        quantity = Math.max(1, parseFloat(weightInput.value) || 1);
        quantityText = quantity + " kg";
        delayText = rates.express.delay;
      } else if (activeMode === "aerien") {
        modeTitle = rates.aerien.label;
        const typeKey = cargoTypeSelect.value || "normal";
        const surchargeObj = rates.aerien.surcharges[typeKey] || rates.aerien.surcharges.normal;
        unitPrice = rates.aerien.basePrice + surchargeObj.extraPerKg;
        quantity = Math.max(1, parseFloat(weightInput.value) || 1);
        quantityText = quantity + " kg";
        delayText = rates.aerien.delay;
        cargoDetail = " (" + surchargeObj.label + ")";
      } else {
        modeTitle = rates.maritime.label;
        unitPrice = rates.maritime.basePrice;
        const rawCbm = Math.max(0.5, parseFloat(cbmInput.value) || 0.5);
        quantity = rawCbm;
        quantityText = rawCbm.toFixed(2).replace(".", ",") + " CBM";
        delayText = rates.maritime.delay;
      }

      const total = Math.round(unitPrice * quantity);
      const formattedTotal = fmt.format(total) + " FCFA";

      totalEl.textContent = formattedTotal;
      modeLabelEl.textContent = modeTitle;
      volumeLabelEl.textContent = quantityText;
      unitRateLabelEl.textContent =
        fmt.format(unitPrice) + " " + (activeMode === "maritime" ? "FCFA / CBM" : "FCFA / kg");
      delayLabelEl.textContent = delayText;

      if (waBtn && typeof window.buildWhatsAppUrl === "function") {
        const waMsg =
          "Bonjour BARAKA TRANSIT, je souhaite confirmer un devis Chine–Sénégal :\n" +
          "- Mode : " + modeTitle + cargoDetail + "\n" +
          "- Poids / Volume estimé : " + quantityText + "\n" +
          "- Estimation simulateur : " + formattedTotal + "\n" +
          "Merci de me communiquer la disponibilité du prochain départ.";
        waBtn.setAttribute("href", window.buildWhatsAppUrl(waMsg));
      }
    }

    tabButtons.forEach(function (btn) {
      btn.addEventListener("click", function () {
        setMode(btn.getAttribute("data-calc-mode"));
      });
    });

    [weightInput, cargoTypeSelect, cbmInput].forEach(function (input) {
      if (input) {
        input.addEventListener("input", calculate);
        input.addEventListener("change", calculate);
      }
    });

    [dimL, dimW, dimH, dimQty].forEach(function (input) {
      if (input) {
        input.addEventListener("input", syncDimensionsToCbm);
      }
    });

    setMode("aerien");

    // 2. Convertisseur CFA <-> RMB pour paiement fournisseurs
    const rmbRoot = document.getElementById("rmbConverter");
    if (rmbRoot) {
      const rmbDirSelect = document.getElementById("rmbDirection");
      const rmbAmountInput = document.getElementById("rmbAmount");
      const rmbChannelSelect = document.getElementById("rmbChannel");
      const rmbResultEl = document.getElementById("rmbResultValue");
      const rmbRateInfoEl = document.getElementById("rmbRateInfo");
      const rmbWaBtn = document.getElementById("rmbWaBtn");

      function updateRmb() {
        const rate = Number(window.BARAKA_CONFIG.rmbRateFcfa) || 90;
        const direction = rmbDirSelect.value || "rmb_to_fcfa";
        const amount = Math.max(1, parseFloat(rmbAmountInput.value) || 1);
        const channel = rmbChannelSelect.value || "Alipay";

        let resultText = "";
        let summaryText = "";

        if (direction === "rmb_to_fcfa") {
          const fcfa = Math.round(amount * rate);
          resultText = fmt.format(fcfa) + " FCFA";
          summaryText = fmt.format(amount) + " RMB (" + resultText + ")";
        } else {
          const rmb = amount / rate;
          resultText = rmb.toFixed(2).replace(".", ",") + " RMB";
          summaryText = fmt.format(amount) + " FCFA (" + resultText + ")";
        }

        rmbResultEl.textContent = resultText;
        rmbRateInfoEl.textContent = "Taux indicatif appliqué : 1 RMB = " + fmt.format(rate) + " FCFA";

        if (rmbWaBtn && typeof window.buildWhatsAppUrl === "function") {
          const msg =
            "Bonjour BARAKA TRANSIT, je souhaite effectuer un paiement fournisseur en Chine :\n" +
            "- Canal souhaité : " + channel + "\n" +
            "- Montant estimé : " + summaryText + "\n" +
            "Merci de me confirmer les modalités de règlement à Dakar.";
          rmbWaBtn.setAttribute("href", window.buildWhatsAppUrl(msg));
        }
      }

      [rmbDirSelect, rmbAmountInput, rmbChannelSelect].forEach(function (el) {
        if (el) {
          el.addEventListener("input", updateRmb);
          el.addEventListener("change", updateRmb);
        }
      });

      window.addEventListener("baraka:settings-loaded", function () {
        calculate();
        updateRmb();
      });

      updateRmb();
    } else {
      window.addEventListener("baraka:settings-loaded", calculate);
    }
  });
})();

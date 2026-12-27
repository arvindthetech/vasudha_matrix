(() => {
  "use strict";

  const CALC_STORAGE_KEY = "vm_carbon_calculator_draft_v1";
  const USD_TO_INR_ASSUMPTION = 85;

  // Indicative 2026 voluntary market price bands (INR per tCO2e) — NOT live exchange quotes.
  const PROJECTS = [
    {
      id: "avoidance_re",
      title: "Grid-Scale Renewables & Avoidance",
      shortLabel: "Renewables",
      badge: "Lower Cost",
      badgeClass: "vm-tag--neutral",
      registry: "Verra VCS / Gold Standard",
      type: "Avoidance",
      minINR: 250,
      midINR: 425,
      maxINR: 600,
      color: "#2f7ca3",
      description:
        "Wind, solar, or methane-capture projects that displace fossil-fuel generation. Most affordable option, though buyers should verify additionality carefully.",
      coBenefits: "Clean energy expansion & rural jobs",
    },
    {
      id: "community_soil",
      title: "Clean Cookstoves & Soil Carbon",
      shortLabel: "Cookstoves & Soil",
      badge: "Popular in India",
      badgeClass: "",
      registry: "Gold Standard / Verra VCS",
      type: "Avoidance / Removal",
      minINR: 550,
      midINR: 900,
      maxINR: 1500,
      color: "#2e8540",
      description:
        "Improved rural cookstoves, regenerative agriculture, and soil-organic-carbon programs across Indian farming communities.",
      coBenefits: "Household health, farmer income & biodiversity",
    },
    {
      id: "agroforestry",
      title: "Agroforestry & Reforestation",
      shortLabel: "Agroforestry",
      badge: "Nature-Based",
      badgeClass: "",
      registry: "Verra VCS / Gold Standard",
      type: "Removal",
      minINR: 1500,
      midINR: 2500,
      maxINR: 3500,
      color: "#1b5e20",
      description:
        "Native tree planting and agroforestry corridors that actively remove CO₂ from the atmosphere while restoring ecosystems.",
      coBenefits: "Watershed restoration & smallholder livelihoods",
    },
    {
      id: "durable_removal",
      title: "Biochar & Durable Removals",
      shortLabel: "Biochar",
      badge: "High Integrity",
      badgeClass: "vm-tag--amber",
      registry: "Puro.earth / Verra / CCP-aligned",
      type: "Durable Removal",
      minINR: 3500,
      midINR: 7500,
      maxINR: 12000,
      color: "#c48a28",
      description:
        "Long-duration carbon storage (e.g., agricultural-waste biochar) designed to lock carbon away for centuries with lower reversal risk.",
      coBenefits: "Agricultural waste valorization & soil fertility",
    },
  ];

  // State
  let linkedResult = null;
  let useManualMode = false;
  let selectedProjectId = "community_soil";
  let isBalancedMix = false;
  let priceTier = "midINR"; // minINR | midINR | maxINR

  const BALANCED_WEIGHTS = {
    avoidance_re: 0.35,
    community_soil: 0.35,
    agroforestry: 0.25,
    durable_removal: 0.05,
  };

  function el(id) {
    return document.getElementById(id);
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatNum(val, decimals = 2) {
    return Number(val || 0).toLocaleString("en-IN", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
  }

  function formatINR(amount) {
    return `₹${Math.round(amount || 0).toLocaleString("en-IN")}`;
  }

  function loadCalculatorResult() {
    try {
      const raw = localStorage.getItem(CALC_STORAGE_KEY);
      if (!raw) return null;
      const draft = JSON.parse(raw);
      if (!draft || typeof draft !== "object") return null;

      const engineInputs = {
        org: {
          companyName: draft.org_companyName,
          sector: draft.org_sector,
          state: draft.org_state,
          period: draft.org_period || "annual",
          financialYear: draft.org_financialYear || "FY2025-26",
          employees: draft.org_employees,
          revenueCrore: draft.org_revenueCrore,
        },
        scope1: {
          dieselStationaryL: draft.s1_dieselStationaryL,
          pngQty: draft.s1_pngQty,
          pngUnit: draft.s1_pngUnit || "m3",
          lpgQty: draft.s1_lpgQty,
          lpgUnit: draft.s1_lpgUnit || "kg",
          keroseneL: draft.s1_keroseneL,
          petrolMobileL: draft.s1_petrolMobileL,
          dieselMobileL: draft.s1_dieselMobileL,
          cngMobileKg: draft.s1_cngMobileKg,
          fleetCarKm: draft.s1_fleetCarKm,
          fleetVanKm: draft.s1_fleetVanKm,
          refrigerantType: draft.s1_refrigerantType || "r410a",
          refrigerantKg: draft.s1_refrigerantKg,
        },
        scope2: {
          gridElectricity: draft.s2_gridElectricity,
          gridUnit: draft.s2_gridUnit || "kwh",
          greenPowerKwh: draft.s2_greenPowerKwh,
          solarKwh: draft.s2_solarKwh,
        },
        scope3: {
          flightDomesticPkm: draft.s3_flightDomesticPkm,
          flightShortPkm: draft.s3_flightShortPkm,
          flightLongPkm: draft.s3_flightLongPkm,
          railTravelPkm: draft.s3_railTravelPkm,
          taxiKm: draft.s3_taxiKm,
          hotelNights: draft.s3_hotelNights,
          commuteDaysPerYear: draft.s3_commuteDaysPerYear,
          commuteOneWayKm: draft.s3_commuteOneWayKm,
          commuteTwoWheelerCount: draft.s3_commuteTwoWheelerCount,
          commutePetrolCarCount: draft.s3_commutePetrolCarCount,
          commuteDieselCarCount: draft.s3_commuteDieselCarCount,
          commuteEvCarCount: draft.s3_commuteEvCarCount,
          commuteAutoCount: draft.s3_commuteAutoCount,
          commuteBusCount: draft.s3_commuteBusCount,
          commuteMetroCount: draft.s3_commuteMetroCount,
          freightRoadTkm: draft.s3_freightRoadTkm,
          freightRailTkm: draft.s3_freightRailTkm,
          freightSeaTkm: draft.s3_freightSeaTkm,
          freightAirTkm: draft.s3_freightAirTkm,
          wasteLandfill: draft.s3_wasteLandfill,
          wasteRecycled: draft.s3_wasteRecycled,
          wasteUnit: draft.s3_wasteUnit || "tonne",
          waterSupply: draft.s3_waterSupply,
          waterUnit: draft.s3_waterUnit || "m3",
        },
      };

      const result = window.VMCalculatorEngine.calculateFootprint(engineInputs);
      if (result.totals.total <= 0) return null;
      return result;
    } catch (err) {
      console.error("Could not load calculator draft:", err);
      return null;
    }
  }

  function getSelectedGrossTonnes() {
    if (useManualMode || !linkedResult) {
      const manual = Number(el("manualTonnesInput")?.value || 0);
      return Number.isFinite(manual) && manual > 0 ? manual : 0;
    }

    let total = 0;
    if (el("chkScope1")?.checked) total += linkedResult.totals.scope1;
    if (el("chkScope2")?.checked) {
      const useMkt = el("chkUseMarketBased")?.checked && linkedResult.totals.hasMarketBased;
      total += useMkt ? linkedResult.totals.scope2MarketBased : linkedResult.totals.scope2;
    }
    if (el("chkScope3")?.checked) total += linkedResult.totals.scope3;
    return total;
  }

  function getEffectiveRatePerTonne() {
    if (isBalancedMix) {
      return PROJECTS.reduce(
        (sum, p) => sum + p[priceTier] * (BALANCED_WEIGHTS[p.id] || 0),
        0
      );
    }
    const chosen = PROJECTS.find((p) => p.id === selectedProjectId) || PROJECTS[1];
    return chosen[priceTier];
  }

  function renderProjectCards() {
    const grid = el("projectCardsGrid");
    if (!grid) return;

    grid.innerHTML = PROJECTS.map((p) => {
      const isSelected = !isBalancedMix && selectedProjectId === p.id;
      const rate = p[priceTier];
      return `
        <div class="col-md-6">
          <div
            class="vm-project-card ${isSelected ? "is-selected" : ""}"
            role="button"
            tabindex="0"
            data-project-id="${p.id}"
            aria-pressed="${isSelected ? "true" : "false"}"
          >
            <div class="d-flex justify-content-between align-items-start gap-2 mb-2">
              <span class="vm-tag ${p.badgeClass}">${escapeHtml(p.badge)}</span>
              <span class="vm-tag vm-tag--neutral">${escapeHtml(p.type)}</span>
            </div>
            <h3 class="h6 fw-bold mb-1" style="color: var(--vm-green-900);">${escapeHtml(p.title)}</h3>
            <p class="small mb-2" style="color: var(--vm-text-muted);">${escapeHtml(p.description)}</p>
            <div class="small mb-3" style="color: var(--vm-text-muted);">
              <strong>Standards:</strong> ${escapeHtml(p.registry)}<br />
              <strong>Co-benefits:</strong> ${escapeHtml(p.coBenefits)}
            </div>
            <div class="mt-auto pt-2 border-top d-flex flex-wrap justify-content-between align-items-baseline gap-1">
              <div class="text-nowrap">
                <span class="vm-project-price">${formatINR(rate)}</span>
                <span class="small text-muted">/ tCO₂e</span>
              </div>
              <span class="small text-muted text-nowrap">Range: ${formatINR(p.minINR)}–${formatINR(p.maxINR)}</span>
            </div>
          </div>
        </div>
      `;
    }).join("");

    grid.querySelectorAll("[data-project-id]").forEach((card) => {
      const select = () => {
        isBalancedMix = false;
        selectedProjectId = card.getAttribute("data-project-id");
        el("btnBalancedMix")?.classList.remove("active");
        renderProjectCards();
        updateSummary();
      };
      card.addEventListener("click", select);
      card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          select();
        }
      });
    });
  }

  function renderSourceState() {
    const linkedBanner = el("linkedBanner");
    const emptyBanner = el("emptyBanner");
    const scopeControls = el("scopeSelectionWrap");
    const manualWrap = el("manualInputWrap");
    const mktWrap = el("marketBasedToggleWrap");
    const manualToggleBtn = el("btnToggleManual");

    if (manualToggleBtn) {
      manualToggleBtn.classList.toggle("d-none", !linkedResult);
    }

    if (linkedResult && !useManualMode) {
      linkedBanner?.classList.remove("d-none");
      emptyBanner?.classList.add("d-none");
      scopeControls?.classList.remove("d-none");
      manualWrap?.classList.add("d-none");

      el("linkedCompany").textContent = linkedResult.metadata.companyName;
      el("linkedMeta").textContent = `${linkedResult.metadata.financialYear} • ${linkedResult.metadata.sector} • ${linkedResult.metadata.state}`;
      el("lblScope1Val").textContent = `${formatNum(linkedResult.totals.scope1, 2)} tCO₂e`;
      el("lblScope2Val").textContent = `${formatNum(linkedResult.totals.scope2, 2)} tCO₂e`;
      el("lblScope3Val").textContent = `${formatNum(linkedResult.totals.scope3, 2)} tCO₂e`;

      if (linkedResult.totals.hasMarketBased) {
        mktWrap?.classList.remove("d-none");
        el("lblScope2MktVal").textContent = `${formatNum(linkedResult.totals.scope2MarketBased, 2)} tCO₂e`;
      } else {
        mktWrap?.classList.add("d-none");
      }
    } else {
      linkedBanner?.classList.add("d-none");
      emptyBanner?.classList.toggle("d-none", Boolean(linkedResult));
      scopeControls?.classList.add("d-none");
      manualWrap?.classList.remove("d-none");
      if (linkedResult && el("manualTonnesInput") && !el("manualTonnesInput").value) {
        el("manualTonnesInput").value = linkedResult.totals.total.toFixed(2);
      }
    }
  }

  function updateSummary() {
    const grossTonnes = getSelectedGrossTonnes();
    const reductionPct = Number(el("reductionSlider")?.value || 0);
    const reductionTonnes = grossTonnes * (reductionPct / 100);
    const residualTonnes = Math.max(0, grossTonnes - reductionTonnes);
    const creditsNeeded = Math.ceil(residualTonnes);

    const rateINR = getEffectiveRatePerTonne();
    const estCostINR = creditsNeeded * rateINR;
    const estCostUSD = estCostINR / USD_TO_INR_ASSUMPTION;
    const monthlyINR = estCostINR / 12;

    el("reductionPctLabel").textContent = `${reductionPct}%`;
    el("sumGrossTonnes").textContent = formatNum(grossTonnes, 2);
    el("sumReduceTonnes").textContent = formatNum(reductionTonnes, 2);
    el("sumOffsetTonnes").textContent = formatNum(residualTonnes, 2);
    el("sumCreditsNeeded").textContent = creditsNeeded.toLocaleString("en-IN");

    el("sumRateINR").textContent = `${formatINR(rateINR)} / tCO₂e`;
    el("sumAnnualCost").textContent = formatINR(estCostINR);
    el("sumAnnualCostLakh").textContent =
      estCostINR >= 100000
        ? `≈ ₹${(estCostINR / 100000).toFixed(2)} lakh / yr (~$${Math.round(estCostUSD).toLocaleString("en-US")})`
        : `≈ $${Math.round(estCostUSD).toLocaleString("en-US")} / yr (indicative @ ₹${USD_TO_INR_ASSUMPTION}/$)`;
    el("sumMonthlyCost").textContent = `${formatINR(monthlyINR)} / month`;

    // Portfolio label & allocation bar
    const portfolioLabel = el("sumPortfolioLabel");
    const mixBar = el("portfolioMixBar");
    const mixLegend = el("portfolioMixLegend");

    if (isBalancedMix) {
      portfolioLabel.textContent = "Balanced India Mix (4 project types)";
      mixBar.innerHTML = PROJECTS.map((p) => {
        const w = (BALANCED_WEIGHTS[p.id] || 0) * 100;
        return `<div class="vm-mix-seg" style="width:${w}%; background-color:${p.color};" title="${escapeHtml(p.title)}: ${w}%"></div>`;
      }).join("");
      mixLegend.innerHTML = PROJECTS.map((p) => {
        const w = (BALANCED_WEIGHTS[p.id] || 0) * 100;
        const t = Math.round(creditsNeeded * (BALANCED_WEIGHTS[p.id] || 0));
        return `<span class="small d-inline-flex align-items-center gap-1"><span style="width:10px;height:10px;border-radius:50%;background:${p.color};display:inline-block;"></span>${escapeHtml(p.shortLabel)}: ${w}% (${t} credits)</span>`;
      }).join("");
    } else {
      const chosen = PROJECTS.find((p) => p.id === selectedProjectId) || PROJECTS[1];
      portfolioLabel.textContent = `${chosen.title} (100%)`;
      mixBar.innerHTML = `<div class="vm-mix-seg" style="width:100%; background-color:${chosen.color};"></div>`;
      mixLegend.innerHTML = `<span class="small d-inline-flex align-items-center gap-1"><span style="width:10px;height:10px;border-radius:50%;background:${chosen.color};display:inline-block;"></span>${escapeHtml(chosen.title)}: ${creditsNeeded.toLocaleString("en-IN")} credits (1 tCO₂e each)</span>`;
    }

    // Update inquiry email link with pre-filled numbers
    const mailBtn = el("btnRequestPlan");
    if (mailBtn) {
      const orgName = linkedResult?.metadata.companyName || "Our Business";
      const subject = encodeURIComponent(`Carbon Offsetting Plan Inquiry — ${orgName}`);
      const body = encodeURIComponent(
        `Hello Vasudha Matrix team,\n\nWe would like to discuss offsetting our residual emissions.\n\n- Selected footprint: ${grossTonnes.toFixed(2)} tCO2e/yr\n- Internal reduction target: ${reductionPct}% (${reductionTonnes.toFixed(2)} tCO2e)\n- Residual volume to offset: ${creditsNeeded} credits (tCO2e)\n- Preferred portfolio: ${portfolioLabel.textContent}\n- Indicative annual budget: ${formatINR(estCostINR)}\n\nPlease share verified project options and next steps.`
      );
      mailBtn.href = `mailto:vasudhamatrix@gmail.com?subject=${subject}&body=${body}`;
    }
  }

  function exportCsv() {
    const grossTonnes = getSelectedGrossTonnes();
    const reductionPct = Number(el("reductionSlider")?.value || 0);
    const reductionTonnes = grossTonnes * (reductionPct / 100);
    const residualTonnes = Math.max(0, grossTonnes - reductionTonnes);
    const creditsNeeded = Math.ceil(residualTonnes);
    const rateINR = getEffectiveRatePerTonne();
    const estCostINR = creditsNeeded * rateINR;
    const orgName = linkedResult?.metadata.companyName || "Manual Entry";

    const rows = [
      ["Vasudha Matrix Indicative Offset Plan"],
      ["Company", orgName],
      ["Data Source", useManualMode || !linkedResult ? "Manual tCO2e Entry" : `Synced from Calculator (${linkedResult.metadata.financialYear})`],
      ["Selected Footprint (tCO2e/yr)", grossTonnes.toFixed(2)],
      ["Internal Reduction Target (%)", `${reductionPct}%`],
      ["Internal Reduction Volume (tCO2e/yr)", reductionTonnes.toFixed(2)],
      ["Residual Emissions to Offset (tCO2e/yr)", residualTonnes.toFixed(2)],
      ["Credits Required (rounded up)", creditsNeeded],
      ["Portfolio", el("sumPortfolioLabel").textContent],
      ["Indicative Rate (INR/tCO2e)", Math.round(rateINR)],
      ["Indicative Annual Budget (INR)", Math.round(estCostINR)],
      ["Disclaimer", "Indicative 2026 voluntary market estimates only; not live exchange pricing."],
    ];

    const csv = rows
      .map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "vasudha-matrix-offset-plan.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function init() {
    linkedResult = loadCalculatorResult();
    renderSourceState();
    renderProjectCards();
    updateSummary();

    el("btnToggleManual")?.addEventListener("click", () => {
      useManualMode = !useManualMode;
      el("btnToggleManual").textContent = useManualMode
        ? "Use Calculator Data"
        : "Enter Manually";
      renderSourceState();
      updateSummary();
    });

    el("btnRefreshSync")?.addEventListener("click", () => {
      linkedResult = loadCalculatorResult();
      useManualMode = false;
      renderSourceState();
      updateSummary();
    });

    ["chkScope1", "chkScope2", "chkScope3", "chkUseMarketBased", "reductionSlider", "manualTonnesInput"].forEach(
      (id) => {
        el(id)?.addEventListener("input", updateSummary);
        el(id)?.addEventListener("change", updateSummary);
      }
    );

    el("btnBalancedMix")?.addEventListener("click", () => {
      isBalancedMix = true;
      el("btnBalancedMix").classList.add("active");
      renderProjectCards();
      updateSummary();
    });

    document.querySelectorAll("[data-price-tier]").forEach((btn) => {
      btn.addEventListener("click", () => {
        priceTier = btn.getAttribute("data-price-tier");
        document.querySelectorAll("[data-price-tier]").forEach((b) => {
          b.classList.toggle("active", b === btn);
        });
        renderProjectCards();
        updateSummary();
      });
    });

    el("btnExportOffsetCsv")?.addEventListener("click", exportCsv);
    el("btnPrintOffset")?.addEventListener("click", () => window.print());
    el("btnSaveOffsetCloud")?.addEventListener("click", handleSaveOffsetPlan);
  }

  async function getFirebaseBridge() {
    if (window.VMFirebase) return window.VMFirebase;
    await import("./firebase-client.js");
    return window.VMFirebase;
  }

  function showOffsetCloudStatus(message, type = "info", includeDashboardLink = false) {
    const box = el("offsetCloudStatus");
    if (!box) return;
    box.className = `alert alert-${type} small mt-3 mb-0 vm-no-print`;
    box.textContent = message;
    if (includeDashboardLink) {
      box.append(" ");
      const link = document.createElement("a");
      link.href = "./dashboard.html";
      link.className = "alert-link fw-semibold";
      link.textContent = "View in Dashboard →";
      box.appendChild(link);
    }
  }

  async function handleSaveOffsetPlan() {
    const btn = el("btnSaveOffsetCloud");
    const fallbackEl = el("offsetAuthFallback");
    if (fallbackEl) fallbackEl.innerHTML = "";

    const grossTonnes = getSelectedGrossTonnes();
    if (grossTonnes <= 0) {
      showOffsetCloudStatus("Enter a footprint greater than 0 tCO₂e before saving a plan.", "warning");
      return;
    }

    const reductionPct = Number(el("reductionSlider")?.value || 0);
    const reductionTonnes = grossTonnes * (reductionPct / 100);
    const residualTonnes = Math.max(0, grossTonnes - reductionTonnes);
    const creditsNeeded = Math.ceil(residualTonnes);
    const rateINR = getEffectiveRatePerTonne();
    const annualBudgetINR = creditsNeeded * rateINR;
    const companyName = linkedResult?.metadata.companyName || "My Organization";
    const sourceLabel =
      useManualMode || !linkedResult
        ? "Manual Entry"
        : `Calculator (${linkedResult.metadata.financialYear})`;
    const portfolioLabel = el("sumPortfolioLabel")?.textContent || "Custom Portfolio";

    if (btn) btn.disabled = true;
    try {
      const fb = await getFirebaseBridge();
      let user = fb.auth.currentUser;
      if (!user) {
        user = await fb.signInWithGoogle(fallbackEl);
        if (!user) {
          showOffsetCloudStatus("Sign in with Google to save this plan to your account.", "warning");
          return;
        }
        await fb.ensureUserProfile(user);
      }

      await fb.saveOffsetPlanToCloud({
        companyName,
        sourceLabel,
        grossTonnes: Number(grossTonnes.toFixed(4)),
        reductionPct,
        residualTonnes: Number(residualTonnes.toFixed(4)),
        creditsNeeded,
        portfolioLabel,
        priceTier,
        rateINR: Math.round(rateINR),
        annualBudgetINR: Math.round(annualBudgetINR),
      });
      showOffsetCloudStatus("Offsetting plan saved to your account.", "success", true);
    } catch (err) {
      showOffsetCloudStatus(err?.message || "Could not save plan. Please try again.", "danger");
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();

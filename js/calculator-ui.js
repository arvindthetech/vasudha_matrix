(() => {
  "use strict";

  const STORAGE_KEY = "vm_carbon_calculator_draft_v1";
  const TOTAL_STEPS = 5;

  let currentStep = 1;
  let lastResult = null;
  let scopeChart = null;
  let categoryChart = null;

  const FIELD_IDS = [
    // Org
    "org_companyName",
    "org_sector",
    "org_state",
    "org_period",
    "org_financialYear",
    "org_employees",
    "org_revenueCrore",
    // Scope 1
    "s1_dieselStationaryL",
    "s1_pngQty",
    "s1_pngUnit",
    "s1_lpgQty",
    "s1_lpgUnit",
    "s1_keroseneL",
    "s1_petrolMobileL",
    "s1_dieselMobileL",
    "s1_cngMobileKg",
    "s1_fleetCarKm",
    "s1_fleetVanKm",
    "s1_refrigerantType",
    "s1_refrigerantKg",
    // Scope 2
    "s2_gridElectricity",
    "s2_gridUnit",
    "s2_greenPowerKwh",
    "s2_solarKwh",
    // Scope 3
    "s3_flightDomesticPkm",
    "s3_flightShortPkm",
    "s3_flightLongPkm",
    "s3_railTravelPkm",
    "s3_taxiKm",
    "s3_hotelNights",
    "s3_commuteDaysPerYear",
    "s3_commuteOneWayKm",
    "s3_commuteTwoWheelerCount",
    "s3_commutePetrolCarCount",
    "s3_commuteDieselCarCount",
    "s3_commuteEvCarCount",
    "s3_commuteAutoCount",
    "s3_commuteBusCount",
    "s3_commuteMetroCount",
    "s3_freightRoadTkm",
    "s3_freightRailTkm",
    "s3_freightSeaTkm",
    "s3_freightAirTkm",
    "s3_wasteLandfill",
    "s3_wasteRecycled",
    "s3_wasteUnit",
    "s3_waterSupply",
    "s3_waterUnit",
  ];

  const SAMPLE_DATA = {
    org_companyName: "Sample GreenTech Pvt. Ltd.",
    org_sector: "IT / Services",
    org_state: "Delhi",
    org_period: "annual",
    org_financialYear: "FY2025-26",
    org_employees: "60",
    org_revenueCrore: "12.5",
    s1_dieselStationaryL: "1800",
    s1_pngQty: "0",
    s1_pngUnit: "m3",
    s1_lpgQty: "10",
    s1_lpgUnit: "cyl_19",
    s1_keroseneL: "0",
    s1_petrolMobileL: "2200",
    s1_dieselMobileL: "1400",
    s1_cngMobileKg: "600",
    s1_fleetCarKm: "0",
    s1_fleetVanKm: "0",
    s1_refrigerantType: "r410a",
    s1_refrigerantKg: "1.5",
    s2_gridElectricity: "96000",
    s2_gridUnit: "kwh",
    s2_greenPowerKwh: "15000",
    s2_solarKwh: "18000",
    s3_flightDomesticPkm: "48000",
    s3_flightShortPkm: "12000",
    s3_flightLongPkm: "0",
    s3_railTravelPkm: "18000",
    s3_taxiKm: "6500",
    s3_hotelNights: "85",
    s3_commuteDaysPerYear: "220",
    s3_commuteOneWayKm: "12",
    s3_commuteTwoWheelerCount: "18",
    s3_commutePetrolCarCount: "10",
    s3_commuteDieselCarCount: "4",
    s3_commuteEvCarCount: "3",
    s3_commuteAutoCount: "5",
    s3_commuteBusCount: "8",
    s3_commuteMetroCount: "12",
    s3_freightRoadTkm: "24000",
    s3_freightRailTkm: "8000",
    s3_freightSeaTkm: "0",
    s3_freightAirTkm: "0",
    s3_wasteLandfill: "4.5",
    s3_wasteRecycled: "3.2",
    s3_wasteUnit: "tonne",
    s3_waterSupply: "650",
    s3_waterUnit: "m3",
  };

  function el(id) {
    return document.getElementById(id);
  }

  function formatNum(num, decimals = 2) {
    return Number(num || 0).toLocaleString("en-IN", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
  }

  function getRawFormState() {
    const state = {};
    FIELD_IDS.forEach((id) => {
      const node = el(id);
      if (node) state[id] = node.value;
    });
    return state;
  }

  function applyFormState(state) {
    if (!state || typeof state !== "object") return;
    FIELD_IDS.forEach((id) => {
      const node = el(id);
      if (node && state[id] !== undefined && state[id] !== null) {
        node.value = state[id];
      }
    });
  }

  function readInputsForEngine() {
    const v = (id) => (el(id) ? el(id).value : "");
    return {
      org: {
        companyName: v("org_companyName"),
        sector: v("org_sector"),
        state: v("org_state"),
        period: v("org_period") || "annual",
        financialYear: v("org_financialYear") || "FY2025-26",
        employees: v("org_employees"),
        revenueCrore: v("org_revenueCrore"),
      },
      scope1: {
        dieselStationaryL: v("s1_dieselStationaryL"),
        pngQty: v("s1_pngQty"),
        pngUnit: v("s1_pngUnit") || "m3",
        lpgQty: v("s1_lpgQty"),
        lpgUnit: v("s1_lpgUnit") || "kg",
        keroseneL: v("s1_keroseneL"),
        petrolMobileL: v("s1_petrolMobileL"),
        dieselMobileL: v("s1_dieselMobileL"),
        cngMobileKg: v("s1_cngMobileKg"),
        fleetCarKm: v("s1_fleetCarKm"),
        fleetVanKm: v("s1_fleetVanKm"),
        refrigerantType: v("s1_refrigerantType") || "r410a",
        refrigerantKg: v("s1_refrigerantKg"),
      },
      scope2: {
        gridElectricity: v("s2_gridElectricity"),
        gridUnit: v("s2_gridUnit") || "kwh",
        greenPowerKwh: v("s2_greenPowerKwh"),
        solarKwh: v("s2_solarKwh"),
      },
      scope3: {
        flightDomesticPkm: v("s3_flightDomesticPkm"),
        flightShortPkm: v("s3_flightShortPkm"),
        flightLongPkm: v("s3_flightLongPkm"),
        railTravelPkm: v("s3_railTravelPkm"),
        taxiKm: v("s3_taxiKm"),
        hotelNights: v("s3_hotelNights"),
        commuteDaysPerYear: v("s3_commuteDaysPerYear"),
        commuteOneWayKm: v("s3_commuteOneWayKm"),
        commuteTwoWheelerCount: v("s3_commuteTwoWheelerCount"),
        commutePetrolCarCount: v("s3_commutePetrolCarCount"),
        commuteDieselCarCount: v("s3_commuteDieselCarCount"),
        commuteEvCarCount: v("s3_commuteEvCarCount"),
        commuteAutoCount: v("s3_commuteAutoCount"),
        commuteBusCount: v("s3_commuteBusCount"),
        commuteMetroCount: v("s3_commuteMetroCount"),
        freightRoadTkm: v("s3_freightRoadTkm"),
        freightRailTkm: v("s3_freightRailTkm"),
        freightSeaTkm: v("s3_freightSeaTkm"),
        freightAirTkm: v("s3_freightAirTkm"),
        wasteLandfill: v("s3_wasteLandfill"),
        wasteRecycled: v("s3_wasteRecycled"),
        wasteUnit: v("s3_wasteUnit") || "tonne",
        waterSupply: v("s3_waterSupply"),
        waterUnit: v("s3_waterUnit") || "m3",
      },
    };
  }

  function saveDraft() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(getRawFormState()));
    } catch {
      // Ignore storage quota/private mode errors
    }
  }

  function loadDraft() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      applyFormState(JSON.parse(raw));
      return true;
    } catch {
      return false;
    }
  }

  function validateStep(step) {
    const panel = el(`calc-step-${step}`);
    if (!panel) return true;
    let valid = true;

    panel.querySelectorAll("input[type='number']").forEach((input) => {
      const raw = input.value.trim();
      input.classList.remove("is-invalid");
      if (raw !== "") {
        const val = Number(raw);
        if (!Number.isFinite(val) || val < 0) {
          input.classList.add("is-invalid");
          valid = false;
        }
      }
    });

    if (!valid) {
      const firstInvalid = panel.querySelector(".is-invalid");
      if (firstInvalid) firstInvalid.focus();
    }
    return valid;
  }

  function showStep(step) {
    currentStep = Math.max(1, Math.min(TOTAL_STEPS, step));

    for (let s = 1; s <= TOTAL_STEPS; s++) {
      const panel = el(`calc-step-${s}`);
      const btn = document.querySelector(`[data-step-btn="${s}"]`);
      if (panel) panel.classList.toggle("d-none", s !== currentStep);
      if (btn) {
        btn.classList.toggle("is-active", s === currentStep);
        btn.classList.toggle("is-complete", s < currentStep);
        if (s === currentStep) btn.setAttribute("aria-current", "step");
        else btn.removeAttribute("aria-current");
      }
    }

    const fill = el("calcProgressFill");
    if (fill) {
      fill.style.width = `${(currentStep / TOTAL_STEPS) * 100}%`;
    }

    if (currentStep === 5) {
      runAndRenderResults();
    }

    const topAnchor = el("calculatorTop");
    if (topAnchor) {
      topAnchor.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function renderWarnings(warnings) {
    const box = el("resWarnings");
    if (!box) return;
    if (!warnings || warnings.length === 0) {
      box.classList.add("d-none");
      box.innerHTML = "";
      return;
    }
    box.classList.remove("d-none");
    box.innerHTML = warnings
      .map(
        (w) =>
          `<div class="alert alert-warning mb-2 py-2 px-3 small" role="alert"><strong>Note:</strong> ${escapeHtml(w)}</div>`
      )
      .join("");
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function renderCharts(result) {
    const scopeCanvas = el("scopeChartCanvas");
    const catCanvas = el("categoryChartCanvas");
    if (!window.Chart || !scopeCanvas || !catCanvas) return;

    if (scopeChart) scopeChart.destroy();
    if (categoryChart) categoryChart.destroy();

    const s1 = Number(result.totals.scope1.toFixed(3));
    const s2 = Number(result.totals.scope2.toFixed(3));
    const s3 = Number(result.totals.scope3.toFixed(3));

    scopeChart = new Chart(scopeCanvas, {
      type: "doughnut",
      data: {
        labels: ["Scope 1 (Direct)", "Scope 2 (Electricity)", "Scope 3 (Value Chain)"],
        datasets: [
          {
            data: result.totals.total > 0 ? [s1, s2, s3] : [1, 1, 1],
            backgroundColor: result.totals.total > 0
              ? ["#1b5e20", "#2f7ca3", "#c48a28"]
              : ["#dce5de", "#dce5de", "#dce5de"],
            borderWidth: 2,
            borderColor: "#ffffff",
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: "bottom" },
          tooltip: {
            callbacks: {
              label(ctx) {
                if (result.totals.total <= 0) return " No emissions entered";
                const val = ctx.parsed;
                const pct = ((val / result.totals.total) * 100).toFixed(1);
                return ` ${formatNum(val, 2)} tCO₂e (${pct}%)`;
              },
            },
          },
        },
        cutout: "60%",
      },
    });

    const cats = result.categoryTotals.slice(0, 7);
    const scopeColors = { 1: "#1b5e20", 2: "#2f7ca3", 3: "#c48a28" };

    categoryChart = new Chart(catCanvas, {
      type: "bar",
      data: {
        labels: cats.length ? cats.map((c) => c.category) : ["No data yet"],
        datasets: [
          {
            label: "tCO₂e / year",
            data: cats.length ? cats.map((c) => Number(c.tonnes.toFixed(3))) : [0],
            backgroundColor: cats.length ? cats.map((c) => scopeColors[c.scope]) : ["#dce5de"],
            borderRadius: 6,
          },
        ],
      },
      options: {
        indexAxis: "y",
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => ` ${formatNum(ctx.parsed.x, 2)} tCO₂e/yr`,
            },
          },
        },
        scales: {
          x: {
            beginAtZero: true,
            title: { display: true, text: "tCO₂e / year" },
          },
        },
      },
    });
  }

  function runAndRenderResults() {
    let result;
    try {
      result = window.VMCalculatorEngine.calculateFootprint(readInputsForEngine());
      lastResult = result;
    } catch (err) {
      renderWarnings([err.message || "Please check all numeric fields and try again."]);
      return;
    }

    el("resCompanyTitle").textContent = result.metadata.companyName;
    el("resMetaLine").textContent = `${result.metadata.sector} • ${result.metadata.state} • ${result.metadata.financialYear} (CEA ${result.metadata.gridFactor} kg CO₂/kWh) • Annualized from ${result.metadata.periodLabel}`;

    renderWarnings(result.warnings);

    // KPIs
    el("resTotalTonnes").textContent = formatNum(result.totals.total, 2);
    el("resScope1").textContent = formatNum(result.totals.scope1, 2);
    el("resScope1Pct").textContent = `${formatNum(result.shares.scope1Pct, 1)}% of total`;

    el("resScope2").textContent = formatNum(result.totals.scope2, 2);
    el("resScope2Pct").textContent = `${formatNum(result.shares.scope2Pct, 1)}% of total`;

    const mktEl = el("resScope2MarketNote");
    if (mktEl) {
      if (result.totals.hasMarketBased) {
        mktEl.textContent = `Market-based: ${formatNum(result.totals.scope2MarketBased, 2)} tCO₂e (${formatNum(result.totals.renewableEnergySharePct, 1)}% RE share)`;
        mktEl.classList.remove("d-none");
      } else {
        mktEl.classList.add("d-none");
      }
    }

    el("resScope3").textContent = formatNum(result.totals.scope3, 2);
    el("resScope3Pct").textContent = `${formatNum(result.shares.scope3Pct, 1)}% of total`;

    // Intensity metrics
    el("resIntEmp12").textContent =
      result.intensities.scope12PerEmployee !== null
        ? `${formatNum(result.intensities.scope12PerEmployee, 2)} tCO₂e`
        : "—";
    el("resIntEmpAll").textContent =
      result.intensities.totalPerEmployee !== null
        ? `${formatNum(result.intensities.totalPerEmployee, 2)} tCO₂e (incl. S3)`
        : "Add employee count in Step 1";
    el("resIntRev12").textContent =
      result.intensities.scope12PerCroreINR !== null
        ? `${formatNum(result.intensities.scope12PerCroreINR, 2)} tCO₂e`
        : "—";
    el("resIntRevAll").textContent =
      result.intensities.totalPerCroreINR !== null
        ? `${formatNum(result.intensities.totalPerCroreINR, 2)} tCO₂e (incl. S3)`
        : "Add annual turnover (₹ crore) in Step 1";

    // Equivalents
    el("resEqCarKm").textContent = formatNum(result.equivalents.carKm, 0);
    el("resEqHomes").textContent = formatNum(result.equivalents.homesPerYear, 1);
    el("resEqTrees").textContent = formatNum(result.equivalents.treesPerYear, 0);

    // Recommendations
    const recsEl = el("resRecommendations");
    if (result.recommendations.length === 0) {
      recsEl.innerHTML =
        '<p class="text-muted mb-0">Enter at least one emission activity in Steps 2–4 to receive tailored reduction recommendations.</p>';
    } else {
      recsEl.innerHTML = result.recommendations
        .map((rec) => {
          const badgeClass = `vm-rec-badge--${rec.priority.toLowerCase()}`;
          return `
            <div class="vm-rec-card">
              <div class="d-flex flex-wrap align-items-center gap-2 mb-1">
                <span class="vm-rec-badge ${badgeClass}">${escapeHtml(rec.priority)}</span>
                <span class="small fw-semibold" style="color: var(--vm-text-muted);">${escapeHtml(rec.area)}</span>
              </div>
              <h3 class="h6 fw-bold mb-1" style="color: var(--vm-green-900);">${escapeHtml(rec.title)}</h3>
              <p class="small mb-0" style="color: var(--vm-text-muted);">${escapeHtml(rec.detail)}</p>
            </div>
          `;
        })
        .join("");
    }

    // Breakdown table
    const tbody = el("resBreakdownBody");
    if (result.lineItems.length === 0) {
      tbody.innerHTML =
        '<tr><td colspan="6" class="text-center text-muted py-4">No emissions data entered yet. Use Previous or Load Sample Data.</td></tr>';
    } else {
      tbody.innerHTML = result.lineItems
        .map(
          (item) => `
          <tr>
            <td><span class="vm-scope-chip vm-scope-chip--${item.scope}">Scope ${item.scope}</span></td>
            <td>${escapeHtml(item.category)}</td>
            <td>${escapeHtml(item.label)}</td>
            <td class="text-end">${formatNum(item.annualQty, 1)} ${escapeHtml(item.unit)}</td>
            <td class="text-end">${escapeHtml(item.efValue)}</td>
            <td class="text-end fw-semibold">${formatNum(item.emissionsTonnes, 3)}</td>
          </tr>
        `
        )
        .join("");
    }

    // Methodology metadata
    el("resMethodMeta").textContent = `${window.VMEmissionFactors.METADATA.primaryStandards} • Electricity: ${result.metadata.gridSource} • Fuels/Travel/Waste: ${window.VMEmissionFactors.METADATA.fuelAndTravelSource} • ${result.metadata.gwpBasis}.`;

    renderCharts(result);
  }

  function downloadCsv() {
    if (!lastResult) runAndRenderResults();
    if (!lastResult) return;

    const csv = window.VMCalculatorEngine.generateCsv(lastResult);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const safeName = lastResult.metadata.companyName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "vasudha-matrix";
    link.href = url;
    link.download = `${safeName}-${lastResult.metadata.financialYear}-carbon-report.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  function updateGridHint() {
    const fy = el("org_financialYear")?.value || "FY2025-26";
    const info = window.VMEmissionFactors.INDIA_GRID_FACTORS[fy];
    const hint = el("gridFactorHint");
    if (hint && info) {
      hint.textContent = `${info.source} — ${info.note}`;
    }
  }

  function updateGridUnitLabels() {
    const unit = el("s2_gridUnit")?.value === "mwh" ? "MWh" : "kWh";
    document.querySelectorAll("[data-s2-unit-label]").forEach((node) => {
      node.textContent = unit;
    });
  }

  function init() {
    const form = el("vmCalcForm");
    if (!form) return;

    loadDraft();
    updateGridHint();
    updateGridUnitLabels();

    // Auto-save on input change
    form.addEventListener("input", () => saveDraft());
    form.addEventListener("change", (event) => {
      if (event.target.id === "org_financialYear") updateGridHint();
      if (event.target.id === "s2_gridUnit") updateGridUnitLabels();
      saveDraft();
    });

    // Step indicator clicks
    document.querySelectorAll("[data-step-btn]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = Number(btn.getAttribute("data-step-btn"));
        if (target > currentStep && !validateStep(currentStep)) return;
        showStep(target);
      });
    });

    // Next / Prev buttons
    document.querySelectorAll("[data-calc-next]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!validateStep(currentStep)) return;
        showStep(currentStep + 1);
      });
    });

    document.querySelectorAll("[data-calc-prev]").forEach((btn) => {
      btn.addEventListener("click", () => showStep(currentStep - 1));
    });

    // Load Sample Data
    el("btnLoadSample")?.addEventListener("click", () => {
      applyFormState(SAMPLE_DATA);
      updateGridHint();
      updateGridUnitLabels();
      saveDraft();
      const notice = el("calcBannerNotice");
      if (notice) {
        notice.textContent =
          "Loaded sample data for a 60-person Delhi IT/Services business. Step through or jump straight to Results.";
        notice.classList.remove("d-none");
      }
    });

    // Jump to sample results
    el("btnSampleResults")?.addEventListener("click", () => {
      applyFormState(SAMPLE_DATA);
      updateGridHint();
      updateGridUnitLabels();
      saveDraft();
      showStep(5);
    });

    // Reset all
    el("btnResetCalc")?.addEventListener("click", () => {
      form.reset();
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {
        // ignore
      }
      updateGridHint();
      updateGridUnitLabels();
      showStep(1);
    });

    // Export CSV & Print PDF
    el("btnExportCsv")?.addEventListener("click", downloadCsv);
    el("btnPrintReport")?.addEventListener("click", () => window.print());

    // Save to Account (deferred Google Sign-In if signed out)
    el("btnSaveCalcCloud")?.addEventListener("click", handleSaveCalculation);

    showStep(1);
    maybeLoadCalculationFromQuery();
  }

  function nestedInputsToFlatState(inputs) {
    if (!inputs || typeof inputs !== "object") return {};
    if (!inputs.org && !inputs.scope1 && !inputs.scope2 && !inputs.scope3) {
      return inputs;
    }
    const o = inputs.org || {};
    const s1 = inputs.scope1 || {};
    const s2 = inputs.scope2 || {};
    const s3 = inputs.scope3 || {};
    return {
      org_companyName: o.companyName ?? "",
      org_sector: o.sector ?? "",
      org_state: o.state ?? "",
      org_period: o.period ?? "annual",
      org_financialYear: o.financialYear ?? "FY2025-26",
      org_employees: o.employees ?? "",
      org_revenueCrore: o.revenueCrore ?? "",
      s1_dieselStationaryL: s1.dieselStationaryL ?? "",
      s1_pngQty: s1.pngQty ?? "",
      s1_pngUnit: s1.pngUnit ?? "m3",
      s1_lpgQty: s1.lpgQty ?? "",
      s1_lpgUnit: s1.lpgUnit ?? "kg",
      s1_keroseneL: s1.keroseneL ?? "",
      s1_petrolMobileL: s1.petrolMobileL ?? "",
      s1_dieselMobileL: s1.dieselMobileL ?? "",
      s1_cngMobileKg: s1.cngMobileKg ?? "",
      s1_fleetCarKm: s1.fleetCarKm ?? "",
      s1_fleetVanKm: s1.fleetVanKm ?? "",
      s1_refrigerantType: s1.refrigerantType ?? "r410a",
      s1_refrigerantKg: s1.refrigerantKg ?? "",
      s2_gridElectricity: s2.gridElectricity ?? "",
      s2_gridUnit: s2.gridUnit ?? "kwh",
      s2_greenPowerKwh: s2.greenPowerKwh ?? "",
      s2_solarKwh: s2.solarKwh ?? "",
      s3_flightDomesticPkm: s3.flightDomesticPkm ?? "",
      s3_flightShortPkm: s3.flightShortPkm ?? "",
      s3_flightLongPkm: s3.flightLongPkm ?? "",
      s3_railTravelPkm: s3.railTravelPkm ?? "",
      s3_taxiKm: s3.taxiKm ?? "",
      s3_hotelNights: s3.hotelNights ?? "",
      s3_commuteDaysPerYear: s3.commuteDaysPerYear ?? "",
      s3_commuteOneWayKm: s3.commuteOneWayKm ?? "",
      s3_commuteTwoWheelerCount: s3.commuteTwoWheelerCount ?? "",
      s3_commutePetrolCarCount: s3.commutePetrolCarCount ?? "",
      s3_commuteDieselCarCount: s3.commuteDieselCarCount ?? "",
      s3_commuteEvCarCount: s3.commuteEvCarCount ?? "",
      s3_commuteAutoCount: s3.commuteAutoCount ?? "",
      s3_commuteBusCount: s3.commuteBusCount ?? "",
      s3_commuteMetroCount: s3.commuteMetroCount ?? "",
      s3_freightRoadTkm: s3.freightRoadTkm ?? "",
      s3_freightRailTkm: s3.freightRailTkm ?? "",
      s3_freightSeaTkm: s3.freightSeaTkm ?? "",
      s3_freightAirTkm: s3.freightAirTkm ?? "",
      s3_wasteLandfill: s3.wasteLandfill ?? "",
      s3_wasteRecycled: s3.wasteRecycled ?? "",
      s3_wasteUnit: s3.wasteUnit ?? "tonne",
      s3_waterSupply: s3.waterSupply ?? "",
      s3_waterUnit: s3.waterUnit ?? "m3",
    };
  }

  async function getFirebaseBridge() {
    if (window.VMFirebase) return window.VMFirebase;
    await import("./firebase-client.js");
    return window.VMFirebase;
  }

  function showCalcCloudStatus(message, type = "info", includeDashboardLink = false) {
    const box = el("calcCloudStatus");
    if (!box) return;
    box.className = `alert alert-${type} small mb-3 vm-no-print`;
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

  async function handleSaveCalculation() {
    const btn = el("btnSaveCalcCloud");
    const fallbackEl = el("calcAuthFallback");
    if (fallbackEl) fallbackEl.innerHTML = "";
    if (!lastResult) runAndRenderResults();
    if (!lastResult) return;

    if (btn) btn.disabled = true;
    try {
      const fb = await getFirebaseBridge();
      let user = fb.auth.currentUser;
      if (!user) {
        user = await fb.signInWithGoogle(fallbackEl);
        if (!user) {
          showCalcCloudStatus("Sign in with Google to save this report to your account.", "warning");
          return;
        }
        await fb.ensureUserProfile(user);
      }

      const rawInputs = readInputsForEngine();
      await fb.saveCalculationToCloud(lastResult, rawInputs);
      showCalcCloudStatus("Calculation saved to your account.", "success", true);
    } catch (err) {
      const msg = err?.message || "Could not save calculation. Please try again.";
      showCalcCloudStatus(msg, "danger");
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  async function maybeLoadCalculationFromQuery() {
    const params = new URLSearchParams(window.location.search);
    const calcId = params.get("load");
    if (!calcId) return;

    try {
      const fb = await getFirebaseBridge();
      const user = await new Promise((resolve) => {
        const unsub = fb.onAuthStateChanged(fb.auth, (u) => {
          unsub();
          resolve(u);
        });
      });

      if (!user) {
        const notice = el("calcBannerNotice");
        if (notice) {
          notice.textContent = "Please sign in with Google to open a saved report.";
          notice.classList.remove("d-none");
        }
        return;
      }

      const doc = await fb.getCalculationById(calcId);
      if (!doc || !doc.inputs) {
        const notice = el("calcBannerNotice");
        if (notice) {
          notice.textContent = "That saved calculation could not be found or is unavailable.";
          notice.classList.remove("d-none");
        }
        return;
      }

      applyFormState(nestedInputsToFlatState(doc.inputs));
      updateGridHint();
      updateGridUnitLabels();
      saveDraft();
      showStep(5);
      showCalcCloudStatus(
        `Loaded saved report for ${doc.companyName || "your organization"} (${doc.financialYear || ""}).`,
        "info",
        true
      );
    } catch (err) {
      console.error("Failed to load saved calculation:", err);
      const notice = el("calcBannerNotice");
      if (notice) {
        notice.textContent = "Could not load the saved report. Please verify you are signed in to the right account.";
        notice.classList.remove("d-none");
      }
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();

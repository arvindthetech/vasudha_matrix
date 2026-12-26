(() => {
  "use strict";

  const F = window.VMEmissionFactors;

  function toNonNegativeNumber(val) {
    if (val === "" || val === null || val === undefined) return 0;
    const num = Number(val);
    if (!Number.isFinite(num) || num < 0) {
      throw new Error(`Invalid non-negative value: ${val}`);
    }
    return num;
  }

  function addLineItem(items, factor, rawQty, multiplier, overrideUnitLabel) {
    const qty = toNonNegativeNumber(rawQty);
    if (qty <= 0) return;

    const annualQty = qty * multiplier;
    const emissionsKg = annualQty * factor.value;
    const emissionsTonnes = emissionsKg / 1000;

    items.push({
      id: factor.id,
      scope: factor.scope,
      category: factor.category,
      label: factor.label,
      annualQty,
      unit: overrideUnitLabel || factor.unit,
      efValue: factor.value,
      efSource: factor.source,
      emissionsKg,
      emissionsTonnes,
    });
  }

  function buildRecommendations(scopeTotals, categoryTotals, totalTonnes, inputs) {
    const recs = [];
    if (totalTonnes <= 0) return recs;

    const topCats = [...categoryTotals].sort((a, b) => b.tonnes - a.tonnes);
    const pct = (val) => (totalTonnes > 0 ? (val / totalTonnes) * 100 : 0);

    if (pct(scopeTotals.scope2) >= 25) {
      recs.push({
        priority: "High",
        area: "Electricity (Scope 2)",
        title: "Shift to Renewable Power & Cut Peak Load",
        detail:
          "Grid electricity is a major driver of your footprint. Evaluate rooftop solar, green tariffs / open-access PPAs, BEE 5-star HVAC upgrades, LED lighting, and power-factor optimization.",
      });
    }

    const stationary = categoryTotals.find((c) => c.category === "Stationary Combustion");
    if (stationary && pct(stationary.tonnes) >= 15) {
      recs.push({
        priority: "High",
        area: "Stationary Fuels (Scope 1)",
        title: "Reduce DG Set & Boiler Fuel Dependence",
        detail:
          "Transition backup power from diesel DG sets to battery energy storage (BESS) or hybrid solar microgrids, and schedule regular burner/boiler tuning to cut fuel losses.",
      });
    }

    const mobile = categoryTotals.find((c) => c.category === "Mobile Combustion");
    if (mobile && pct(mobile.tonnes) >= 10) {
      recs.push({
        priority: "Medium",
        area: "Company Fleet (Scope 1)",
        title: "Electrify Fleet & Optimize Routes",
        detail:
          "Transition light commercial vehicles and cars to EVs where duty cycles fit, maintain tire pressure, enforce eco-driving, and consolidate delivery routes.",
      });
    }

    const refs = categoryTotals.find((c) => c.category === "Fugitive Refrigerants");
    if (refs && refs.tonnes > 0.5) {
      recs.push({
        priority: "High",
        area: "Refrigerants (Scope 1)",
        title: "Run Preventive AC Leak Detection",
        detail:
          "Even small leaks of R-410A or R-404A cause outsized warming impact. Perform quarterly coil/valve checks and prefer lower-GWP R-32 units when replacing equipment.",
      });
    }

    const travel = categoryTotals.find((c) => c.category === "Business Travel");
    if (travel && pct(travel.tonnes) >= 10) {
      recs.push({
        priority: "Medium",
        area: "Business Travel (Scope 3)",
        title: "Replace Short Flights with Rail or Virtual Meetings",
        detail:
          "Domestic aviation carries ~7× the emissions per passenger-km of rail. Adopt a virtual-first meeting policy and prioritize trains for intercity routes under 500–700 km.",
      });
    }

    const freight = categoryTotals.find((c) => c.category === "Freight & Logistics");
    if (freight && pct(freight.tonnes) >= 10) {
      recs.push({
        priority: "Medium",
        area: "Freight & Logistics (Scope 3)",
        title: "Optimize Loads & Shift Modes",
        detail:
          "Move non-urgent cargo from air/road toward rail or coastal shipping, improve truck fill-rates, and request carrier-level emissions reports.",
      });
    }

    const commute = categoryTotals.find((c) => c.category === "Employee Commute");
    if (commute && pct(commute.tonnes) >= 10) {
      recs.push({
        priority: "Low",
        area: "Employee Commute (Scope 3)",
        title: "Support Hybrid Work & Cleaner Commutes",
        detail:
          "Offer hybrid/WFH days, metro/bus passes, EV two-wheeler/car charging points, or office carpooling incentives.",
      });
    }

    const waste = categoryTotals.find((c) => c.category === "Waste & Water");
    if (waste && waste.tonnes > 0.2) {
      recs.push({
        priority: "Low",
        area: "Waste & Water (Scope 3)",
        title: "Divert Organic & Recyclable Waste from Landfill",
        detail:
          "Segregate waste at source, compost wet organic waste on-site or via partners, and send dry streams (paper, plastic, metal, e-waste) to authorized recyclers.",
      });
    }

    if (recs.length === 0 && topCats.length > 0) {
      recs.push({
        priority: "Medium",
        area: topCats[0].category,
        title: `Focus First on ${topCats[0].category}`,
        detail:
          "This is your largest emissions source. Start by tracking monthly meter/bill data consistently and setting a realistic 10–15% annual reduction target.",
      });
    }

    if (inputs.org && inputs.org.solarKwh > 0) {
      recs.push({
        priority: "Positive",
        area: "On-site Solar",
        title: "Great Progress on Self-Generated Renewables",
        detail:
          "Your self-consumed rooftop solar displaces grid electricity with zero Scope 2 emissions. Keep net-meter logs for sustainability disclosures.",
      });
    }

    return recs.slice(0, 5);
  }

  function calculateFootprint(inputs) {
    const warnings = [];
    const org = inputs.org || {};
    const periodKey = F.PERIOD_MULTIPLIERS[org.period] ? org.period : "annual";
    const multiplier = F.PERIOD_MULTIPLIERS[periodKey].multiplier;

    const fyKey = F.INDIA_GRID_FACTORS[org.financialYear] ? org.financialYear : "FY2025-26";
    const gridFactor = F.INDIA_GRID_FACTORS[fyKey];

    if (org.state && F.OFF_GRID_REGIONS.has(org.state)) {
      warnings.push(
        `${org.state} is not connected to the integrated Indian national grid; the CEA national factor (${gridFactor.value} kg CO₂/kWh) may understate off-grid diesel generation.`
      );
    }

    const lineItems = [];

    // --- Scope 1 ---
    const s1 = inputs.scope1 || {};
    addLineItem(lineItems, F.FACTORS.s1_diesel_stationary, s1.dieselStationaryL, multiplier);

    // PNG supports m3 or kWh (Gross CV)
    const pngQty = toNonNegativeNumber(s1.pngQty);
    if (pngQty > 0) {
      const pngFactor = s1.pngUnit === "kwh" ? F.FACTORS.s1_png_kwh : F.FACTORS.s1_png_m3;
      addLineItem(lineItems, pngFactor, pngQty, multiplier);
    }

    // LPG supports kg, domestic cylinders (14.2 kg), commercial cylinders (19 kg)
    const lpgQty = toNonNegativeNumber(s1.lpgQty);
    if (lpgQty > 0) {
      let lpgKg = lpgQty;
      if (s1.lpgUnit === "cyl_14") lpgKg = lpgQty * F.UNIT_CONVERSIONS.lpgDomesticCylinderKg;
      else if (s1.lpgUnit === "cyl_19") lpgKg = lpgQty * F.UNIT_CONVERSIONS.lpgCommercialCylinderKg;
      addLineItem(lineItems, F.FACTORS.s1_lpg_kg, lpgKg, multiplier, "kg");
    }

    addLineItem(lineItems, F.FACTORS.s1_kerosene, s1.keroseneL, multiplier);
    addLineItem(lineItems, F.FACTORS.s1_petrol_mobile, s1.petrolMobileL, multiplier);
    addLineItem(lineItems, F.FACTORS.s1_diesel_mobile, s1.dieselMobileL, multiplier);
    addLineItem(lineItems, F.FACTORS.s1_cng_mobile, s1.cngMobileKg, multiplier);
    addLineItem(lineItems, F.FACTORS.s1_fleet_car_km, s1.fleetCarKm, multiplier);
    addLineItem(lineItems, F.FACTORS.s1_fleet_van_km, s1.fleetVanKm, multiplier);

    // Refrigerants
    const refQty = toNonNegativeNumber(s1.refrigerantKg);
    if (refQty > 0) {
      const refMap = {
        r32: F.FACTORS.s1_ref_r32,
        r134a: F.FACTORS.s1_ref_r134a,
        r410a: F.FACTORS.s1_ref_r410a,
        r407c: F.FACTORS.s1_ref_r407c,
        r404a: F.FACTORS.s1_ref_r404a,
      };
      const refFactor = refMap[s1.refrigerantType] || F.FACTORS.s1_ref_r410a;
      addLineItem(lineItems, refFactor, refQty, multiplier);
    }

    // --- Scope 2 ---
    const s2 = inputs.scope2 || {};
    const rawGrid = toNonNegativeNumber(s2.gridElectricity);
    const gridKwhPerPeriod = s2.gridUnit === "mwh" ? rawGrid * F.UNIT_CONVERSIONS.mwhToKwh : rawGrid;
    const annualGridKwh = gridKwhPerPeriod * multiplier;

    const rawGreen = toNonNegativeNumber(s2.greenPowerKwh);
    const annualGreenKwh = (s2.gridUnit === "mwh" ? rawGreen * F.UNIT_CONVERSIONS.mwhToKwh : rawGreen) * multiplier;
    if (annualGreenKwh > annualGridKwh && annualGridKwh > 0) {
      warnings.push(
        "Contracted renewable / green power exceeds total grid electricity entered; market-based Scope 2 has been capped at 0 tCO₂e."
      );
    }

    const solarRaw = toNonNegativeNumber(s2.solarKwh);
    const annualSolarKwh = (s2.gridUnit === "mwh" ? solarRaw * F.UNIT_CONVERSIONS.mwhToKwh : solarRaw) * multiplier;

    const locationBasedKg = annualGridKwh * gridFactor.value;
    const locationBasedTonnes = locationBasedKg / 1000;

    const netGridKwh = Math.max(0, annualGridKwh - annualGreenKwh);
    const marketBasedTonnes = (netGridKwh * gridFactor.value) / 1000;

    if (annualGridKwh > 0) {
      lineItems.push({
        id: "s2_grid_electricity",
        scope: 2,
        category: "Purchased Electricity",
        label: `Grid Electricity (Location-based, ${fyKey})`,
        annualQty: annualGridKwh,
        unit: "kWh",
        efValue: gridFactor.value,
        efSource: gridFactor.source,
        emissionsKg: locationBasedKg,
        emissionsTonnes: locationBasedTonnes,
      });
    }

    // --- Scope 3 ---
    const s3 = inputs.scope3 || {};
    addLineItem(lineItems, F.FACTORS.s3_flight_domestic, s3.flightDomesticPkm, multiplier);
    addLineItem(lineItems, F.FACTORS.s3_flight_short, s3.flightShortPkm, multiplier);
    addLineItem(lineItems, F.FACTORS.s3_flight_long, s3.flightLongPkm, multiplier);
    addLineItem(lineItems, F.FACTORS.s3_rail_travel, s3.railTravelPkm, multiplier);
    addLineItem(lineItems, F.FACTORS.s3_taxi_km, s3.taxiKm, multiplier);
    addLineItem(lineItems, F.FACTORS.s3_hotel_night, s3.hotelNights, multiplier);

    // Commute helper (always treated as annual working days if entered in annual commute block)
    const commDays = toNonNegativeNumber(s3.commuteDaysPerYear);
    const commOneWayKm = toNonNegativeNumber(s3.commuteOneWayKm);
    const commFactorByKey = {
      commutePetrolCarCount: F.FACTORS.s3_commute_petrol_car,
      commuteDieselCarCount: F.FACTORS.s3_commute_diesel_car,
      commuteEvCarCount: F.FACTORS.s3_commute_ev_car,
      commuteTwoWheelerCount: F.FACTORS.s3_commute_two_wheeler,
      commuteAutoCount: F.FACTORS.s3_commute_auto,
      commuteBusCount: F.FACTORS.s3_commute_bus,
      commuteMetroCount: F.FACTORS.s3_commute_metro,
    };
    Object.entries(commFactorByKey).forEach(([field, factor]) => {
      const empCount = toNonNegativeNumber(s3[field]);
      if (empCount > 0 && commDays > 0 && commOneWayKm > 0) {
        const annualPkm = empCount * commOneWayKm * 2 * commDays;
        // Commute is already annualized via working days per year
        addLineItem(lineItems, factor, annualPkm, 1);
      }
    });

    // Freight
    addLineItem(lineItems, F.FACTORS.s3_freight_road, s3.freightRoadTkm, multiplier);
    addLineItem(lineItems, F.FACTORS.s3_freight_rail, s3.freightRailTkm, multiplier);
    addLineItem(lineItems, F.FACTORS.s3_freight_sea, s3.freightSeaTkm, multiplier);
    addLineItem(lineItems, F.FACTORS.s3_freight_air, s3.freightAirTkm, multiplier);

    // Waste & Water
    const landfillRaw = toNonNegativeNumber(s3.wasteLandfill);
    if (landfillRaw > 0) {
      const landfillTonnes = s3.wasteUnit === "kg" ? landfillRaw / F.UNIT_CONVERSIONS.tonneToKg : landfillRaw;
      addLineItem(lineItems, F.FACTORS.s3_waste_landfill, landfillTonnes, multiplier, "tonne");
    }

    const recycledRaw = toNonNegativeNumber(s3.wasteRecycled);
    if (recycledRaw > 0) {
      const recycledTonnes = s3.wasteUnit === "kg" ? recycledRaw / F.UNIT_CONVERSIONS.tonneToKg : recycledRaw;
      addLineItem(lineItems, F.FACTORS.s3_waste_recycled, recycledTonnes, multiplier, "tonne");
    }

    const waterRaw = toNonNegativeNumber(s3.waterSupply);
    if (waterRaw > 0) {
      const waterM3 = s3.waterUnit === "litre" ? waterRaw * F.UNIT_CONVERSIONS.litresToM3 : waterRaw;
      addLineItem(lineItems, F.FACTORS.s3_water_supply, waterM3, multiplier, "m³");
    }

    // --- Aggregations ---
    const scope1Tonnes = lineItems
      .filter((i) => i.scope === 1)
      .reduce((sum, i) => sum + i.emissionsTonnes, 0);
    const scope2Tonnes = locationBasedTonnes;
    const scope3Tonnes = lineItems
      .filter((i) => i.scope === 3)
      .reduce((sum, i) => sum + i.emissionsTonnes, 0);
    const totalTonnes = scope1Tonnes + scope2Tonnes + scope3Tonnes;

    const categoryMap = new Map();
    lineItems.forEach((item) => {
      const key = `${item.scope}::${item.category}`;
      const existing = categoryMap.get(key) || {
        scope: item.scope,
        category: item.category,
        tonnes: 0,
      };
      existing.tonnes += item.emissionsTonnes;
      categoryMap.set(key, existing);
    });
    const categoryTotals = Array.from(categoryMap.values()).sort((a, b) => b.tonnes - a.tonnes);

    const employees = toNonNegativeNumber(org.employees);
    const revenueCrore = toNonNegativeNumber(org.revenueCrore);

    const totalEnergyKwh = annualGridKwh + annualSolarKwh;
    const renewableEnergySharePct =
      totalEnergyKwh > 0
        ? Math.min(100, ((annualSolarKwh + Math.min(annualGreenKwh, annualGridKwh)) / totalEnergyKwh) * 100)
        : 0;

    return {
      metadata: {
        calculatedAt: new Date().toISOString(),
        companyName: (org.companyName || "").trim() || "Your Organization",
        sector: org.sector || "Not specified",
        state: org.state || "Not specified",
        period: periodKey,
        periodLabel: F.PERIOD_MULTIPLIERS[periodKey].label,
        multiplier,
        financialYear: fyKey,
        gridFactor: gridFactor.value,
        gridSource: gridFactor.source,
        gwpBasis: F.METADATA.gwpBasis,
        datasetVersion: F.METADATA.datasetVersion,
      },
      totals: {
        scope1: scope1Tonnes,
        scope2: scope2Tonnes,
        scope2MarketBased: marketBasedTonnes,
        hasMarketBased: annualGreenKwh > 0,
        scope3: scope3Tonnes,
        total: totalTonnes,
        scope1And2: scope1Tonnes + scope2Tonnes,
        annualGridKwh,
        annualSolarKwh,
        annualGreenKwh,
        renewableEnergySharePct,
      },
      shares: {
        scope1Pct: totalTonnes > 0 ? (scope1Tonnes / totalTonnes) * 100 : 0,
        scope2Pct: totalTonnes > 0 ? (scope2Tonnes / totalTonnes) * 100 : 0,
        scope3Pct: totalTonnes > 0 ? (scope3Tonnes / totalTonnes) * 100 : 0,
      },
      intensities: {
        scope12PerEmployee: employees > 0 ? (scope1Tonnes + scope2Tonnes) / employees : null,
        totalPerEmployee: employees > 0 ? totalTonnes / employees : null,
        scope12PerCroreINR: revenueCrore > 0 ? (scope1Tonnes + scope2Tonnes) / revenueCrore : null,
        totalPerCroreINR: revenueCrore > 0 ? totalTonnes / revenueCrore : null,
      },
      equivalents: {
        // Illustrative reference conversions (clearly disclosed in UI)
        // Average petrol car km = totalTonnes * 1000 / 0.16591 (DESNZ 2026 avg car)
        carKm: totalTonnes > 0 ? (totalTonnes * 1000) / 0.16591 : 0,
        // Mature trees absorption illustrative assumption: ~22 kg CO2/tree/year
        treesPerYear: totalTonnes > 0 ? (totalTonnes * 1000) / 22 : 0,
        // Indian household electricity illustrative benchmark: ~1,200 kWh/yr * 0.675 kg/kWh ≈ 0.81 tCO2/yr
        homesPerYear: totalTonnes > 0 ? totalTonnes / (1200 * gridFactor.value / 1000) : 0,
      },
      categoryTotals,
      lineItems,
      recommendations: buildRecommendations(
        { scope1: scope1Tonnes, scope2: scope2Tonnes, scope3: scope3Tonnes },
        categoryTotals,
        totalTonnes,
        { org: { solarKwh: annualSolarKwh } }
      ),
      warnings,
    };
  }

  function escapeCsv(value) {
    const str = String(value ?? "");
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  function generateCsv(result) {
    const lines = [
      ["Vasudha Matrix Carbon Footprint Report"],
      ["Company", result.metadata.companyName],
      ["Sector", result.metadata.sector],
      ["State / UT", result.metadata.state],
      ["Financial Year", result.metadata.financialYear],
      ["Reporting Period Input", result.metadata.periodLabel],
      ["Grid Factor (kg CO2/kWh)", result.metadata.gridFactor],
      ["Grid Source", result.metadata.gridSource],
      ["GWP Basis", result.metadata.gwpBasis],
      ["Calculated At", result.metadata.calculatedAt],
      [],
      ["Scope", "Category", "Activity", "Annual Quantity", "Unit", "Emission Factor (kg CO2e/unit)", "Emissions (kg CO2e)", "Emissions (tCO2e)", "Factor Source"],
    ];

    result.lineItems.forEach((item) => {
      lines.push([
        `Scope ${item.scope}`,
        item.category,
        item.label,
        item.annualQty.toFixed(2),
        item.unit,
        item.efValue,
        item.emissionsKg.toFixed(2),
        item.emissionsTonnes.toFixed(4),
        item.efSource,
      ]);
    });

    lines.push([]);
    lines.push(["Summary", "", "", "", "", "", "", "tCO2e/year", ""]);
    lines.push(["Scope 1 Total", "", "", "", "", "", "", result.totals.scope1.toFixed(4), ""]);
    lines.push(["Scope 2 Total (Location-based)", "", "", "", "", "", "", result.totals.scope2.toFixed(4), ""]);
    if (result.totals.hasMarketBased) {
      lines.push(["Scope 2 Total (Market-based, informational)", "", "", "", "", "", "", result.totals.scope2MarketBased.toFixed(4), ""]);
    }
    lines.push(["Scope 3 Total", "", "", "", "", "", "", result.totals.scope3.toFixed(4), ""]);
    lines.push(["Grand Total (Location-based)", "", "", "", "", "", "", result.totals.total.toFixed(4), ""]);

    return lines.map((row) => row.map(escapeCsv).join(",")).join("\n");
  }

  window.VMCalculatorEngine = {
    calculateFootprint,
    generateCsv,
    toNonNegativeNumber,
  };
})();

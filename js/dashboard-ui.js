import {
  auth,
  onAuthStateChanged,
  signInWithGoogle,
  getUserProfile,
  listUserCalculations,
  deleteCalculationById,
  listUserOffsetPlans,
  deleteOffsetPlanById,
} from "./firebase-client.js";

let historyChart = null;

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

function formatDate(ts) {
  if (!ts || !ts.seconds) return "—";
  return new Date(ts.seconds * 1000).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatNum(val, decimals = 2) {
  return Number(val || 0).toLocaleString("en-IN", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function formatINR(val) {
  return `₹${Math.round(val || 0).toLocaleString("en-IN")}`;
}

function renderChart(calculations) {
  const canvas = el("dashHistoryChart");
  if (!canvas || !window.Chart) return;
  if (historyChart) historyChart.destroy();

  const ordered = [...calculations].reverse();
  const labels = ordered.length
    ? ordered.map((c) => `${c.financialYear} (${formatDate(c.createdAt)})`)
    : ["No saved reports yet"];

  historyChart = new Chart(canvas, {
    type: "bar",
    data: {
      labels,
      datasets: [
        {
          label: "Scope 1",
          data: ordered.length ? ordered.map((c) => Number(c.totals?.scope1 || 0)) : [0],
          backgroundColor: "#1b5e20",
          borderRadius: 4,
        },
        {
          label: "Scope 2",
          data: ordered.length ? ordered.map((c) => Number(c.totals?.scope2 || 0)) : [0],
          backgroundColor: "#2f7ca3",
          borderRadius: 4,
        },
        {
          label: "Scope 3",
          data: ordered.length ? ordered.map((c) => Number(c.totals?.scope3 || 0)) : [0],
          backgroundColor: "#c48a28",
          borderRadius: 4,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: { stacked: true },
        y: {
          stacked: true,
          beginAtZero: true,
          title: { display: true, text: "tCO₂e / year" },
        },
      },
      plugins: {
        legend: { position: "bottom" },
      },
    },
  });
}

async function loadDashboard(user) {
  const errBox = el("dashError");
  errBox.classList.add("d-none");

  try {
    const [profile, calculations, plans] = await Promise.all([
      getUserProfile(user.uid),
      listUserCalculations(user.uid),
      listUserOffsetPlans(user.uid),
    ]);

    const name = profile?.companyName || user.displayName || user.email;
    el("dashSubtitle").textContent = `Welcome back, ${name}. Here are your saved reports and offsetting plans.`;

    el("dashCalcCount").textContent = String(calculations.length);
    el("dashOffsetCount").textContent = String(plans.length);

    if (calculations.length > 0) {
      const latest = calculations[0];
      el("dashLatestTotal").textContent = `${formatNum(latest.totals?.total)} tCO₂e`;
      el("dashLatestMeta").textContent = `${latest.financialYear} • saved ${formatDate(latest.createdAt)}`;
    } else {
      el("dashLatestTotal").textContent = "—";
      el("dashLatestMeta").textContent = "Save your first report from the Calculator";
    }

    if (plans.length > 0) {
      el("dashLatestBudget").textContent = `Latest: ${formatINR(plans[0].annualBudgetINR)}/yr`;
    } else {
      el("dashLatestBudget").textContent = "Save a plan from the Offsetting page";
    }

    renderChart(calculations);

    // Calculations table
    const calcBody = el("dashCalcBody");
    if (calculations.length === 0) {
      calcBody.innerHTML =
        '<tr><td colspan="8" class="text-center text-muted py-4">No saved calculations yet. <a href="./calculator.html">Run the Calculator</a> and click <strong>Save to Account</strong>.</td></tr>';
    } else {
      calcBody.innerHTML = calculations
        .map(
          (c) => `
          <tr>
            <td class="text-nowrap">${escapeHtml(formatDate(c.createdAt))}</td>
            <td>${escapeHtml(c.companyName || "—")}</td>
            <td class="text-nowrap">${escapeHtml(c.financialYear)}</td>
            <td class="text-end">${formatNum(c.totals?.scope1)}</td>
            <td class="text-end">${formatNum(c.totals?.scope2)}</td>
            <td class="text-end">${formatNum(c.totals?.scope3)}</td>
            <td class="text-end fw-bold">${formatNum(c.totals?.total)}</td>
            <td class="text-end text-nowrap">
              <a href="./calculator.html?load=${encodeURIComponent(c.id)}" class="btn btn-vm-outline btn-sm py-0 px-2">Open</a>
              <button type="button" class="btn btn-outline-danger btn-sm py-0 px-2" data-del-calc="${escapeHtml(c.id)}">Delete</button>
            </td>
          </tr>
        `
        )
        .join("");

      calcBody.querySelectorAll("[data-del-calc]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          if (!confirm("Delete this saved calculation?")) return;
          btn.disabled = true;
          try {
            await deleteCalculationById(btn.getAttribute("data-del-calc"));
            await loadDashboard(user);
          } catch (err) {
            errBox.textContent = err?.message || "Could not delete calculation.";
            errBox.classList.remove("d-none");
            btn.disabled = false;
          }
        });
      });
    }

    // Offset plans table
    const offsetBody = el("dashOffsetBody");
    if (plans.length === 0) {
      offsetBody.innerHTML =
        '<tr><td colspan="7" class="text-center text-muted py-4">No saved offsetting plans yet. <a href="./offsetting.html">Open the Offsetting Planner</a> to save one.</td></tr>';
    } else {
      offsetBody.innerHTML = plans
        .map(
          (p) => `
          <tr>
            <td class="text-nowrap">${escapeHtml(formatDate(p.createdAt))}</td>
            <td>${escapeHtml(p.portfolioLabel)}</td>
            <td class="text-end">${formatNum(p.grossTonnes)} t</td>
            <td class="text-end">${escapeHtml(p.reductionPct)}%</td>
            <td class="text-end fw-semibold">${Number(p.creditsNeeded || 0).toLocaleString("en-IN")}</td>
            <td class="text-end fw-bold">${formatINR(p.annualBudgetINR)}</td>
            <td class="text-end">
              <button type="button" class="btn btn-outline-danger btn-sm py-0 px-2" data-del-plan="${escapeHtml(p.id)}">Delete</button>
            </td>
          </tr>
        `
        )
        .join("");

      offsetBody.querySelectorAll("[data-del-plan]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          if (!confirm("Delete this saved offsetting plan?")) return;
          btn.disabled = true;
          try {
            await deleteOffsetPlanById(btn.getAttribute("data-del-plan"));
            await loadDashboard(user);
          } catch (err) {
            errBox.textContent = err?.message || "Could not delete plan.";
            errBox.classList.remove("d-none");
            btn.disabled = false;
          }
        });
      });
    }
  } catch (err) {
    errBox.textContent = err?.message || "Could not load dashboard data.";
    errBox.classList.remove("d-none");
  }
}

el("btnDashGoogle")?.addEventListener("click", async () => {
  try {
    await signInWithGoogle(el("dashAuthFallback"));
  } catch (err) {
    el("dashError").textContent = err?.message || "Sign-in failed.";
    el("dashError").classList.remove("d-none");
  }
});

onAuthStateChanged(auth, async (user) => {
  const headerActions = el("dashHeaderActions");
  if (user) {
    el("dashSignedOut").classList.add("d-none");
    el("dashContent").classList.remove("d-none");
    headerActions?.classList.remove("d-none");
    await loadDashboard(user);
  } else {
    el("dashSignedOut").classList.remove("d-none");
    el("dashContent").classList.add("d-none");
    headerActions?.classList.add("d-none");
  }
});

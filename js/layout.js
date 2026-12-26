(() => {
  "use strict";

  const VISITOR_SESSION_KEY = "vm_visitor_session_id_v1";
  const HEARTBEAT_MS = 90 * 1000;

  async function loadPartial(targetId, url) {
    const container = document.getElementById(targetId);
    if (!container) return null;

    try {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} while loading ${url}`);
      }
      container.innerHTML = await response.text();
      return container;
    } catch (err) {
      console.error(`Failed to load ${url}:`, err);
      return null;
    }
  }

  function highlightActiveNav(headerContainer) {
    if (!headerContainer) return;
    const rawPath = window.location.pathname.split("/").pop();
    const currentPage = rawPath === "" ? "index.html" : rawPath.toLowerCase();

    headerContainer.querySelectorAll("a[data-page]").forEach((link) => {
      const targetPage = link.getAttribute("data-page").toLowerCase();
      if (targetPage === currentPage) {
        link.classList.add("active");
        link.setAttribute("aria-current", "page");
      } else {
        link.classList.remove("active");
        link.removeAttribute("aria-current");
      }
    });
  }

  function setFooterYear(footerContainer) {
    if (!footerContainer) return;
    const yearEl = footerContainer.querySelector("[data-vm-year]");
    if (yearEl) {
      yearEl.textContent = String(new Date().getFullYear());
    }
  }

  function getOrCreateSessionId() {
    try {
      let sid = sessionStorage.getItem(VISITOR_SESSION_KEY);
      if (!sid || !/^[a-zA-Z0-9_-]{8,64}$/.test(sid)) {
        const rand =
          window.crypto && window.crypto.randomUUID
            ? window.crypto.randomUUID().replace(/-/g, "")
            : `${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
        sid = `vm_${rand}`.slice(0, 48);
        sessionStorage.setItem(VISITOR_SESSION_KEY, sid);
      }
      return sid;
    } catch {
      return `vm_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    }
  }

  function renderVisitorStats(footerContainer, data) {
    if (!footerContainer || !data) return;
    const liveEl = footerContainer.querySelector("[data-vm-live-visitors]");
    const totalEl = footerContainer.querySelector("[data-vm-total-visitors]");
    if (liveEl && Number.isFinite(Number(data.liveVisitors))) {
      liveEl.textContent = Number(data.liveVisitors).toLocaleString("en-IN");
    }
    if (totalEl && Number.isFinite(Number(data.totalVisitors))) {
      totalEl.textContent = Number(data.totalVisitors).toLocaleString("en-IN");
    }
  }

  async function initVisitorCounters(footerContainer) {
    if (!footerContainer) return;
    const sessionId = getOrCreateSessionId();

    try {
      const res = await fetch("/api/visit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId }),
      });
      if (!res.ok) return;
      renderVisitorStats(footerContainer, await res.json());
    } catch {
      // Static-only hosting (e.g., GitHub Pages) gracefully leaves counters as "—"
      return;
    }

    const ping = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch("/api/presence/ping", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId }),
        });
        if (res.ok) {
          renderVisitorStats(footerContainer, await res.json());
        }
      } catch {
        // Ignore transient network failures
      }
    };

    const timer = window.setInterval(ping, HEARTBEAT_MS);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") ping();
    });

    window.addEventListener("pagehide", () => {
      window.clearInterval(timer);
      if (navigator.sendBeacon) {
        const blob = new Blob([JSON.stringify({ sessionId })], {
          type: "text/plain",
        });
        navigator.sendBeacon("/api/presence/leave", blob);
      }
    });
  }

  function applyAuthUi(headerContainer, user) {
    if (!headerContainer) return;
    const signedIn = Boolean(user);
    headerContainer.querySelectorAll("[data-auth-guest]").forEach((el) => {
      el.classList.toggle("d-none", signedIn);
    });
    headerContainer.querySelectorAll("[data-auth-user]").forEach((el) => {
      el.classList.toggle("d-none", !signedIn);
    });
  }

  async function initAuthNav(headerContainer) {
    if (!headerContainer) return;

    headerContainer.querySelectorAll("[data-auth-logout]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!window.VMFirebase) return;
        await window.VMFirebase.logOut();
        const page = window.location.pathname.split("/").pop().toLowerCase();
        if (page === "dashboard.html") {
          window.location.href = "./index.html";
        }
      });
    });

    try {
      const mod = await import("./firebase-client.js");
      mod.onAuthStateChanged(mod.auth, (user) => {
        applyAuthUi(headerContainer, user);
        window.dispatchEvent(new CustomEvent("vm-auth-changed", { detail: { user } }));
      });
    } catch (err) {
      console.error("Auth initialization failed:", err);
      applyAuthUi(headerContainer, null);
    }
  }

  document.addEventListener("DOMContentLoaded", async () => {
    const [headerContainer, footerContainer] = await Promise.all([
      loadPartial("site-header", "./header.html"),
      loadPartial("site-footer", "./footer.html"),
    ]);

    highlightActiveNav(headerContainer);
    setFooterYear(footerContainer);
    initAuthNav(headerContainer);
    initVisitorCounters(footerContainer);
  });
})();

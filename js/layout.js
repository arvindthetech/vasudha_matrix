(() => {
  "use strict";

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

    const links = headerContainer.querySelectorAll("a[data-page]");
    links.forEach((link) => {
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

  function initDemoForms() {
    document.querySelectorAll("form[data-vm-demo-form]").forEach((form) => {
      const statusEl = form.querySelector("[data-vm-form-status]");
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        if (!form.checkValidity()) {
          form.classList.add("was-validated");
          return;
        }
        form.classList.add("was-validated");
        if (statusEl) {
          statusEl.textContent =
            "Backend authentication is not connected yet. This form is currently a preview.";
          statusEl.classList.remove("d-none");
        }
      });

      form.addEventListener("reset", () => {
        form.classList.remove("was-validated");
        if (statusEl) {
          statusEl.classList.add("d-none");
          statusEl.textContent = "";
        }
      });
    });
  }

  function setFooterYear(footerContainer) {
    if (!footerContainer) return;
    const yearEl = footerContainer.querySelector("[data-vm-year]");
    if (yearEl) {
      yearEl.textContent = String(new Date().getFullYear());
    }
  }

  document.addEventListener("DOMContentLoaded", async () => {
    const [headerContainer, footerContainer] = await Promise.all([
      loadPartial("site-header", "./header.html"),
      loadPartial("site-footer", "./footer.html"),
    ]);

    highlightActiveNav(headerContainer);
    setFooterYear(footerContainer);
    initDemoForms();
  });
})();

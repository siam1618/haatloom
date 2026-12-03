(() => {
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const seen = new WeakSet();

    const observer = prefersReduced
        ? null
        : new IntersectionObserver(
              (entries) => {
                  for (const entry of entries) {
                      if (!entry.isIntersecting) continue;
                      entry.target.classList.add("is-revealed");
                      observer.unobserve(entry.target);
                  }
              },
              {
                  threshold: 0.12,
                  rootMargin: "0px 0px -40px 0px",
              }
          );

    function revealElement(el) {
        if (!el || seen.has(el)) return;
        seen.add(el);

        if (prefersReduced || !observer) {
            el.classList.add("is-revealed");
            return;
        }

        observer.observe(el);
    }

    function scanReveals(root = document) {
        root.querySelectorAll("[data-reveal]").forEach(revealElement);
    }

    document.addEventListener("DOMContentLoaded", () => {
        scanReveals(document);

        // Watch dynamic containers like #grid so async products animate smoothly
        const grid = document.getElementById("grid");
        if (grid) {
            const mo = new MutationObserver((mutations) => {
                for (const m of mutations) {
                    m.addedNodes.forEach((node) => {
                        if (node.nodeType !== 1) return;
                        if (node.matches?.("[data-reveal]")) revealElement(node);
                        node.querySelectorAll?.("[data-reveal]").forEach(revealElement);
                    });
                }
            });
            mo.observe(grid, { childList: true });
        }
    });

    window.HaatloomReveal = { scan: scanReveals };
})();

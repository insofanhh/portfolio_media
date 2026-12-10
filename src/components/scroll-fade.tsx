"use client";

import { useEffect } from "react";

// Animate content groups, never the cards/tracks, glass backgrounds or media players.
const targets = [
  ".site-shell .hero-copy", ".site-shell .hero-media",
  ".site-shell .section-heading", ".site-shell .film-slider", ".site-shell .photo-accordion",
  ".site-shell .work-project-row",
  ".site-shell .backstage-feature", ".site-shell .backstage-stills > button", ".site-shell .backstage-copy",
  ".site-shell .about-section > div", ".site-shell .process-section > .eyebrow", ".site-shell .process-grid > div",
  ".site-shell .contact-section > *", ".site-shell .page-heading", ".site-shell .project-filters",
  ".site-shell .empty-state", ".site-shell .pagination", ".site-shell .about-intro > div",
  ".site-shell .about-services > .eyebrow", ".site-shell .about-services > h2", ".site-shell .about-services article",
  ".site-shell .contact-page > div", ".site-shell .contact-form", ".site-shell .prose-page > *",
  ".site-shell .site-footer",
  ".project-information > :not(.project-story):not(.project-backstage)",
  ".project-story > *", ".project-backstage > .backstage-heading", ".project-backstage > p", ".project-backstage .backstage-grid > button",
].join(",");

/** Progressive enhancement: SSR/no-JS content stays visible. No scroll listeners or React renders. */
export function ScrollFade() {
  useEffect(() => {
    if (!("IntersectionObserver" in window)) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let dispose: (() => void) | undefined;

    function start() {
      dispose?.();
      dispose = undefined;
      if (reducedMotion.matches) return;

      const tracked = new Set<HTMLElement>();
      const observer = new IntersectionObserver(entries => {
        for (const entry of entries) {
          const node = entry.target as HTMLElement;
          // Keep initially visible content (including the LCP image) visible on hydration.
          const initial = !node.hasAttribute("data-scroll-fade");
          node.setAttribute("data-scroll-visible", String(entry.isIntersecting && (initial || entry.intersectionRatio >= 0.12)));
          node.setAttribute("data-scroll-fade", "");
        }
      }, { threshold: [0, 0.12], rootMargin: "0px 0px -24px 0px" });

      function register(root: Document | HTMLElement) {
        const nodes = [...root.querySelectorAll<HTMLElement>(targets)];
        if (root instanceof HTMLElement && root.matches(targets)) nodes.push(root);
        for (const node of nodes) {
          if (tracked.has(node)) continue;
          tracked.add(node);
          observer.observe(node);
        }
      }

      register(document);
      // Also covers streamed routes, work filters and the dynamically mounted BTS tab.
      const mutations = new MutationObserver(records => {
        for (const record of records) {
          for (const node of record.addedNodes) {
            if (node instanceof HTMLElement) register(node);
          }
        }
        for (const node of tracked) {
          if (!node.isConnected) {
            observer.unobserve(node);
            node.removeAttribute("data-scroll-fade");
            node.removeAttribute("data-scroll-visible");
            tracked.delete(node);
          }
        }
      });
      mutations.observe(document.body, { childList: true, subtree: true });
      dispose = () => {
        mutations.disconnect();
        observer.disconnect();
        for (const node of tracked) {
          node.removeAttribute("data-scroll-fade");
          node.removeAttribute("data-scroll-visible");
        }
      };
    }

    start();
    reducedMotion.addEventListener("change", start);
    return () => {
      reducedMotion.removeEventListener("change", start);
      dispose?.();
    };
  }, []);
  return null;
}

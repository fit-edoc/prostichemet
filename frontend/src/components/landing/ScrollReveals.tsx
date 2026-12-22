"use client";

import { useEffect } from "react";

export function ScrollReveals() {
  useEffect(() => {
    if (!("IntersectionObserver" in window)) return;
    const targets = document.querySelectorAll<HTMLElement>(
      ".prospail-home :is(#dashboard, #pipeline > h2, .pipeline-card, .pipeline-center, #scoring h2, #scoring p, #scoring figure, #faq h2, #faq details, #cta h2, #cta .home-button, .home-closing > div:last-child)"
    );
    const observer = new IntersectionObserver((entries) => {
      let order = 0;
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const element = entry.target as HTMLElement;
        element.style.setProperty("--reveal-delay", Math.min(order++, 5) * 75 + "ms");
        element.dataset.reveal = "visible";
        observer.unobserve(element);
      }
    });
    targets.forEach((element) => {
      element.dataset.reveal = "waiting";
      observer.observe(element);
    });
    return () => {
      observer.disconnect();
      targets.forEach((element) => {
        delete element.dataset.reveal;
        element.style.removeProperty("--reveal-delay");
      });
    };
  }, []);

  return null;
}

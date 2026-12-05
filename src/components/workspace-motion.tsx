"use client";

import { LazyMotion, domAnimation, m, useReducedMotion } from "motion/react";
import { useEffect, useRef, type ReactNode } from "react";

export function WorkspaceMotion({
  children,
  ready = true,
}: {
  children: ReactNode;
  ready?: boolean;
}) {
  const scope = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    if (!ready) return;
    const media = window.matchMedia("(prefers-reduced-motion: no-preference)");
    let cleanup: (() => void) | undefined;
    let generation = 0;

    async function setup() {
      const request = ++generation;
      cleanup?.();
      cleanup = undefined;
      if (!media.matches) return;
      const [{ default: Lenis }, { gsap }, { ScrollTrigger }] =
        await Promise.all([
          import("lenis"),
          import("gsap"),
          import("gsap/ScrollTrigger"),
        ]);
      const element = scope.current;
      if (!element || request !== generation) return;
      gsap.registerPlugin(ScrollTrigger);
      const lenis = new Lenis({
        duration: 0.65,
        prevent: (node) =>
          Boolean(
            node.closest(
              ".chat-inbox, .table-scroll, [data-slot='dialog-content'], textarea, pre, select",
            ),
          ),
      });
      const tick = (seconds: number) => lenis.raf(seconds * 1000);
      lenis.on("scroll", () => ScrollTrigger.update());
      gsap.ticker.add(tick);
      const revealed = new WeakSet<Element>();
      const context = gsap.context(() => {}, element);
      const registerSections = context.add("registerSections", () => {
        for (const section of element.querySelectorAll(
          "[data-scroll-reveal]",
        )) {
          if (revealed.has(section) || !section.getClientRects().length)
            continue;
          revealed.add(section);
          if (section.getBoundingClientRect().top <= window.innerHeight)
            continue;
          gsap.fromTo(
            section,
            { y: 14, opacity: 0.72 },
            {
              y: 0,
              opacity: 1,
              duration: 0.38,
              immediateRender: false,
              ease: "power2.out",
              clearProps: "transform,opacity",
              scrollTrigger: { trigger: section, start: "top 97%", once: true },
            },
          );
        }
      });
      registerSections();
      const observer = new MutationObserver((records) => {
        const addedSections = records.some((record) =>
          Array.from(record.addedNodes).some(
            (node) =>
              node instanceof Element &&
              (node.matches("[data-scroll-reveal]") ||
                node.querySelector("[data-scroll-reveal]")),
          ),
        );
        if (addedSections) registerSections();
      });
      observer.observe(element, { childList: true, subtree: true });
      cleanup = () => {
        observer.disconnect();
        context.revert();
        gsap.ticker.remove(tick);
        lenis.destroy();
      };
    }

    function update() {
      void setup().catch(() => {
        // The workspace remains usable with native scrolling.
      });
    }

    update();
    media.addEventListener("change", update);
    return () => {
      generation++;
      cleanup?.();
      media.removeEventListener("change", update);
    };
  }, [ready]);

  return (
    <LazyMotion features={domAnimation}>
      <m.div
        ref={scope}
        initial={reduced ? false : { opacity: 0.65 }}
        animate={{ opacity: 1 }}
        transition={{ duration: reduced ? 0 : 0.22 }}
      >
        {children}
      </m.div>
    </LazyMotion>
  );
}

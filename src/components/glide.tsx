"use client";

import { useLayoutEffect, useRef } from "react";

/**
 * Tap pill glide: in a single-choice group, one pill slides to the pressed button
 * instead of the colour jumping. The group keeps its own pressed styles as a fallback
 * (no JavaScript, or reduced motion), so the pill only adds the movement.
 */
export function useGlide<T extends HTMLElement>(active: string) {
  const group = useRef<T>(null);
  useLayoutEffect(() => {
    const el = group.current;
    if (!el) return;
    const place = () => {
      const on = el.querySelector<HTMLElement>('[aria-pressed="true"]');
      if (!on) {
        el.style.setProperty("--pill-w", "0px");
        return;
      }
      el.style.setProperty("--pill-x", `${on.offsetLeft}px`);
      el.style.setProperty("--pill-y", `${on.offsetTop}px`);
      el.style.setProperty("--pill-w", `${on.offsetWidth}px`);
      el.style.setProperty("--pill-h", `${on.offsetHeight}px`);
      el.dataset.glide = "on";
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(el);
    return () => ro.disconnect();
  }, [active]);
  return group;
}

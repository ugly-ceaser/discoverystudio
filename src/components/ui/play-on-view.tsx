"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/** Holds the animations inside until they are on screen, so nobody misses them. */
export function PlayOnView({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const views = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        setPlaying(true);
        views.disconnect();
      },
      { threshold: 0.35 },
    );
    if (ref.current) views.observe(ref.current);
    return () => views.disconnect();
  }, []);

  return (
    <div ref={ref} className="play-on-view" data-playing={playing || undefined}>
      {children}
    </div>
  );
}

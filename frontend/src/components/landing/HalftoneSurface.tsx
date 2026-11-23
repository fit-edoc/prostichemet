"use client";

import * as React from "react";

interface HalftoneSurfaceProps {
  children: React.ReactNode;
  className?: string;
}

export function HalftoneSurface({
  children,
  className = "",
}: HalftoneSurfaceProps) {
  return (
    <div className={`halftone-surface-panel ${className}`}>
      <div className="halftone-surface-grid" aria-hidden="true" />
      <div className="halftone-surface-center" aria-hidden="true" />
      <div className="halftone-surface-content">{children}</div>
    </div>
  );
}

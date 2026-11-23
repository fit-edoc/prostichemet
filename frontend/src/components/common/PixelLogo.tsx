"use client";

import * as React from "react";

interface PixelLogoProps {
  size?: number;
  className?: string;
  roundedRadius?: number;
}

export function PixelLogo({
  size = 28,
  className = "",
  roundedRadius = 7,
}: PixelLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 select-none ${className}`}
      aria-hidden="true"
    >
      {/* Solid White Background Squircle */}
      <rect width="32" height="32" rx={roundedRadius} fill="#FFFFFF" />

      {/* Pixelated Letter 'P' Glyph in #0A0B0D */}
      <g fill="#0A0B0D">
        {/* Row 0 (Top horizontal bar) */}
        <rect x="7.5" y="4" width="3" height="3" rx="0.35" />
        <rect x="11" y="4" width="3" height="3" rx="0.35" />
        <rect x="14.5" y="4" width="3" height="3" rx="0.35" />
        <rect x="18" y="4" width="3" height="3" rx="0.35" />

        {/* Row 1 (Stem + right wall) */}
        <rect x="7.5" y="7.5" width="3" height="3" rx="0.35" />
        <rect x="21.5" y="7.5" width="3" height="3" rx="0.35" />

        {/* Row 2 (Stem + right wall) */}
        <rect x="7.5" y="11" width="3" height="3" rx="0.35" />
        <rect x="21.5" y="11" width="3" height="3" rx="0.35" />

        {/* Row 3 (Middle horizontal crossbar) */}
        <rect x="7.5" y="14.5" width="3" height="3" rx="0.35" />
        <rect x="11" y="14.5" width="3" height="3" rx="0.35" />
        <rect x="14.5" y="14.5" width="3" height="3" rx="0.35" />
        <rect x="18" y="14.5" width="3" height="3" rx="0.35" />

        {/* Row 4 (Lower stem) */}
        <rect x="7.5" y="18" width="3" height="3" rx="0.35" />

        {/* Row 5 (Lower stem) */}
        <rect x="7.5" y="21.5" width="3" height="3" rx="0.35" />

        {/* Row 6 (Bottom stem) */}
        <rect x="7.5" y="25" width="3" height="3" rx="0.35" />
      </g>
    </svg>
  );
}

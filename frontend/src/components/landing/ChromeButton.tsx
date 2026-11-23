"use client";

import * as React from "react";
import Link from "next/link";

interface ChromeButtonProps {
  children: React.ReactNode;
  href?: string;
  onClick?: () => void;
  size?: "md" | "lg";
  className?: string;
  type?: "button" | "submit";
  disabled?: boolean;
  id?: string;
}

export function ChromeButton({
  children,
  href,
  onClick,
  size = "md",
  className = "",
  type = "button",
  disabled = false,
  id,
}: ChromeButtonProps) {
  const sizeClasses =
    size === "lg"
      ? "h-[56px] px-8 text-base"
      : "h-[44px] px-5 text-sm";

  const content = (
    <>
      <span className="halftone-streak-grid" aria-hidden="true" />
      <span className="halftone-sweep" aria-hidden="true" />
      <span className="halftone-vignette" aria-hidden="true" />
      <span className="halftone-label">{children}</span>
    </>
  );

  if (href && !disabled) {
    return (
      <Link
        href={href}
        id={id}
        className={`halftone-chrome-btn ${sizeClasses} ${className}`}
      >
        {content}
      </Link>
    );
  }

  return (
    <button
      id={id}
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`halftone-chrome-btn ${sizeClasses} ${disabled ? "opacity-60 cursor-not-allowed pointer-events-none" : ""} ${className}`}
    >
      {content}
    </button>
  );
}

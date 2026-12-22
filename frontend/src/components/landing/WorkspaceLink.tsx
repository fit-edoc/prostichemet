"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useAppSelector } from "../../hooks/useRedux";

export function WorkspaceLink({ className, children }: { className?: string; children?: ReactNode }) {
  const signedIn = useAppSelector(({ auth }) => Boolean(auth.token && auth.user));
  const label = children ? "Find leads" : "Sign in";
  return (
    <Link href={signedIn ? "/dashboard" : "/login"} className={className}>
      {signedIn ? "Dashboard" : label}{children}
    </Link>
  );
}

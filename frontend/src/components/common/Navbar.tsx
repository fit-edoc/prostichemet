"use client";

import { useEffect, useState } from "react";
import { useAppDispatch, useAppSelector } from "../../hooks/useRedux";
import { fetchCurrentUser } from "../../store/slices/authSlice";
import { WorkspaceLink } from "../landing/WorkspaceLink";
import Link from "next/link";
import { PixelLogo } from "./PixelLogo";
import { LineIcon } from "./LineIcon";

const links = [
  ["#dashboard", "Preview"], ["#pipeline", "Pipeline"], ["#scoring", "Scoring"], ["#faq", "FAQ"],
];

export function Navbar() {
  const [open, setOpen] = useState(false);
  const dispatch = useAppDispatch();
  const token = useAppSelector(({ auth }) => auth.token);
  useEffect(() => {
    if (token) void dispatch(fetchCurrentUser());
  }, [dispatch, token]);
  return (
    <header className="relative z-10 mx-auto max-w-6xl px-5 py-6">
      <nav aria-label="Main" className="flex items-center gap-4 md:gap-9">
        <Link href="/" className="mr-auto flex items-center gap-2 text-xl font-semibold tracking-tight">
          <PixelLogo size={34} />Prospail
        </Link>
        <div id="home-links" className={(open ? "flex" : "hidden") + " absolute top-full inset-x-4 flex-col gap-5 rounded-3xl bg-white shadow-lg md:shadow-none p-6 text-sm text-[#45494e] md:static md:flex md:flex-row md:gap-8 md:bg-transparent md:p-0"}>
          {links.map(([href, label]) => <a key={href} href={href} onClick={() => setOpen(false)} className="hover:text-black">{label}</a>)}
        </div>
        <WorkspaceLink className="home-button" />
        <button aria-label="Toggle navigation" aria-expanded={open} aria-controls="home-links" onClick={() => setOpen(!open)} className="md:hidden">
          <LineIcon name={open ? "xmark" : "menu-hamburger-1"} />
        </button>
      </nav>
    </header>
  );
}

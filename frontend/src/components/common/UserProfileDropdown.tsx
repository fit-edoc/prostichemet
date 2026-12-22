"use client";

import { LineIcon } from "./LineIcon";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import { useAppDispatch, useAppSelector } from "../../hooks/useRedux";
import { logout } from "../../store/slices/authSlice";
import { getAvatarColor, getCompanyInitials } from "../dashboard/dashboardUtils";
import { toggleTheme } from "../../store/slices/uiSlice";

export function UserProfileDropdown() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { user, token } = useAppSelector((state) => state.auth);
  const { theme } = useAppSelector((state) => state.ui);

  const [mounted, setMounted] = React.useState(false);
  const [isOpen, setIsOpen] = React.useState(false);
  const dropdownRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  React.useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleLogout = () => {
    setIsOpen(false);
    dispatch(logout());
    router.replace("/login?signedOut=1");
    void signOut({ redirect: false, redirectTo: "/login?signedOut=1" }).catch((error) => {
      console.warn("Sign-out session cleanup failed:", error);
    });
  };

  const handleThemeToggle = () => dispatch(toggleTheme());

  if (!mounted || (!user && !token)) return null;

  return (
    <div className="relative inline-block text-left" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 p-1 pr-2.5 rounded-full workspace-canvas workspace-hover transition-all cursor-pointer select-none"
        aria-expanded={isOpen}
        aria-label="Account menu"
      >
        <span className={getAvatarColor(user?.email || "Account")}>
          {getCompanyInitials(user?.name || user?.email || "Account")}
        </span>
        <div className="hidden sm:flex flex-col text-left">
          <span className="text-sm font-normal tracking-tight workspace-ink leading-tight truncate max-w-[120px]">
            {user?.name || (user?.email ? user.email.split("@")[0] : "Account")}
          </span>
        </div>
        <LineIcon name="chevron-down"
          className={`w-3 h-3 workspace-muted transition-transform duration-150 ${
            isOpen ? "rotate-180" : ""
          }`}
        />
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-56 rounded-xl workspace-paper shadow-lg py-1.5 z-50 backdrop-blur-xl animate-in fade-in zoom-in-95 duration-100 text-sm font-normal tracking-tight workspace-ink">
          <div className="px-3.5 py-2 border-b workspace-rule">
            <p className="workspace-ink font-medium tracking-tight truncate">
              {user?.name || "Active Session"}
            </p>
            <p className="text-sm workspace-muted truncate mt-0.5">
              {user?.email || "Signed in"}
            </p>

          </div>

          <div className="py-1">
            <Link
              href="/dashboard"
              onClick={() => setIsOpen(false)}
              className="flex items-center gap-2.5 px-3.5 py-2 workspace-text workspace-hover transition-colors"
            >
              <LineIcon name="target-user" className="w-3.5 h-3.5 workspace-muted" />
              <span>Dashboard</span>
            </Link>

            <button
              type="button"
              onClick={handleThemeToggle}
              className="w-full flex items-center justify-between px-3.5 py-2 workspace-text workspace-hover transition-colors cursor-pointer text-left"
            >
              <div className="flex items-center gap-2.5">
                {theme === "dark" ? (
                  <LineIcon name="sun-1" className="w-3.5 h-3.5 workspace-muted" />
                ) : (
                  <LineIcon name="moon-half-right-5" className="w-3.5 h-3.5 workspace-muted" />
                )}
                <span>Theme</span>
              </div>
              <span className="text-sm workspace-muted capitalize">{theme}</span>
            </button>
          </div>

          <div className="border-t workspace-rule pt-1">
            <button
              type="button"
              onClick={handleLogout}
              className="w-full flex items-center gap-2.5 px-3.5 py-2 workspace-text workspace-hover transition-colors cursor-pointer text-left"
            >
              <LineIcon name="exit" className="w-3.5 h-3.5 workspace-muted" />
              <span>Log out</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

import { WorkspaceLink } from "../landing/WorkspaceLink";
import { Mesh } from "../landing/Mesh";
import Link from "next/link";
import { ArrowRight } from "@phosphor-icons/react/ssr";
import { PixelLogo } from "./PixelLogo";

export function Footer() {
  return (
    <footer id="cta" className="mx-auto max-w-6xl overflow-hidden px-4">
      <div className="home-closing relative isolate -mb-3 overflow-hidden rounded-[32px] bg-[#d8f4fa] px-6 py-8 sm:px-12">
        <Mesh />
        <div className="flex flex-col items-center gap-7 py-14 text-center sm:py-20">
          <h2 className="text-4xl tracking-[-.05em] sm:text-6xl">
            Who could use<br />what you sell?
          </h2>
          <WorkspaceLink className="home-button">
            <ArrowRight weight="bold" size={17} />
          </WorkspaceLink>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-6 text-sm text-[#192329]">
          <Link href="/" className="flex items-center gap-2 text-xl text-black">
            <PixelLogo size={32} />Prospail
          </Link>
          <nav aria-label="Footer" className="flex flex-wrap gap-x-5 gap-y-3">
            <a href="#dashboard">Preview</a>
            <a href="#pipeline">Pipeline</a>
            <a href="#scoring">Scoring</a>
            <a href="#faq">FAQ</a>
            <WorkspaceLink />
          </nav>
          <div className="flex flex-wrap gap-4">
            <Link href="/terms">Terms</Link>
            <Link href="/privacy">Privacy</Link>
            <span>© {new Date().getFullYear()} Prospail</span>
          </div>
        </div>
      </div>
    </footer>
  );
}

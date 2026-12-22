import { WorkspaceLink } from "./WorkspaceLink";
import { ArrowRight, Buildings, ChartPieSlice, EnvelopeSimple, MagnifyingGlass, UsersThree } from "@phosphor-icons/react/ssr";
import { PixelLogo } from "../common/PixelLogo";

const leads = [
  { name: "Northline Logistics", city: "New Delhi", score: 85, status: "New", color: "#c1e8e3" },
  { name: "Fieldway Freight", city: "Gurugram", score: 81, status: "Contacted", color: "#d9cefc" },
  { name: "Parcel Grove", city: "Noida", score: 76, status: "Replied", color: "#ffdab4" },
];

export function HeroSection() {
  return (
    <section className="mx-auto max-w-7xl px-4">
      <div className="hero-copy mx-auto grid max-w-6xl items-center gap-7 px-1 py-20 md:grid-cols-[1.45fr_1fr] md:py-28">
        <h1 className="text-[clamp(1.875rem,9.4vw,3.75rem)] md:text-[clamp(2.625rem,6vw,4.6875rem)] tracking-[-0.065em]">
          Find leads that fit<br /><span className="text-[#23727b]">your business.</span>
        </h1>
        <div className="md:justify-self-end">
          <p className="text-[clamp(.875rem,1.65vw,1.125rem)] text-[#53585d]">
            Discover companies that match your offer.<br />
            Draft cold emails and track replies in one CRM.
          </p>
          <WorkspaceLink className="home-button mt-6 px-7! py-4!">
            <ArrowRight weight="bold" size={17} />
          </WorkspaceLink>
        </div>
      </div>
      <figure id="dashboard" className="home-preview alpine-frame mx-auto max-w-6xl rounded-[32px]">
        <div className="rounded-3xl bg-[#f5f5f3] p-3 shadow-2xl sm:p-5">
          <div className="mb-5 flex items-center justify-between px-2">
            <span className="flex items-center gap-2 text-lg"><PixelLogo />Prospail</span>
            <span className="text-sm text-[#555b60]">Example workspace</span>
          </div>
          <div className="flex gap-3">
            <aside className="hidden flex-col items-center gap-6 rounded-2xl bg-white px-4 py-6 text-[#686f73] md:flex" aria-hidden="true">
              <ChartPieSlice size={22} weight="fill" />
              <UsersThree size={26} weight="fill" color="#16717d" />
              <MagnifyingGlass size={22} weight="bold" />
              <Buildings size={22} weight="fill" />
            </aside>
            <div className="grid min-w-0 flex-1 gap-3 lg:grid-cols-[1.6fr_1fr]">
              <div className="rounded-2xl bg-white p-4 sm:p-6">
                <h2 className="text-xl tracking-tight">Lead pipeline</h2>
                <p className="mt-1 mb-5 text-sm text-[#62696d]">Freight forwarders · Delhi NCR</p>
                {leads.map(({ name, city, score, status, color }, index) => (
                  <div key={name} className={"flex items-center gap-3 rounded-2xl px-3 py-4 " + (index === 0 ? "bg-[#e3f5f6]" : "")}>
                    <span className="grid size-9 shrink-0 place-items-center rounded-xl" style={{ backgroundColor: color }}>{name[0]}</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm sm:text-base">{name}</p>
                      <p className="mt-1 text-xs text-[#545d60]">{city}</p>
                    </div>
                    <span className="hidden text-sm text-[#51585b] sm:block">{status}</span>
                    <span className="text-sm tabular-nums">{score}/100</span>
                  </div>
                ))}
              </div>
              <div className="flex flex-col gap-4 rounded-2xl bg-white p-5 sm:p-6">
                <h2 className="flex items-center gap-2 text-xl"><EnvelopeSimple color="#7154db" weight="fill" />Cold email</h2>
                <p className="text-sm text-[#62696d]">To Northline Logistics</p>
                <p>Shipment updates</p>
                <p className="text-sm text-[#41484b]">Hi Northline team, I saw customers can email you for shipment updates. We build tracking portals that let them check delivery status themselves.</p>
                <p className="text-sm text-[#41484b]">Would you like to see a short demo?</p>
              </div>
            </div>
          </div>
        </div>
      </figure>
    </section>
  );
}

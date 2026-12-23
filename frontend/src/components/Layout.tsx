import type { ReactNode } from "react";
import { Home, PackageCheck, RefreshCw } from "lucide-react";

import leafCardBg from "../assets/cards/leaf-card-bg.jpg";
import { MagoboxEmblem } from "./MaggotMascot";

export type TabId = "home" | "harvest";

interface LayoutProps {
  activeTab: TabId;
  onTabChange: (tab: TabId) => void;
  sensorOnline: boolean | null;
  isRefreshing: boolean;
  onRefresh?: () => void;
  children: ReactNode;
}

const NAV_ITEMS: Array<{
  id: TabId;
  label: string;
  icon: typeof Home;
}> = [
  { id: "home", label: "Beranda", icon: Home },
  { id: "harvest", label: "Panen", icon: PackageCheck },
];

export function Layout({
  activeTab,
  onTabChange,
  sensorOnline,
  isRefreshing,
  onRefresh,
  children,
}: LayoutProps) {
  const activeIndex = Math.max(
    0,
    NAV_ITEMS.findIndex((item) => item.id === activeTab),
  );

  return (
    <div className="relative min-h-screen bg-[#F4F7F4] text-[#0F2418] flex flex-col overflow-x-clip">
      {/* Subtle Ambient Botanical Bokeh Backdrop (matching clean iOS reference) */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none fixed inset-0 z-0 overflow-hidden"
      >
        {/* Top-right soft organic leaf glow */}
        <img
          src={leafCardBg}
          alt=""
          className="absolute top-12 -right-24 w-[460px] sm:w-[640px] h-auto opacity-[0.55] rotate-[168deg] blur-[5px] saturate-115"
          style={{
            maskImage:
              "radial-gradient(ellipse 75% 75% at 72% 34%, black 12%, transparent 74%)",
            WebkitMaskImage:
              "radial-gradient(ellipse 75% 75% at 72% 34%, black 12%, transparent 74%)",
          }}
        />
        {/* Subtle bottom-left warm-mint ambient lift */}
        <div
          className="absolute -bottom-24 -left-24 w-[380px] h-[380px] rounded-full opacity-[0.38]"
          style={{
            background:
              "radial-gradient(circle, rgba(203, 236, 212, 0.7) 0%, rgba(244, 247, 244, 0) 70%)",
          }}
        />
      </div>

      {/* Top Frosted iOS Navigation Bar */}
      <header className="sticky top-0 z-30 bg-[#F4F7F4]/76 backdrop-blur-xl border-b border-[#123420]/[0.06]">
        <div className="max-w-xl md:max-w-2xl mx-auto px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-[13px] bg-gradient-to-b from-[#2C8C50] to-[#175B32] text-white flex items-center justify-center shrink-0 ring-1 ring-inset ring-white/25 shadow-[0_5px_14px_-3px_rgba(23,91,50,0.38)]">
              <MagoboxEmblem className="w-6.5 h-6.5" />
            </div>
            <h1 className="text-lg sm:text-xl font-extrabold tracking-[-0.025em] text-[#0F2418] truncate">
              MAGO-Monitor
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {sensorOnline === true ? (
              <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs sm:text-sm font-bold bg-white/80 backdrop-blur-md border border-[#BEE2CA]/80 text-[#166035] shadow-[0_2px_8px_-2px_rgba(22,96,53,0.12)]">
                <span className="relative flex h-2.5 w-2.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#25B35D] opacity-55" />
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#1D944C]" />
                </span>
                <span>Online</span>
              </span>
            ) : sensorOnline === false ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs sm:text-sm font-bold bg-white/85 backdrop-blur-md border border-[#F5BDB6] text-[#B42318] shadow-[0_2px_8px_-2px_rgba(180,35,24,0.12)]">
                <span className="w-2.5 h-2.5 rounded-full bg-[#D92D20]" />
                <span>Offline</span>
              </span>
            ) : null}

            <button
              type="button"
              onClick={onRefresh}
              disabled={!onRefresh || isRefreshing}
              aria-label="Muat ulang"
              className="ios-press inline-flex items-center justify-center w-10 h-10 rounded-full bg-white/85 backdrop-blur-md border border-white/95 text-[#1E6B3A] shadow-[0_4px_12px_-3px_rgba(16,44,26,0.12),inset_0_1px_0_rgba(255,255,255,1)] hover:bg-white disabled:opacity-55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E6B3A]/35 cursor-pointer"
            >
              <RefreshCw
                className={`w-4.5 h-4.5 ${isRefreshing ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1 w-full max-w-xl md:max-w-2xl mx-auto px-4 pt-4 pb-28">
        {children}
      </main>

      {/* Floating iOS Capsule Bottom Dock (2 Tabs: Beranda & Panen) */}
      <nav
        aria-label="Navigasi utama"
        className="pointer-events-none fixed bottom-4 inset-x-0 z-30 flex justify-center px-4 pb-[env(safe-area-inset-bottom)]"
      >
        <div className="ios-dock pointer-events-auto relative grid grid-cols-2 p-1.5 rounded-full w-[264px] sm:w-[292px]">
          {/* Bouncy Spring-Sliding Active Capsule */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1.5 bottom-1.5 left-1.5 w-[calc((100%-12px)/2)] rounded-full bg-[#E3F3E8] border border-[#C3E5CE]/75 shadow-[0_3px_10px_-2px_rgba(24,107,58,0.16),inset_0_1px_0_rgba(255,255,255,0.85)] transition-transform duration-500 ease-[cubic-bezier(0.34,1.38,0.64,1)] will-change-transform"
            style={{
              transform: `translateX(${activeIndex * 100}%)`,
            }}
          />

          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                aria-current={isActive ? "page" : undefined}
                className={`relative z-10 flex items-center justify-center gap-2 min-h-[46px] rounded-full text-sm transition-all duration-300 active:scale-[0.94] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E6B3A]/35 cursor-pointer ${
                  isActive
                    ? "text-[#14582F] font-extrabold"
                    : "text-[#546D5F] font-semibold hover:text-[#0F2418]"
                }`}
              >
                <Icon
                  className={`w-[19px] h-[19px] transition-transform duration-400 ease-[cubic-bezier(0.34,1.45,0.64,1)] ${
                    isActive ? "scale-105" : "scale-100"
                  }`}
                  strokeWidth={isActive ? 2.45 : 2}
                  aria-hidden="true"
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

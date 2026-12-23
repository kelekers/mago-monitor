import type { ReactNode } from "react";
import { Home, PackageCheck, RefreshCw } from "lucide-react";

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
  return (
    <div className="min-h-screen bg-[#F3F6F3] text-[#102419] flex flex-col">
      {/* Top Header */}
      <header className="sticky top-0 z-30 bg-[#F3F6F3]/88 backdrop-blur-lg border-b border-[#DCE7DF]/80">
        <div className="max-w-lg md:max-w-2xl mx-auto px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-[14px] bg-gradient-to-br from-[#21874B] to-[#145C32] text-white flex items-center justify-center shrink-0 ring-1 ring-inset ring-white/20 shadow-[0_2px_8px_rgba(24,111,61,0.22)]">
              <MagoboxEmblem className="w-6.5 h-6.5" />
            </div>
            <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-[#102419] truncate">
              MAGO-Monitor
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {sensorOnline === true ? (
              <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs sm:text-sm font-bold bg-[#E5F4EA] border border-[#C3E5CE] text-[#156235]">
                <span className="relative flex h-2.5 w-2.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#22A857] opacity-55" />
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#1E924D]" />
                </span>
                <span>Online</span>
              </span>
            ) : sensorOnline === false ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs sm:text-sm font-bold bg-[#FEF1F0] border border-[#F5B7B1] text-[#B42318]">
                <span className="w-2.5 h-2.5 rounded-full bg-[#D92D20]" />
                <span>Offline</span>
              </span>
            ) : null}

            <button
              type="button"
              onClick={onRefresh}
              disabled={!onRefresh || isRefreshing}
              aria-label="Muat ulang"
              className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-white border border-[#DCE7DF] text-[#186F3D] shadow-[0_1px_4px_rgba(16,36,25,0.05)] hover:bg-[#EBF5EE] hover:border-[#B8DFC6] active:scale-95 transition disabled:opacity-55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#186F3D]/40 cursor-pointer"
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
      <main className="flex-1 w-full max-w-lg md:max-w-2xl mx-auto px-4 pt-4 pb-28">
        {children}
      </main>

      {/* Bottom Navigation (2 Tabs: Beranda & Panen) */}
      <nav
        aria-label="Navigasi utama"
        className="fixed bottom-0 inset-x-0 z-30 bg-white/94 backdrop-blur-lg border-t border-[#DCE7DF]/90 shadow-[0_-6px_24px_-4px_rgba(16,36,25,0.06)] pb-[env(safe-area-inset-bottom)]"
      >
        <div className="max-w-lg md:max-w-2xl mx-auto grid grid-cols-2 px-4">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                aria-current={isActive ? "page" : undefined}
                className={`group flex flex-col items-center justify-center gap-1 py-2 min-h-[66px] text-xs sm:text-sm transition focus-visible:outline-none cursor-pointer ${
                  isActive
                    ? "text-[#186F3D] font-extrabold"
                    : "text-[#5D7366] font-semibold hover:text-[#102419]"
                }`}
              >
                <span
                  className={`flex items-center justify-center w-16 h-8 rounded-full transition-all duration-200 ${
                    isActive
                      ? "bg-[#E5F4EA] text-[#186F3D]"
                      : "bg-transparent group-hover:bg-[#F3F6F3]"
                  }`}
                >
                  <Icon
                    className="w-5 h-5"
                    strokeWidth={isActive ? 2.4 : 2}
                    aria-hidden="true"
                  />
                </span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

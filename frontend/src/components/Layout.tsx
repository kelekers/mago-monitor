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
    <div className="min-h-screen bg-[#F6FAF4] text-[#172B20] flex flex-col">
      {/* Top Header */}
      <header className="sticky top-0 z-30 bg-[#F6FAF4]/95 backdrop-blur-md border-b border-[#DFECE2]">
        <div className="max-w-lg md:max-w-2xl mx-auto px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#2B8A4E] to-[#1D6B3A] text-white flex items-center justify-center shrink-0 shadow-xs">
              <MagoboxEmblem className="w-6.5 h-6.5" />
            </div>
            <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-[#14291E] truncate">
              MAGO-Monitor
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {sensorOnline === true ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-sm font-bold bg-[#E3F5E8] text-[#19693A]">
                <span className="w-2.5 h-2.5 rounded-full bg-[#22A857]" />
                <span>Online</span>
              </span>
            ) : sensorOnline === false ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-sm font-bold bg-[#FEE4E2] text-[#C82323]">
                <span className="w-2.5 h-2.5 rounded-full bg-[#DC2626]" />
                <span>Offline</span>
              </span>
            ) : null}

            <button
              type="button"
              onClick={onRefresh}
              disabled={!onRefresh || isRefreshing}
              aria-label="Muat ulang"
              className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-[#E3F5E8] text-[#1E7541] hover:bg-[#D4EEDB] active:scale-95 transition disabled:opacity-60 cursor-pointer"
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
      <main className="flex-1 w-full max-w-lg md:max-w-2xl mx-auto px-4 pt-4 pb-26">
        {children}
      </main>

      {/* Bottom Navigation (2 Tabs: Beranda & Panen) */}
      <nav
        aria-label="Navigasi utama"
        className="fixed bottom-0 inset-x-0 z-30 bg-white/98 backdrop-blur-md border-t border-[#E0ECE3] shadow-[0_-4px_16px_rgba(20,41,30,0.05)]"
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
                className={`relative flex flex-col items-center justify-center gap-1 py-2.5 min-h-[68px] text-sm transition cursor-pointer ${
                  isActive
                    ? "text-[#1D7440] font-extrabold"
                    : "text-[#5B7265] font-bold hover:text-[#172B20]"
                }`}
              >
                <span
                  className={`flex items-center justify-center w-14 h-8 rounded-2xl transition ${
                    isActive ? "bg-[#E2F4E7]" : "bg-transparent"
                  }`}
                >
                  <Icon
                    className="w-5.5 h-5.5"
                    strokeWidth={isActive ? 2.4 : 2}
                    aria-hidden="true"
                  />
                </span>
                <span>{item.label}</span>
                {isActive && (
                  <span
                    className="absolute bottom-0 inset-x-10 h-1 rounded-t-full bg-[#1D7440]"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

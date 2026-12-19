import type { ReactNode } from "react";
import {
  Activity,
  Box,
  ClipboardList,
  Leaf,
  RefreshCw,
  ShieldCheck,
  Wifi,
  WifiOff,
} from "lucide-react";

export type TabId = "monitor" | "boxes" | "logbook" | "finance";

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
  icon: typeof Activity;
}> = [
  { id: "monitor", label: "Monitor", icon: Activity },
  { id: "boxes", label: "Boks", icon: Box },
  { id: "logbook", label: "Logbook", icon: ClipboardList },
  { id: "finance", label: "Kas & K3", icon: ShieldCheck },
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
    <div className="min-h-screen bg-[#F8FAF9] text-[#1A241E] flex flex-col">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-30 bg-[#FFFFFF] border-b border-[#D6E4DC]">
        <div className="max-w-lg md:max-w-2xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#1F6E43] text-white flex items-center justify-center shrink-0">
              <Leaf className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold leading-tight tracking-tight text-[#1A241E] truncate">
                MAGO-Monitor
              </h1>
              <p className="text-xs font-medium text-[#2E8B57] truncate">
                Desa Cibunian
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Sensor Connectivity Badge */}
            {sensorOnline === true ? (
              <span
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-semibold bg-[#EAF3EE] text-[#1F6E43] border border-[#BFE0CD]"
                aria-label="Status sensor online"
              >
                <Wifi className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Online</span>
              </span>
            ) : sensorOnline === false ? (
              <span
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-semibold bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA]"
                aria-label="Status sensor offline"
              >
                <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Offline</span>
              </span>
            ) : (
              <span
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-semibold bg-[#F1F5F3] text-[#52655A] border border-[#D6E4DC]"
                aria-label="Memeriksa status sensor"
              >
                <span className="w-2 h-2 rounded-full bg-[#7A8F82]" />
                <span>Cek...</span>
              </span>
            )}

            {/* Manual Refresh Button */}
            <button
              type="button"
              onClick={onRefresh}
              disabled={!onRefresh || isRefreshing}
              aria-label="Perbarui data sensor"
              title="Perbarui data"
              className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-[#EAF3EE] text-[#1F6E43] border border-[#C6DFD1] hover:bg-[#DCECE3] active:scale-95 transition disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw
                className={`w-4 h-4 ${isRefreshing ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-lg md:max-w-2xl mx-auto px-4 pt-4 pb-24">
        {children}
      </main>

      {/* Fixed Bottom Navigation */}
      <nav
        aria-label="Navigasi utama"
        className="fixed bottom-0 inset-x-0 z-30 bg-[#FFFFFF] border-t border-[#D6E4DC]"
      >
        <div className="max-w-lg md:max-w-2xl mx-auto grid grid-cols-4">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                aria-current={isActive ? "page" : undefined}
                className={`relative flex flex-col items-center justify-center gap-1 py-2.5 min-h-[64px] text-xs transition cursor-pointer ${
                  isActive
                    ? "text-[#1F6E43] font-bold"
                    : "text-[#52655A] font-medium hover:text-[#1A241E]"
                }`}
              >
                {isActive && (
                  <span
                    className="absolute top-0 inset-x-4 h-0.5 rounded-b-full bg-[#1F6E43]"
                    aria-hidden="true"
                  />
                )}
                <span
                  className={`flex items-center justify-center w-10 h-7 rounded-full transition ${
                    isActive ? "bg-[#EAF3EE]" : "bg-transparent"
                  }`}
                >
                  <Icon className="w-5 h-5" aria-hidden="true" />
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

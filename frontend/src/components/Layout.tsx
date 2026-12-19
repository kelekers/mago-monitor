import type { ReactNode } from "react";
import {
  Box,
  ClipboardList,
  Home,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";

import { MagoboxEmblem } from "./MaggotMascot";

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
  icon: typeof Home;
}> = [
  { id: "monitor", label: "Beranda", icon: Home },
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
    <div className="min-h-screen bg-[#F6FAF4] text-[#172B20] flex flex-col">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-30 bg-[#F6FAF4]/95 backdrop-blur-md border-b border-[#DFECE2]">
        <div className="max-w-lg md:max-w-2xl mx-auto px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#2B8A4E] to-[#1D6B3A] text-white flex items-center justify-center shrink-0 shadow-sm">
              <MagoboxEmblem className="w-7 h-7" />
            </div>
            <div className="min-w-0">
              <h1 className="text-[17px] sm:text-xl font-extrabold leading-tight tracking-tight text-[#14291E] truncate">
                MAGO-Monitor
              </h1>
              <p className="text-[12.5px] sm:text-[13px] font-semibold text-[#3C6E50] truncate">
                Magobox • Desa Cibunian
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Sensor Connectivity Pill */}
            {sensorOnline === true ? (
              <span
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[13px] font-bold bg-[#E3F5E8] text-[#19693A] border border-[#BDE4C9]"
                aria-label="Status sensor online"
              >
                <span className="w-2.5 h-2.5 rounded-full bg-[#22A857] shrink-0" />
                <span>Online</span>
              </span>
            ) : sensorOnline === false ? (
              <span
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[13px] font-bold bg-[#FEE4E2] text-[#C82323] border border-[#FBC4BF]"
                aria-label="Status sensor offline"
              >
                <span className="w-2.5 h-2.5 rounded-full bg-[#DC2626] shrink-0" />
                <span>Offline</span>
              </span>
            ) : (
              <span
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[13px] font-bold bg-[#EEF3EF] text-[#4C6356] border border-[#D4E2D8]"
                aria-label="Memeriksa status sensor"
              >
                <span className="w-2.5 h-2.5 rounded-full bg-[#7A9184] animate-pulse shrink-0" />
                <span>Cek...</span>
              </span>
            )}

            {/* Manual Refresh Button */}
            <button
              type="button"
              onClick={onRefresh}
              disabled={!onRefresh || isRefreshing}
              aria-label="Perbarui data"
              title="Perbarui data"
              className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-[#E3F5E8] text-[#1E7541] border border-[#BDE4C9] hover:bg-[#D4EEDB] active:scale-95 transition disabled:opacity-60 cursor-pointer"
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
      <main className="flex-1 w-full max-w-lg md:max-w-2xl mx-auto px-4 pt-3.5 pb-28">
        {children}
      </main>

      {/* Fixed Bottom Navigation */}
      <nav
        aria-label="Navigasi utama"
        className="fixed bottom-0 inset-x-0 z-30 bg-[#FFFFFF]/98 backdrop-blur-md border-t border-[#E0ECE3] shadow-[0_-4px_16px_rgba(20,41,30,0.05)]"
      >
        <div className="max-w-lg md:max-w-2xl mx-auto grid grid-cols-4 px-2">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                aria-current={isActive ? "page" : undefined}
                className={`relative flex flex-col items-center justify-center gap-1 py-2.5 min-h-[68px] text-[13px] transition cursor-pointer ${
                  isActive
                    ? "text-[#1D7440] font-extrabold"
                    : "text-[#5B7265] font-semibold hover:text-[#172B20]"
                }`}
              >
                <span
                  className={`flex items-center justify-center w-12 h-8 rounded-2xl transition ${
                    isActive ? "bg-[#E2F4E7]" : "bg-transparent"
                  }`}
                >
                  <Icon
                    className="w-5 h-5"
                    strokeWidth={isActive ? 2.4 : 2}
                    aria-hidden="true"
                  />
                </span>
                <span>{item.label}</span>
                {isActive && (
                  <span
                    className="absolute bottom-0 inset-x-6 h-1 rounded-t-full bg-[#1D7440]"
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

import { useCallback, useState } from "react";
import { ClipboardList, ShieldCheck } from "lucide-react";

import { Layout, type TabId } from "./components/Layout";
import { BoxesPage, type BoxesSubTab } from "./pages/BoxesPage";
import { MonitorPage } from "./pages/MonitorPage";

interface PlaceholderCardProps {
  title: string;
  subtitle: string;
  description: string;
  icon: typeof ClipboardList;
}

function PlaceholderCard({
  title,
  subtitle,
  description,
  icon: Icon,
}: PlaceholderCardProps) {
  return (
    <section className="rounded-2xl bg-[#FFFFFF] border border-[#D6E4DC] p-6 text-center space-y-3 mt-2">
      <div className="w-12 h-12 rounded-2xl bg-[#EAF3EE] text-[#1F6E43] flex items-center justify-center mx-auto">
        <Icon className="w-6 h-6" aria-hidden="true" />
      </div>
      <div className="space-y-1">
        <span className="inline-block px-3 py-1 rounded-full text-xs font-bold bg-[#EAF3EE] text-[#1F6E43]">
          {subtitle}
        </span>
        <h2 className="text-lg font-bold text-[#1A241E] pt-1">{title}</h2>
      </div>
      <p className="text-sm text-[#52655A] leading-relaxed max-w-md mx-auto">
        {description}
      </p>
    </section>
  );
}

export function App() {
  const [activeTab, setActiveTab] = useState<TabId>("monitor");
  const [boxesSubTab, setBoxesSubTab] = useState<BoxesSubTab>("boxes");
  const [sensorOnline, setSensorOnline] = useState<boolean | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshSignal, setRefreshSignal] = useState(0);

  const handleHeaderRefresh = useCallback(() => {
    setRefreshSignal((prev) => prev + 1);
  }, []);

  const handleTabChange = useCallback((tab: TabId) => {
    if (tab === "boxes") {
      setBoxesSubTab("boxes");
    }
    setActiveTab(tab);
  }, []);

  const handleNavigateToBoxes = useCallback((subTab: BoxesSubTab = "boxes") => {
    setBoxesSubTab(subTab);
    setActiveTab("boxes");
  }, []);

  return (
    <Layout
      activeTab={activeTab}
      onTabChange={handleTabChange}
      sensorOnline={sensorOnline}
      isRefreshing={isRefreshing}
      onRefresh={
        activeTab === "monitor" || activeTab === "boxes"
          ? handleHeaderRefresh
          : undefined
      }
    >
      {activeTab === "monitor" && (
        <MonitorPage
          refreshSignal={refreshSignal}
          onStatusChange={setSensorOnline}
          onRefreshingChange={setIsRefreshing}
          onNavigateToBoxes={handleNavigateToBoxes}
        />
      )}

      {activeTab === "boxes" && (
        <BoxesPage
          refreshSignal={refreshSignal}
          initialSubTab={boxesSubTab}
          onRefreshingChange={setIsRefreshing}
        />
      )}

      {activeTab === "logbook" && (
        <PlaceholderCard
          title="Logbook Sampah, Panen & Roaster — Sprint 4"
          subtitle="Segera Hadir"
          description="Catat berat sampah organik (RUNA/MBG), hasil panen maggot segar, sangrai roaster, rasio susut maggot kering, dan residu Kasgot."
          icon={ClipboardList}
        />
      )}

      {activeTab === "finance" && (
        <PlaceholderCard
          title="Buku Kas 60:20:20 & Checklist K3 — Sprint 4 & 5"
          subtitle="Segera Hadir"
          description="Transparansi bagi hasil otomatis 60% Upah Kader, 20% Kas Lembaga, 20% Operasional, serta jadwal piket dan checklist K3 harian."
          icon={ShieldCheck}
        />
      )}
    </Layout>
  );
}

export default App;

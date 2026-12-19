import { useCallback, useState } from "react";

import { Layout, type TabId } from "./components/Layout";
import { BoxesPage, type BoxesSubTab } from "./pages/BoxesPage";
import { FinanceK3Page } from "./pages/FinanceK3Page";
import { LogbookPage } from "./pages/LogbookPage";
import { MonitorPage } from "./pages/MonitorPage";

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
      onRefresh={handleHeaderRefresh}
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
        <LogbookPage
          refreshSignal={refreshSignal}
          onRefreshingChange={setIsRefreshing}
        />
      )}

      {activeTab === "finance" && (
        <FinanceK3Page
          refreshSignal={refreshSignal}
          onRefreshingChange={setIsRefreshing}
        />
      )}
    </Layout>
  );
}

export default App;

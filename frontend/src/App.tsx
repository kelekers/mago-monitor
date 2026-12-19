import { useCallback, useState } from "react";

import { Layout, type TabId } from "./components/Layout";
import { BoxesPage, type BoxesSubTab } from "./pages/BoxesPage";
import { FinanceK3Page, type FinanceSubTab } from "./pages/FinanceK3Page";
import { LogbookPage } from "./pages/LogbookPage";
import { MonitorPage } from "./pages/MonitorPage";

export function App() {
  const [activeTab, setActiveTab] = useState<TabId>("monitor");
  const [boxesSubTab, setBoxesSubTab] = useState<BoxesSubTab>("boxes");
  const [financeSubTab, setFinanceSubTab] = useState<FinanceSubTab>("cash");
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
    if (tab === "finance") {
      setFinanceSubTab("cash");
    }
    setActiveTab(tab);
  }, []);

  const handleNavigateToBoxes = useCallback((subTab: BoxesSubTab = "boxes") => {
    setBoxesSubTab(subTab);
    setActiveTab("boxes");
  }, []);

  const handleNavigateToFinance = useCallback(
    (subTab: FinanceSubTab = "k3") => {
      setFinanceSubTab(subTab);
      setActiveTab("finance");
    },
    [],
  );

  const handleNavigateToLogbook = useCallback(() => {
    setActiveTab("logbook");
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
          onNavigateToLogbook={handleNavigateToLogbook}
          onNavigateToFinance={handleNavigateToFinance}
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
          initialSubTab={financeSubTab}
          onRefreshingChange={setIsRefreshing}
        />
      )}
    </Layout>
  );
}

export default App;

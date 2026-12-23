import { useCallback, useState } from "react";

import { Layout, type TabId } from "./components/Layout";
import { HarvestPage } from "./pages/HarvestPage";
import { HomePage } from "./pages/HomePage";

export function App() {
  const [activeTab, setActiveTab] = useState<TabId>("home");
  const [harvestBatchId, setHarvestBatchId] = useState<number | null>(null);
  const [sensorOnline, setSensorOnline] = useState<boolean | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshSignal, setRefreshSignal] = useState(0);

  const handleHeaderRefresh = useCallback(() => {
    setRefreshSignal((prev) => prev + 1);
  }, []);

  const handleTabChange = useCallback((tab: TabId) => {
    if (tab !== "harvest") {
      setHarvestBatchId(null);
    }
    setActiveTab(tab);
  }, []);

  const handleGoToHarvest = useCallback((batchId: number) => {
    setHarvestBatchId(batchId);
    setActiveTab("harvest");
  }, []);

  return (
    <Layout
      activeTab={activeTab}
      onTabChange={handleTabChange}
      sensorOnline={sensorOnline}
      isRefreshing={isRefreshing}
      onRefresh={handleHeaderRefresh}
    >
      {activeTab === "home" && (
        <div key="tab-home" className="animate-page-in">
          <HomePage
            refreshSignal={refreshSignal}
            onStatusChange={setSensorOnline}
            onRefreshingChange={setIsRefreshing}
            onGoToHarvest={handleGoToHarvest}
          />
        </div>
      )}

      {activeTab === "harvest" && (
        <div key="tab-harvest" className="animate-page-in">
          <HarvestPage
            refreshSignal={refreshSignal}
            initialBatchId={harvestBatchId}
            onRefreshingChange={setIsRefreshing}
          />
        </div>
      )}
    </Layout>
  );
}

export default App;

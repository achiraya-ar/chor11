import { useEffect, useMemo, useState } from "react";
import { TopBar } from "./components/TopBar";
import { WorkScreen } from "./screens/WorkScreen";
import { EmployeesScreen } from "./screens/EmployeesScreen";
import { SettingsScreen } from "./screens/SettingsScreen";
import { useStore } from "./lib/store";
import { defaultMonthForYear, fiscalMonths } from "./lib/fiscal";

export type Screen = "work" | "employees" | "settings";

function AppContent() {
  const { data, lastSavedAt } = useStore();
  const sortedYears = useMemo(
    () => [...data.years].sort((a, b) => a.year - b.year),
    [data.years],
  );
  const latestYear = sortedYears[sortedYears.length - 1]?.year ?? 2569;

  const [screen, setScreen] = useState<Screen>("work");
  const [workYear, setWorkYear] = useState<number>(latestYear);
  const [workMonthKey, setWorkMonthKey] = useState<string>(() =>
    defaultMonthForYear(data, latestYear),
  );

  useEffect(() => {
    if (!data.years.some((year) => year.year === workYear)) {
      setWorkYear(latestYear);
      setWorkMonthKey(defaultMonthForYear(data, latestYear));
      return;
    }
    const months = fiscalMonths(workYear);
    if (!months.some((month) => month.key === workMonthKey)) {
      setWorkMonthKey(defaultMonthForYear(data, workYear));
    }
  }, [data, latestYear, workYear, workMonthKey]);

  const navigate = (next: Screen) => {
    setScreen(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="app-shell">
      <TopBar screen={screen} onNavigate={navigate} lastSavedAt={lastSavedAt} />
      <main className="app-main">
        {screen === "work" && (
          <WorkScreen
            yearBE={workYear}
            monthKey={workMonthKey}
            onChangePeriod={(yearBE, monthKey) => {
              setWorkYear(yearBE);
              setWorkMonthKey(monthKey);
            }}
            onNavigate={navigate}
          />
        )}
        {screen === "employees" && <EmployeesScreen />}
        {screen === "settings" && <SettingsScreen />}
      </main>
      <footer className="app-footer">
        <span>Chor11 - ฉ11 • ระบบเอกสารค่าตอบแทนการปฏิบัติงาน</span>
        <span>ข้อมูลถูกเก็บไว้ในเครื่องนี้อัตโนมัติ</span>
      </footer>
    </div>
  );
}

export default function App() {
  return <AppContent />;
}

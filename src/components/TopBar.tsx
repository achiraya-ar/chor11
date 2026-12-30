import { Check, Settings2, Users } from "lucide-react";
import type { Screen } from "../App";

interface TopBarProps {
  screen: Screen;
  onNavigate: (screen: Screen) => void;
  lastSavedAt: number | null;
}

const LINKS: Array<{ id: Screen; label: string; icon: typeof Users }> = [
  { id: "employees", label: "บุคลากร", icon: Users },
  { id: "settings", label: "ตั้งค่า", icon: Settings2 },
];

export function TopBar({ screen, onNavigate, lastSavedAt }: TopBarProps) {
  return (
    <header className="topbar">
      <div className="topbar__inner">
        <button
          type="button"
          className="brand"
          onClick={() => onNavigate("work")}
          aria-label="Chor11 - ฉ11 กลับหน้าบันทึกการปฏิบัติงาน"
        >
          <img
            className="brand__logo"
            src={`${import.meta.env.BASE_URL}logo.svg`}
            alt="โลโก้ Chor11 - ฉ11"
          />
          <span className="brand__text">
            <span className="brand__title">
              Chor11 <span className="brand__dash">-</span>{" "}
              <span className="brand__badge">ฉ11</span>
            </span>
            <span className="brand__subtitle">ระบบเอกสารค่าตอบแทน</span>
          </span>
        </button>

        <div className="topbar__right topbar__right--simple">
          {lastSavedAt && (
            <span className="save-indicator" title="ข้อมูลถูกบันทึกในเครื่องนี้อัตโนมัติ">
              <Check size={14} />
              บันทึกแล้ว
            </span>
          )}
          {LINKS.map((link) => {
            const Icon = link.icon;
            const active = screen === link.id;
            return (
              <button
                key={link.id}
                type="button"
                className={`topbar-link ${active ? "is-active" : ""}`}
                onClick={() => onNavigate(link.id)}
                aria-current={active ? "page" : undefined}
              >
                <Icon size={17} />
                <span>{link.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </header>
  );
}

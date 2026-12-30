import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CalendarPlus,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Circle,
  Download,
  Eraser,
  Eye,
  FileSpreadsheet,
  FileText,
  Info,
  Pencil,
  RotateCcw,
  Trash2,
  UserPlus,
} from "lucide-react";
import { useStore } from "../lib/store";
import {
  DAY_CODES,
  DAY_CODE_MAP,
  type DayCode,
  type Employee,
} from "../types";
import {
  activeEmployees,
  amountForMonth,
  defaultMonthForYear,
  fiscalMonths,
  formatDaysUi,
  getMonthData,
  includedEmployeesForMonth,
  monthInfoFromKey,
  monthStats,
  rateForMonth,
} from "../lib/fiscal";
import {
  THAI_WEEKDAYS_SHORT,
  formatNumber,
  fullName,
  thaiBahtText,
} from "../lib/thai";
import { Avatar, Button, ConfirmDialog, EmptyState, Modal, useToast } from "../components/ui";
import { buildQuickCovers, buildQuickRequest } from "../lib/export/plan";
import { saveExportFiles } from "../lib/export/save";
import {
  DocumentPreviewModal,
  type PreviewRequest,
} from "../components/DocumentPreviewModal";
import type { Screen } from "../App";

interface WorkScreenProps {
  yearBE: number;
  monthKey: string;
  onChangePeriod: (yearBE: number, monthKey: string) => void;
  onNavigate: (screen: Screen) => void;
}

const MARKS = DAY_CODES.filter((item) => item.code !== "ล" && item.code !== "ห");

const BRUSH_LABELS: Record<string, string> = {
  "/": "เต็มวัน",
  "0.5": "ครึ่งวัน",
  "ก": "ลากิจ",
  "พ": "ลาพักผ่อน",
  "ป": "ลาป่วย",
  "ห": "วันหยุดพิเศษ",
};

export function WorkScreen({
  yearBE,
  monthKey,
  onChangePeriod,
  onNavigate,
}: WorkScreenProps) {
  const {
    data,
    toggleIncluded,
    setIncluded,
    setDay,
    fillWeekdays,
    fillDefaultAttendance,
    toggleHoliday,
    clearMonth,
    setMonthPaid,
    setAmountOverride,
  } = useStore();
  const { pushToast } = useToast();

  const yearRecord = data.years.find((year) => year.year === yearBE);
  const info = monthInfoFromKey(monthKey);
  const months = useMemo(() => fiscalMonths(yearBE), [yearBE]);
  const monthData = getMonthData(yearRecord, monthKey);
  const holidaySet = useMemo(
    () => new Set(monthData.specialHolidays ?? []),
    [monthData.specialHolidays],
  );
  const allActive = useMemo(() => activeEmployees(data, monthKey), [data, monthKey]);
  const selected = useMemo(
    () => includedEmployeesForMonth(data, yearRecord, monthKey),
    [data, yearRecord, monthKey],
  );
  const selectedIds = useMemo(() => selected.map((emp) => emp.id), [selected]);
  const stats = useMemo(
    () => monthStats(data, yearRecord, monthKey, selectedIds),
    [data, yearRecord, monthKey, selectedIds],
  );
  const sortedYears = useMemo(
    () => [...data.years].sort((a, b) => a.year - b.year),
    [data.years],
  );

  const [brush, setBrush] = useState<DayCode | null>("/");
  const [holidayMode, setHolidayMode] = useState(false);
  /** โทนสีของเครื่องหมายที่เลือก ใช้ไฮไลต์ปุ่มและสีพรีวิวตอนชี้ช่องวัน */
  const brushTone = holidayMode
    ? "holiday"
    : brush === null
      ? "eraser"
      : brush === "/"
        ? "work"
        : "leave";
  const [confirmClear, setConfirmClear] = useState(false);
  const [overrideTarget, setOverrideTarget] = useState<Employee | null>(null);
  const [overrideValue, setOverrideValue] = useState("");
  const [exporting, setExporting] = useState<"all" | "cover" | "request" | null>(null);
  const [preview, setPreview] = useState<PreviewRequest | null>(null);
  const [periodMenu, setPeriodMenu] = useState<"year" | "month" | null>(null);
  const yearMenuRef = useRef<HTMLDivElement | null>(null);
  const monthMenuRef = useRef<HTMLDivElement | null>(null);
  const [coverGroups, setCoverGroups] = useState<string[][]>(() =>
    selectedIds.length > 0 ? [selectedIds] : [],
  );
  const coverPeriodRef = useRef("");
  const coverPeriodKey = `${yearBE}:${monthKey}`;
  const coverSelectedKey = selectedIds.join("|");

  const isPaintingRef = useRef(false);
  const paintedRef = useRef<Set<string>>(new Set());
  const dragActionRef = useRef<DayCode | null | undefined>(undefined);

  useEffect(() => {
    const stop = () => {
      isPaintingRef.current = false;
      paintedRef.current.clear();
      dragActionRef.current = undefined;
    };
    window.addEventListener("mouseup", stop);
    window.addEventListener("blur", stop);
    return () => {
      window.removeEventListener("mouseup", stop);
      window.removeEventListener("blur", stop);
    };
  }, []);

  useEffect(() => {
    isPaintingRef.current = false;
    paintedRef.current.clear();
    dragActionRef.current = undefined;
    setOverrideTarget(null);
    setHolidayMode(false);
    setPeriodMenu(null);
  }, [monthKey, yearBE]);

  useEffect(() => {
    if (!periodMenu) return;
    const handlePointerDown = (event: MouseEvent) => {
      const activeRef = periodMenu === "year" ? yearMenuRef.current : monthMenuRef.current;
      if (!activeRef?.contains(event.target as Node)) {
        setPeriodMenu(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPeriodMenu(null);
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [periodMenu]);

  // ค่าเริ่มต้น: วันจันทร์–ศุกร์ที่ผ่านมาแล้ว (ถึงวันนี้) = มาทำงาน (/)
  // เฉพาะช่องที่ยังว่าง — ไม่ทับเครื่องหมายลา/พัก/ป่วย/วันหยุดพิเศษที่มีอยู่แล้ว
  useEffect(() => {
    fillDefaultAttendance(yearBE, monthKey);
  }, [yearBE, monthKey, data.employees, fillDefaultAttendance]);

  // จัดกลุ่มคนในใบปะหน้า: เริ่มต้นทุกคนอยู่ในใบปะหน้า 1
  // - เปลี่ยนเดือน/ปี = เริ่มใหม่เป็นใบเดียว
  // - เปลี่ยนคนที่เลือก = เก็บกลุ่มเดิมไว้ ตัดคนที่ไม่เลือกออก และเพิ่มคนใหม่เข้าใบปะหน้า 1
  useEffect(() => {
    setCoverGroups((prev) => {
      if (coverPeriodRef.current !== coverPeriodKey) {
        coverPeriodRef.current = coverPeriodKey;
        return selectedIds.length > 0 ? [selectedIds] : [];
      }
      const selectedSet = new Set(selectedIds);
      const next = prev
        .map((group) => group.filter((id) => selectedSet.has(id)))
        .filter((group) => group.length > 0);
      const assigned = new Set(next.flat());
      const newcomers = selectedIds.filter((id) => !assigned.has(id));
      if (newcomers.length > 0) {
        if (next.length === 0) next.push([...newcomers]);
        else next[0] = [...next[0], ...newcomers];
      }
      return next;
    });
  }, [coverPeriodKey, coverSelectedKey]);

  const coverDetails = useMemo(() => {
    const selectedById = new Map(selected.map((emp) => [emp.id, emp]));
    return coverGroups
      .map((ids) => {
        const employees = ids
          .map((id) => selectedById.get(id))
          .filter((emp): emp is Employee => Boolean(emp));
        const amount = employees.reduce(
          (sum, emp) => sum + amountForMonth(emp, monthKey, monthData),
          0,
        );
        return { ids: employees.map((emp) => emp.id), employees, amount };
      })
      .filter((group) => group.employees.length > 0);
  }, [coverGroups, selected, monthKey, monthData]);

  const handleCoverMove = (employeeId: string, value: string) => {
    setCoverGroups((prev) => {
      const next = prev.map((group) => [...group]).filter((group) => group.length > 0);
      const sourceIndex = next.findIndex((group) => group.includes(employeeId));
      if (sourceIndex === -1) return prev;
      if (value === "new") {
        const source = next[sourceIndex].filter((id) => id !== employeeId);
        if (source.length === 0) next.splice(sourceIndex, 1);
        else next[sourceIndex] = source;
        next.push([employeeId]);
        return next;
      }
      const targetOriginal = Number(value);
      if (
        !Number.isInteger(targetOriginal) ||
        targetOriginal < 0 ||
        targetOriginal >= prev.length ||
        targetOriginal === sourceIndex
      ) {
        return prev;
      }
      const source = next[sourceIndex].filter((id) => id !== employeeId);
      const sourceEmptied = source.length === 0;
      if (sourceEmptied) next.splice(sourceIndex, 1);
      else next[sourceIndex] = source;
      const targetIndex =
        sourceEmptied && sourceIndex < targetOriginal ? targetOriginal - 1 : targetOriginal;
      const destination = next[targetIndex];
      if (!destination) return prev;
      next[targetIndex] = [...destination, employeeId];
      return next;
    });
  };

  const applyCell = (employeeId: string, day: number, code: DayCode | null) => {
    setDay(yearBE, monthKey, employeeId, day, code);
  };

  /** วันเสาร์–อาทิตย์เป็นวันหยุด ไม่ใช้วันทำการ จึงใส่เครื่องหมายใด ๆ ไม่ได้ */
  const isWeekend = (day: number) => {
    const dow = new Date(info.yearCE, info.month - 1, day).getDay();
    return dow === 0 || dow === 6;
  };

  /** โหมด "/" ทำงานแบบสลับ: ช่องว่าง → ใส่ /, ช่องที่เป็น / → ลบ */
  const resolveAction = (employeeId: string, day: number): DayCode | null => {
    if (brush === null) return null;
    if (brush === "/") {
      const existing = monthData.attendance[employeeId]?.[String(day)];
      return existing === "/" ? null : "/";
    }
    return brush;
  };

  const handleCellMouseDown = (
    event: React.MouseEvent<HTMLButtonElement>,
    employeeId: string,
    day: number,
  ) => {
    const weekend = isWeekend(day);
    if (holidayMode) {
      event.preventDefault();
      if (!weekend) toggleHoliday(yearBE, monthKey, day);
      return;
    }
    if (event.button !== 0) return;
    event.preventDefault();
    if (weekend) return;
    if (holidaySet.has(day)) {
      // วันหยุดพิเศษ: ใช้เครื่องหมายลบ (เหมือนลบเครื่องหมายลาอื่น ๆ) เพื่อยกเลิกวันหยุด
      if (brush === null) toggleHoliday(yearBE, monthKey, day);
      return;
    }
    const action = resolveAction(employeeId, day);
    isPaintingRef.current = true;
    dragActionRef.current = action;
    paintedRef.current = new Set([`${employeeId}:${day}`]);
    applyCell(employeeId, day, action);
  };

  const handleCellMouseEnter = (employeeId: string, day: number) => {
    if (!isPaintingRef.current || holidayMode || isWeekend(day) || holidaySet.has(day)) return;
    if (dragActionRef.current === undefined) return;
    const key = `${employeeId}:${day}`;
    if (paintedRef.current.has(key)) return;
    paintedRef.current.add(key);
    applyCell(employeeId, day, dragActionRef.current);
  };

  const handleCellKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    employeeId: string,
    day: number,
  ) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      const weekend = isWeekend(day);
      if (holidayMode) {
        if (!weekend) toggleHoliday(yearBE, monthKey, day);
        return;
      }
      if (weekend) return;
      if (holidaySet.has(day)) {
        if (brush === null) toggleHoliday(yearBE, monthKey, day);
        return;
      }
      applyCell(employeeId, day, resolveAction(employeeId, day));
    }
  };

  const handleYearChange = (nextYear: number) => {
    onChangePeriod(nextYear, defaultMonthForYear(data, nextYear));
  };

  const moveMonth = (delta: number) => {
    const index = months.findIndex((month) => month.key === monthKey);
    const nextIndex = index + delta;
    if (nextIndex >= 0 && nextIndex < months.length) {
      onChangePeriod(yearBE, months[nextIndex].key);
    }
  };

  const isPaid = Boolean(monthData.paid);
  const handleTogglePaid = () => {
    const next = !isPaid;
    setMonthPaid(yearBE, monthKey, next);
    pushToast(
      next
        ? `ทำเครื่องหมายว่าจ่ายค่าตอบแทนเดือน${info.fullLabel} แล้ว`
        : `เปลี่ยนเดือน${info.fullLabel} เป็นยังไม่ได้จ่าย`,
      next ? "success" : "info",
    );
  };
  const handleSelectAll = () => {
    setIncluded(yearBE, monthKey, null);
  };

  const handleSelectNone = () => {
    setIncluded(yearBE, monthKey, []);
  };

  const handleFillWeekdays = () => {
    if (selected.length === 0) return;
    fillWeekdays(yearBE, monthKey, selectedIds);
    pushToast(`เติมเครื่องหมาย / ให้วันจันทร์–ศุกร์ในช่องว่างของ ${selected.length} คนแล้ว`);
  };

  const handleExportCover = async (): Promise<Array<{ blob: Blob; filename: string }>> => {
    if (coverDetails.length === 0) return [];
    return buildQuickCovers(
      data,
      yearBE,
      monthKey,
      coverDetails.map((group) => group.ids),
    );
  };

  const handleExportRequests = async (): Promise<Array<{ blob: Blob; filename: string }>> => {
    const files = [];
    for (const emp of selected) {
      files.push(await buildQuickRequest(data, yearBE, monthKey, emp.id));
    }
    return files;
  };

  const runExport = async (mode: "all" | "cover" | "request") => {
    if (selected.length === 0) {
      pushToast("เลือกคนที่จะเบิกก่อนนะคะ อย่างน้อย 1 คน", "info");
      return;
    }
    setExporting(mode);
    try {
      let files: Array<{ blob: Blob; filename: string }> = [];
      if (mode === "cover") files = await handleExportCover();
      else if (mode === "request") files = await handleExportRequests();
      else {
        const cover = await handleExportCover();
        const requests = await handleExportRequests();
        files = [...cover, ...requests];
      }
      const folderName = `Chor11 ${info.sheetCode} (${selected.length} คน)`;
      const result = await saveExportFiles(files, folderName);
      pushToast(result.message, result.saved ? "success" : "info");
    } catch (error) {
      console.error(error);
      pushToast(
        error instanceof Error ? `ส่งออกไม่สำเร็จ: ${error.message}` : "ส่งออกไฟล์ไม่สำเร็จ",
        "error",
      );
    } finally {
      setExporting(null);
    }
  };

  const openPreview = (kind: "cover" | "request", employeeIds?: string[]) => {
    const ids = employeeIds && employeeIds.length > 0 ? employeeIds : selectedIds;
    if (ids.length === 0) {
      pushToast("เลือกคนที่จะเบิกก่อนดูตัวอย่าง", "info");
      return;
    }
    setPreview({
      kind,
      yearBE,
      monthKey,
      employeeId: ids[0],
      employeeIds: ids,
    });
  };

  const openOverrideModal = (employee: Employee) => {
    const current = amountForMonth(employee, monthKey, monthData);
    setOverrideTarget(employee);
    setOverrideValue(String(current));
  };

  const saveOverride = () => {
    if (!overrideTarget) return;
    const amount = Number(overrideValue.replace(/,/g, ""));
    if (!Number.isFinite(amount) || amount < 0) {
      pushToast("กรุณากรอกจำนวนเงินให้ถูกต้อง", "error");
      return;
    }
    setAmountOverride(yearBE, monthKey, overrideTarget.id, Math.round(amount * 100) / 100);
    setOverrideTarget(null);
    pushToast(`กำหนดยอดเงินของ ${overrideTarget.firstName} เป็น ${formatNumber(amount)} บาทแล้ว`);
  };

  const resetOverride = () => {
    if (!overrideTarget) return;
    setAmountOverride(yearBE, monthKey, overrideTarget.id, null);
    setOverrideTarget(null);
    pushToast("กลับไปใช้ยอดเงินตามอัตราปกติแล้ว");
  };

  const today = new Date();
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
  const todayDay = todayKey === monthKey ? today.getDate() : null;
  const missingCount = stats.rows.filter((row) => row.markedCells === 0).length;
  const monthIndex = months.findIndex((month) => month.key === monthKey);
  const totalExportFiles = coverDetails.length + selected.length;

  return (
    <div className="page page--work">
      <div className="work-header">
        <div className="work-heading">
          <h1>{info.fullLabel}</h1>
          <button
            type="button"
            className={`paid-status ${isPaid ? "is-paid" : ""}`}
            onClick={handleTogglePaid}
            aria-pressed={isPaid}
            title={
              isPaid
                ? "คลิกเพื่อเปลี่ยนเป็นยังไม่ได้จ่าย"
                : "คลิกเพื่อบันทึกว่าเดือนนี้จ่ายค่าตอบแทนแล้ว"
            }
          >
            <span className="paid-status__icon" aria-hidden="true">
              {isPaid ? <CheckCircle2 size={17} /> : <Circle size={16} />}
            </span>
            <span className="paid-status__text">
              <strong>{isPaid ? "จ่ายแล้ว" : "ยังไม่ได้จ่าย"}</strong>
            </span>
          </button>
        </div>
        <div className="work-period-controls">
          <div className="year-select-wrap" ref={yearMenuRef}>
            <span>ปีงบประมาณ</span>
            <button
              type="button"
              className="month-picker__trigger year-picker__trigger"
              onClick={() => setPeriodMenu((prev) => (prev === "year" ? null : "year"))}
              aria-haspopup="listbox"
              aria-expanded={periodMenu === "year"}
              aria-label="เลือกปีงบประมาณ"
            >
              <span className="month-picker__value">ปีงบ {yearBE}</span>
              <ChevronDown
                size={15}
                className={`month-picker__caret ${periodMenu === "year" ? "is-open" : ""}`.trim()}
              />
            </button>
            {periodMenu === "year" && (
              <div
                className="month-picker__menu year-picker__menu"
                role="listbox"
                aria-label="เลือกปีงบประมาณ"
              >
                {sortedYears.map((year) => {
                  const active = year.year === yearBE;
                  return (
                    <button
                      key={year.year}
                      type="button"
                      role="option"
                      aria-selected={active}
                      className={`month-picker__option ${active ? "is-active" : ""}`.trim()}
                      onClick={() => {
                        setPeriodMenu(null);
                        if (year.year !== yearBE) handleYearChange(year.year);
                      }}
                    >
                      <span className="month-picker__option-label">ปีงบ {year.year}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
          <div className="year-select-wrap month-select-wrap" ref={monthMenuRef}>
            <span>เดือน</span>
            <button
              type="button"
              className={`month-picker__trigger ${isPaid ? "is-paid" : ""}`}
              onClick={() => setPeriodMenu((prev) => (prev === "month" ? null : "month"))}
              aria-haspopup="listbox"
              aria-expanded={periodMenu === "month"}
              aria-label="เลือกเดือน"
            >
              <span className="month-picker__value">{info.fullLabel}</span>
              {isPaid && <span className="month-picker__paid">✓ จ่ายแล้ว</span>}
              <ChevronDown
                size={15}
                className={`month-picker__caret ${periodMenu === "month" ? "is-open" : ""}`.trim()}
              />
            </button>
            {periodMenu === "month" && (
              <div className="month-picker__menu" role="listbox" aria-label="เลือกเดือน">
                {months.map((month) => {
                  const monthPaid = Boolean(yearRecord?.months[month.key]?.paid);
                  const active = month.key === monthKey;
                  return (
                    <button
                      key={month.key}
                      type="button"
                      role="option"
                      aria-selected={active}
                      className={`month-picker__option ${monthPaid ? "is-paid" : ""} ${active ? "is-active" : ""}`.trim()}
                      onClick={() => {
                        setPeriodMenu(null);
                        if (month.key !== monthKey) onChangePeriod(yearBE, month.key);
                      }}
                    >
                      <span className="month-picker__option-label">{month.fullLabel}</span>
                      {monthPaid && <span className="month-picker__paid">✓ จ่ายแล้ว</span>}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
          <div className="month-arrows">
            <button
              type="button"
              className="icon-btn icon-btn--outline"
              onClick={() => moveMonth(-1)}
              disabled={monthIndex <= 0}
              aria-label="เดือนก่อนหน้า"
              title="เดือนก่อนหน้า"
            >
              <ChevronLeft size={19} />
            </button>
            <button
              type="button"
              className="icon-btn icon-btn--outline"
              onClick={() => moveMonth(1)}
              disabled={monthIndex >= months.length - 1}
              aria-label="เดือนถัดไป"
              title="เดือนถัดไป"
            >
              <ChevronRight size={19} />
            </button>
          </div>
        </div>
      </div>

      <section className="card step-card">
        <div className="step-card__head">
          <div className="step-card__title">
            <span className="step-badge">1</span>
            <h2>เลือกคนที่จะเบิก</h2>
          </div>
          {allActive.length > 0 && (
            <div className="step-card__tools">
              <span className="selection-pill">
                เลือก {selected.length} คน • {formatNumber(stats.totalAmount)} บาท
              </span>
              <button type="button" className="link-btn" onClick={handleSelectAll}>
                เลือกทุกคน
              </button>
              <span className="tool-dot">•</span>
              <button type="button" className="link-btn" onClick={handleSelectNone}>
                ล้างที่เลือก
              </button>
            </div>
          )}
        </div>

        {allActive.length === 0 ? (
          <EmptyState
            icon={<UserPlus size={28} />}
            title="ยังไม่มีบุคลากรในเดือนนี้"
            description="เพิ่มบุคลากรและกำหนดช่วงเวลาปฏิบัติงานก่อน แล้วกลับมาบันทึกวันและส่งออกเอกสาร ฉ.11"
            action={
              <Button icon={<UserPlus size={17} />} onClick={() => onNavigate("employees")}>
                ไปหน้าบุคลากร
              </Button>
            }
          />
        ) : (
          <div className="person-picker" role="group" aria-label="เลือกคนที่จะเบิก">
            {allActive.map((emp) => {
              const isSelected = selectedIds.includes(emp.id);
              const amount = amountForMonth(emp, monthKey, monthData);
              return (
                <button
                  key={emp.id}
                  type="button"
                  className={`person-card ${isSelected ? "is-selected" : ""}`}
                  onClick={() => toggleIncluded(yearBE, monthKey, emp.id)}
                  aria-pressed={isSelected}
                  title={isSelected ? "คลิกเพื่อเอาคนนี้ออกจากใบปะหน้า" : "คลิกเพื่อเพิ่มคนนี้ในใบปะหน้า"}
                >
                  <Avatar employee={emp} size={42} />
                  <span className="person-card__info">
                    <strong>{fullName(emp)}</strong>
                    <small>{emp.position}</small>
                  </span>
                  <span className="person-card__amount">
                    {formatNumber(amount)} <small>บาท</small>
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {allActive.length > 0 && (
        <section className="card step-card attendance-card attendance-card--simple">
          <div className="step-card__head">
            <div className="step-card__title">
              <span className="step-badge">2</span>
              <div>
                <h2>บันทึกวันทำงาน</h2>
                <p>คลิกหรือลากในช่องวันเพื่อใส่/ลบเครื่องหมาย — คลิกเลขวันเพื่อตั้งวันหยุดพิเศษ</p>
              </div>
            </div>
            <div className="attendance-toolbar__actions">
              <Button
                variant="soft"
                size="sm"
                icon={<CalendarPlus size={16} />}
                onClick={handleFillWeekdays}
                disabled={selected.length === 0}
                title="เติมเครื่องหมาย / ให้วันจันทร์–ศุกร์ในช่องที่ยังว่างของคนที่เลือก"
              >
                เติม จ.–ศ.
              </Button>
              <Button
                variant="ghost"
                size="sm"
                icon={<Trash2 size={15} />}
                onClick={() => setConfirmClear(true)}
                disabled={!stats.hasAny}
              >
                ล้างเดือนนี้
              </Button>
            </div>
          </div>

          <div className="attendance-toolbar attendance-toolbar--simple">
            <div className="brush-palette">
              <span className="brush-palette__label">เครื่องหมาย</span>
              <div className="brush-group" role="group" aria-label="เลือกเครื่องหมาย">
                {MARKS.map((item) => (
                  <button
                    key={item.code}
                    type="button"
                    className={`brush-btn brush-btn--${item.tone} ${!holidayMode && brush === item.code ? "is-active" : ""}`}
                    onClick={() => {
                      setHolidayMode(false);
                      setBrush(item.code);
                    }}
                    title={
                      item.code === "/"
                        ? "คลิกช่องว่างเพื่อใส่ / หรือคลิกช่องที่มี / เพื่อลบ"
                        : item.label
                    }
                    aria-pressed={!holidayMode && brush === item.code}
                  >
                    <span className="brush-btn__symbol">{item.code}</span>
                    <span className="brush-btn__label">
                      {BRUSH_LABELS[item.code] ?? item.label}
                    </span>
                  </button>
                ))}
                <button
                  type="button"
                  className={`brush-btn brush-btn--holiday ${holidayMode ? "is-active" : ""}`}
                  onClick={() => setHolidayMode((prev) => !prev)}
                  title="เลือกแล้วคลิกช่องวันหรือเลขวันเพื่อกำหนด/ยกเลิกวันหยุดพิเศษ (ใช้กับทุกคนในเดือนนี้) — หรือเลือกเครื่องหมายลบแล้วคลิกช่องวันหยุดเพื่อยกเลิก"
                  aria-pressed={holidayMode}
                >
                  <span className="brush-btn__symbol">
                    <span className="holiday-dot-swatch" aria-hidden="true" />
                  </span>
                  <span className="brush-btn__label">วันหยุดพิเศษ</span>
                </button>
                <button
                  type="button"
                  className={`brush-btn brush-btn--eraser ${!holidayMode && brush === null ? "is-active" : ""}`}
                  onClick={() => {
                    setHolidayMode(false);
                    setBrush(null);
                  }}
                  title="ลบเครื่องหมายในช่องวันที่คลิก — หรือคลิกช่องวันหยุดพิเศษเพื่อยกเลิกวันหยุด"
                  aria-pressed={!holidayMode && brush === null}
                >
                  <span className="brush-btn__symbol">
                    <Eraser size={15} />
                  </span>
                  <span className="brush-btn__label">ลบ</span>
                </button>
              </div>
            </div>
          </div>

          {selected.length === 0 ? (
            <div className="select-first-hint">
              <Info size={20} />
              <div>
                <strong>เลือกคนที่จะเบิกด้านบนก่อนนะคะ</strong>
              </div>
              <Button variant="soft" size="sm" onClick={handleSelectAll}>
                เลือกทุกคน
              </Button>
            </div>
          ) : (
            <>
              <div className="attendance-scroll">
                <table className={`attendance-table brush-tone-${brushTone}`}>
                  <thead>
                    <tr>
                      <th className="att-sticky att-name-head">
                        <span>ชื่อ – สกุล</span>
                        <small>ตำแหน่ง</small>
                      </th>
                      {Array.from({ length: info.days }, (_, index) => {
                        const day = index + 1;
                        const dow = new Date(info.yearCE, info.month - 1, day).getDay();
                        const weekend = dow === 0 || dow === 6;
                        const holiday = holidaySet.has(day);
                        return (
                          <th
                            key={day}
                            className={`att-day-head ${weekend ? "is-weekend" : ""} ${todayDay === day ? "is-today" : ""} ${holiday ? "is-holiday" : ""}`}
                          >
                            <button
                              type="button"
                              className="att-day-head__btn"
                              disabled={weekend}
                              onClick={() => toggleHoliday(yearBE, monthKey, day)}
                              title={
                                weekend
                                  ? "วันเสาร์–อาทิตย์ เป็นวันหยุด ไม่ต้องกำหนดวันหยุดพิเศษ"
                                  : holiday
                                    ? "คลิกเพื่อยกเลิกวันหยุดพิเศษ"
                                    : "คลิกเพื่อกำหนดวันหยุดพิเศษ"
                              }
                              aria-label={
                                weekend
                                  ? `วันที่ ${day} วันหยุด`
                                  : `วันที่ ${day} ${holiday ? "วันหยุดพิเศษ (คลิกเพื่อยกเลิก)" : "(คลิกเพื่อกำหนดวันหยุดพิเศษ)"}`
                              }
                              aria-pressed={holiday}
                            >
                              <span className="att-day-head__num">{day}</span>
                              <span className="att-day-head__dow">
                                {THAI_WEEKDAYS_SHORT[dow]}
                              </span>
                            </button>
                          </th>
                        );
                      })}
                      <th className="att-total-head">รวมวัน</th>
                      <th className="att-amount-head">ค่าตอบแทน</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.rows.map((row) => {
                      const emp = row.employee;
                      const days = monthData.attendance[emp.id] ?? {};
                      return (
                        <tr key={emp.id}>
                          <td className="att-sticky att-name-cell">
                            <Avatar employee={emp} size={36} />
                            <div className="att-name-cell__text">
                              <strong>{fullName(emp)}</strong>
                              <span>{emp.position}</span>
                            </div>
                          </td>
                          {Array.from({ length: info.days }, (_, index) => {
                            const day = index + 1;
                            const dow = new Date(info.yearCE, info.month - 1, day).getDay();
                            const weekend = dow === 0 || dow === 6;
                            const holiday = holidaySet.has(day);
                            const code = days[String(day)];
                            const meta = code ? DAY_CODE_MAP[code] : null;
                            return (
                              <td
                                key={day}
                                className={`att-day-cell ${weekend ? "is-weekend" : ""} ${todayDay === day ? "is-today" : ""} ${holiday ? "is-holiday" : ""}`}
                              >
                                <button
                                  type="button"
                                  className={`day-cell ${code ? `is-marked mark-${meta?.tone ?? "work"}` : ""}`}
                                  disabled={weekend}
                                  onMouseDown={(event) => handleCellMouseDown(event, emp.id, day)}
                                  onMouseEnter={() => handleCellMouseEnter(emp.id, day)}
                                  onKeyDown={(event) => handleCellKeyDown(event, emp.id, day)}
                                  onDragStart={(event) => event.preventDefault()}
                                  aria-label={`${emp.firstName} วันที่ ${day} ${
                                    weekend
                                      ? "วันเสาร์–อาทิตย์ (วันหยุด)"
                                      : holiday
                                        ? brush === null
                                          ? "วันหยุดพิเศษ (คลิกเพื่อยกเลิก)"
                                          : "วันหยุดพิเศษ"
                                        : code
                                          ? `สถานะ ${meta?.label ?? code}`
                                          : "ยังไม่ระบุ"
                                  }`}
                                  title={`${emp.firstName} วันที่ ${day} • ${
                                    weekend
                                      ? "วันเสาร์–อาทิตย์ (ไม่ใช้วันทำการ)"
                                      : holiday
                                        ? brush === null
                                          ? "วันหยุดพิเศษ (คลิกเพื่อยกเลิก)"
                                          : "วันหยุดพิเศษ"
                                        : code
                                          ? (meta?.label ?? code)
                                          : "ว่าง"
                                  }`}
                                >
                                  {code === "0.5" ? "0.5" : code ?? ""}
                                </button>
                              </td>
                            );
                          })}
                          <td className="att-total-cell">
                            <strong>{formatDaysUi(row.days)}</strong>
                            <span>วัน</span>
                          </td>
                          <td className="att-amount-cell">
                            <button
                              type="button"
                              className={`amount-btn ${row.isOverride ? "is-override" : ""}`}
                              onClick={() => openOverrideModal(emp)}
                              title="คลิกเพื่อกำหนดยอดเงินเฉพาะเดือนนี้"
                            >
                              <span>{formatNumber(row.amount)}</span>
                              <Pencil size={12} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="attendance-mobile">
                {stats.rows.map((row) => {
                  const emp = row.employee;
                  const days = monthData.attendance[emp.id] ?? {};
                  const firstDow = new Date(info.yearCE, info.month - 1, 1).getDay();
                  return (
                    <div key={emp.id} className="att-mobile-card">
                      <div className="att-mobile-head">
                        <div className="att-mobile-person">
                          <Avatar employee={emp} size={34} />
                          <div>
                            <strong>{fullName(emp)}</strong>
                            <span>{emp.position}</span>
                          </div>
                        </div>
                        <div className="att-mobile-totals">
                          <strong>
                            {formatDaysUi(row.days)} <small>วัน</small>
                          </strong>
                          <button
                            type="button"
                            className={`amount-btn ${row.isOverride ? "is-override" : ""}`}
                            onClick={() => openOverrideModal(emp)}
                            title="คลิกเพื่อกำหนดยอดเงินเฉพาะเดือนนี้"
                          >
                            <span>{formatNumber(row.amount)}</span>
                            <Pencil size={12} />
                          </button>
                        </div>
                      </div>
                      <div className="att-mobile-weekdays" aria-hidden="true">
                        {THAI_WEEKDAYS_SHORT.map((label) => (
                          <span key={label}>{label}</span>
                        ))}
                      </div>
                      <div className="att-mobile-grid">
                        {Array.from({ length: firstDow }, (_, index) => (
                          <span key={`pad-${index}`} className="att-mobile-pad" aria-hidden="true" />
                        ))}
                        {Array.from({ length: info.days }, (_, index) => {
                          const day = index + 1;
                          const dow = new Date(info.yearCE, info.month - 1, day).getDay();
                          const weekend = dow === 0 || dow === 6;
                          const holiday = holidaySet.has(day);
                          const code = days[String(day)];
                          const meta = code ? DAY_CODE_MAP[code] : null;
                          return (
                            <button
                              key={day}
                              type="button"
                              className={`att-mobile-day ${weekend ? "is-weekend" : ""} ${todayDay === day ? "is-today" : ""} ${holiday ? "is-holiday" : ""} ${code ? `is-marked mark-${meta?.tone ?? "work"}` : ""}`}
                              disabled={weekend}
                              onMouseDown={(event) => handleCellMouseDown(event, emp.id, day)}
                              onMouseEnter={() => handleCellMouseEnter(emp.id, day)}
                              onKeyDown={(event) => handleCellKeyDown(event, emp.id, day)}
                              aria-label={`${emp.firstName} วันที่ ${day} ${
                                weekend
                                  ? "วันเสาร์–อาทิตย์ (วันหยุด)"
                                  : holiday
                                    ? brush === null
                                      ? "วันหยุดพิเศษ (คลิกเพื่อยกเลิก)"
                                      : "วันหยุดพิเศษ"
                                    : code
                                      ? `สถานะ ${meta?.label ?? code}`
                                      : "ยังไม่ระบุ"
                              }`}
                              title={`${emp.firstName} วันที่ ${day} • ${
                                weekend
                                  ? "วันเสาร์–อาทิตย์ (ไม่ใช้วันทำการ)"
                                  : holiday
                                    ? brush === null
                                      ? "วันหยุดพิเศษ (คลิกเพื่อยกเลิก)"
                                      : "วันหยุดพิเศษ"
                                    : code
                                      ? (meta?.label ?? code)
                                      : "ว่าง"
                              }`}
                            >
                              <span className="att-mobile-day__num">{day}</span>
                              {code && <span className="att-mobile-day__code">{code}</span>}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>
      )}

      {allActive.length > 0 && (
        <section className="card step-card export-card export-card--simple">
          <div className="step-card__head">
            <div className="step-card__title">
              <span className="step-badge">3</span>
              <h2>ส่งออกเอกสาร</h2>
            </div>
            <div className="export-preview-links">
              <button
                type="button"
                className="link-btn"
                onClick={() => openPreview("cover", coverDetails[0]?.ids)}
                disabled={selected.length === 0}
                title={
                  coverDetails.length > 1
                    ? "ดูตัวอย่างใบปะหน้า 1 (ดูแยกแต่ละใบได้ในหัวข้อจัดคนในใบปะหน้า)"
                    : "ดูตัวอย่างใบปะหน้า ฉ.11"
                }
              >
                <Eye size={15} /> ดูตัวอย่างใบปะหน้า
              </button>
              <button
                type="button"
                className="link-btn"
                onClick={() => openPreview("request")}
                disabled={selected.length === 0}
              >
                <Eye size={15} /> ดูตัวอย่างใบขอรับเงิน
              </button>
            </div>
          </div>

          <div className="export-simple-body">
            <div className="export-simple-summary">
              <div className="export-simple-people">
                <span className="export-simple-label">
                  {selected.length > 0
                    ? `ผู้ขอเบิกในเดือนนี้ (${selected.length} คน)`
                    : "ยังไม่ได้เลือกผู้ขอเบิก"}
                </span>
                {selected.length > 0 ? (
                  <div className="export-people-chips">
                    {selected.map((emp) => (
                      <span key={emp.id} className="export-person-chip">
                        <Avatar employee={emp} size={24} />
                        {emp.firstName}
                      </span>
                    ))}
                  </div>
                ) : (
                  <span className="export-simple-empty">
                    เลือกคนจากข้อ 1 ด้านบน
                  </span>
                )}
              </div>
              <div className="export-simple-total">
                <span>รวมเป็นเงินทั้งสิ้น</span>
                <strong>
                  {formatNumber(stats.totalAmount)} <small>บาท</small>
                </strong>
                <em>({thaiBahtText(stats.totalAmount)})</em>
              </div>
            </div>

            {selected.length > 0 && coverDetails.length > 0 && (
              <div className="cover-builder">
                <div className="cover-builder__head">
                  <div className="cover-builder__title">
                    <strong>จัดคนในใบปะหน้า ฉ.11</strong>
                    <span className="cover-builder__hint">
                      คนที่อยู่ในใบปะหน้าเดียวกันจะออกในแผ่นเดียวกัน — ใช้ช่องด้านขวาของแต่ละคนเพื่อย้ายไปใบปะหน้าอื่นหรือสร้างใบใหม่
                    </span>
                  </div>
                  <span className="cover-builder__badge">
                    {coverDetails.length} ใบปะหน้า
                  </span>
                </div>
                <div className="cover-builder__groups">
                  {coverDetails.map((group, groupIndex) => (
                    <div className="cover-group" key={groupIndex}>
                      <div className="cover-group__head">
                        <span className="cover-group__title">ใบปะหน้า {groupIndex + 1}</span>
                        <span className="cover-group__meta">
                          {group.employees.length} คน · {formatNumber(group.amount)} บาท
                        </span>
                        <button
                          type="button"
                          className="link-btn cover-group__preview"
                          onClick={() => openPreview("cover", group.ids)}
                        >
                          <Eye size={14} /> ดูตัวอย่าง
                        </button>
                      </div>
                      <div className="cover-group__members">
                        {group.employees.map((emp) => (
                          <div className="cover-member" key={emp.id}>
                            <Avatar employee={emp} size={28} />
                            <div className="cover-member__text">
                              <strong>{fullName(emp)}</strong>
                              <small>
                                {formatNumber(amountForMonth(emp, monthKey, monthData))} บาท
                              </small>
                            </div>
                            <select
                              className="select cover-member__select"
                              value={groupIndex}
                              aria-label={`ใบปะหน้าของ ${fullName(emp)}`}
                              onChange={(event) =>
                                handleCoverMove(emp.id, event.target.value)
                              }
                            >
                              {coverDetails.map((_, index) => (
                                <option key={index} value={index}>
                                  ใบปะหน้า {index + 1}
                                </option>
                              ))}
                              <option value="new">＋ ย้ายไปใบปะหน้าใหม่</option>
                            </select>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {missingCount > 0 && selected.length > 0 && (
              <div className="export-warning">
                <AlertTriangle size={15} />
                <span>
                  ยังมีอีก {missingCount} คนที่ยังไม่ได้บันทึกวันในเดือนนี้ — ตรวจสอบก่อนส่งออก
                </span>
              </div>
            )}

            <div className="export-simple-actions">
              <Button
                variant="gold"
                size="lg"
                icon={<Download size={19} />}
                loading={exporting === "all"}
                disabled={selected.length === 0 || exporting !== null}
                onClick={() => runExport("all")}
                className="export-all-btn"
                title={
                  coverDetails.length > 1
                    ? `ใบปะหน้า ${coverDetails.length} ไฟล์ + ใบขอรับเงินแยกตามรายชื่อ`
                    : "ใบปะหน้า 1 ไฟล์ + ใบขอรับเงินแยกตามรายชื่อ"
                }
              >
                ส่งออกทั้งชุด ({totalExportFiles} ไฟล์)
              </Button>
              <div className="export-secondary-actions">
                <Button
                  variant="outline"
                  icon={<FileSpreadsheet size={18} />}
                  loading={exporting === "cover"}
                  disabled={selected.length === 0 || exporting !== null}
                  onClick={() => runExport("cover")}
                  title={
                    coverDetails.length > 1
                      ? `ส่งออกใบปะหน้า ฉ.11 จำนวน ${coverDetails.length} ไฟล์ (.xlsx)`
                      : "ส่งออกเฉพาะใบปะหน้า ฉ.11 (.xlsx)"
                  }
                >
                  {coverDetails.length > 1
                    ? `ใบปะหน้า ฉ.11 (${coverDetails.length} ใบ)`
                    : "ใบปะหน้า ฉ.11 (.xlsx)"}
                </Button>
                <Button
                  variant="outline"
                  icon={<FileText size={18} />}
                  loading={exporting === "request"}
                  disabled={selected.length === 0 || exporting !== null}
                  onClick={() => runExport("request")}
                  title={`ส่งออกใบขอรับเงิน ${selected.length} ไฟล์ (.docx)`}
                >
                  ใบขอรับเงิน ({selected.length} .docx)
                </Button>
              </div>
            </div>
          </div>
        </section>
      )}

      <ConfirmDialog
        open={confirmClear}
        title="ล้างเครื่องหมายในเดือนนี้?"
        message={
          <span>
            เครื่องหมายวันปฏิบัติงานทั้งหมดของทุกคนในเดือน{" "}
            <strong>{info.fullLabel}</strong> จะถูกล้าง
            <br />
            ยอดเงินที่กำหนดเองไว้จะยังคงอยู่
          </span>
        }
        confirmLabel="ล้างเดือนนี้"
        onConfirm={() => {
          clearMonth(yearBE, monthKey);
          pushToast(`ล้างเครื่องหมายเดือน${info.fullLabel} แล้ว`, "info");
        }}
        onClose={() => setConfirmClear(false)}
      />

      <Modal
        open={overrideTarget !== null}
        title="กำหนดยอดเงินเฉพาะเดือนนี้"
        subtitle={
          overrideTarget ? `${fullName(overrideTarget)} • ${info.fullLabel}` : undefined
        }
        onClose={() => setOverrideTarget(null)}
        size="sm"
        footer={
          <>
            {overrideTarget &&
              monthData.overrides?.[overrideTarget.id] !== undefined && (
                <Button variant="ghost" icon={<RotateCcw size={15} />} onClick={resetOverride}>
                  ใช้ค่าเริ่มต้น
                </Button>
              )}
            <Button variant="ghost" onClick={() => setOverrideTarget(null)}>
              ยกเลิก
            </Button>
            <Button onClick={saveOverride}>บันทึกยอดเงิน</Button>
          </>
        }
      >
        {overrideTarget && (
          <div className="override-form">
            <label className="field">
              <span className="field__label">จำนวนเงิน (บาท)</span>
              <input
                className="input input--lg"
                type="number"
                min={0}
                step={1}
                value={overrideValue}
                onChange={(event) => setOverrideValue(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") saveOverride();
                }}
                autoFocus
              />
              <span className="field__hint">
                อัตราปกติของเดือนนี้คือ {formatNumber(rateForMonth(overrideTarget, monthKey))} บาท
                {" "}— ใช้เมื่อต้องการแก้ไขเฉพาะเดือนนี้โดยไม่กระทบเดือนอื่น
              </span>
            </label>
          </div>
        )}
      </Modal>

      <DocumentPreviewModal
        request={preview}
        data={data}
        onClose={() => setPreview(null)}
      />
    </div>
  );
}

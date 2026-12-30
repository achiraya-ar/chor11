import {
  DAY_CODE_MAP,
  type AppData,
  type DayMap,
  type Employee,
  type FiscalYear,
  type MonthData,
} from "../types";
import {
  THAI_MONTHS,
  THAI_MONTHS_SHEET,
  THAI_MONTHS_SHORT,
  formatNumber,
  getDaysInMonthCE,
  monthKeyFromParts,
  pad2,
  parseIsoDate,
  parseMonthKey,
  toThaiDigits,
} from "./thai";

export interface MonthInfo {
  /** ลำดับในปีงบประมาณ 0 = ตุลาคม ... 11 = กันยายน */
  seq: number;
  month: number;
  yearBE: number;
  yearCE: number;
  key: string;
  /** เช่น ต.ค. 67 */
  shortLabel: string;
  /** เช่น ตุลาคม 2567 */
  fullLabel: string;
  /** เช่น ตค 67 */
  sheetCode: string;
  days: number;
}

export function monthInfoFromKey(key: string, seq = 0): MonthInfo {
  const { yearCE, month } = parseMonthKey(key);
  const yearBE = yearCE + 543;
  const yy = String(yearBE).slice(-2);
  return {
    seq,
    month,
    yearBE,
    yearCE,
    key,
    shortLabel: `${THAI_MONTHS_SHORT[month - 1]} ${yy}`,
    fullLabel: `${THAI_MONTHS[month - 1]} ${yearBE}`,
    sheetCode: `${THAI_MONTHS_SHEET[month - 1]} ${yy}`,
    days: getDaysInMonthCE(yearCE, month),
  };
}

export function fiscalMonths(fyBE: number): MonthInfo[] {
  const startYearCE = fyBE - 543 - 1;
  return Array.from({ length: 12 }, (_, seq) => {
    const date = new Date(startYearCE, 9 + seq, 1);
    return monthInfoFromKey(
      monthKeyFromParts(date.getFullYear(), date.getMonth() + 1),
      seq,
    );
  });
}

export function fiscalYearLabel(fyBE: number): string {
  const months = fiscalMonths(fyBE);
  return `${months[0].shortLabel} – ${months[11].shortLabel}`;
}

/** เช่น ตค67-กย68 */
export function fiscalYearFileLabel(fyBE: number): string {
  const months = fiscalMonths(fyBE);
  return `${months[0].sheetCode.replace(" ", "")}-${months[11].sheetCode.replace(" ", "")}`;
}

export function monthKeyForDate(date: Date): string {
  return monthKeyFromParts(date.getFullYear(), date.getMonth() + 1);
}

export function fiscalYearForDate(date: Date): number {
  const be = date.getFullYear() + 543;
  return date.getMonth() + 1 >= 10 ? be + 1 : be;
}

/**
 * เดือนเริ่มต้นที่ควรเปิดให้อัตโนมัติ:
 * 1) เดือนปัจจุบัน ถ้าปีงบประมาณนั้นเป็นปีงบประมาณของเดือนนี้
 * 2) เดือนล่าสุดที่มีการบันทึกวันไว้
 * 3) เดือนแรกของปีงบประมาณ (ตุลาคม)
 */
export function defaultMonthForYear(
  data: AppData,
  yearBE: number,
): string {
  const months = fiscalMonths(yearBE);
  const today = new Date();
  const currentKey = monthKeyForDate(today);
  if (
    fiscalYearForDate(today) === yearBE &&
    months.some((month) => month.key === currentKey)
  ) {
    return currentKey;
  }
  const yearRecord = data.years.find((year) => year.year === yearBE);
  for (let i = months.length - 1; i >= 0; i -= 1) {
    const ids = includedIdsForMonth(data, yearRecord, months[i].key);
    if (monthStats(data, yearRecord, months[i].key, ids).hasAny) {
      return months[i].key;
    }
  }
  return months[0].key;
}

export function emptyMonth(): MonthData {
  return { attendance: {} };
}

export function getMonthData(year: FiscalYear | undefined, monthKey: string): MonthData {
  return year?.months?.[monthKey] ?? emptyMonth();
}

export function isEmployeeActive(emp: Employee, monthKey: string): boolean {
  if (emp.activeFrom && emp.activeFrom > monthKey) return false;
  if (emp.activeTo && emp.activeTo < monthKey) return false;
  return true;
}

export function activeEmployees(
  data: AppData,
  monthKey: string,
  employeeIds?: Iterable<string>,
): Employee[] {
  const allowed = employeeIds ? new Set(employeeIds) : null;
  return data.employees.filter(
    (emp) => isEmployeeActive(emp, monthKey) && (!allowed || allowed.has(emp.id)),
  );
}

/** รายชื่อบุคลากรที่เลือกไว้สำหรับใบปะหน้า/การเบิกของเดือนนั้น (ค่าเริ่มต้น = ทุกคนที่ปฏิบัติงานในเดือนนั้น) */
export function includedEmployeesForMonth(
  data: AppData,
  year: FiscalYear | undefined,
  monthKey: string,
): Employee[] {
  const monthData = getMonthData(year, monthKey);
  const active = activeEmployees(data, monthKey);
  if (!Array.isArray(monthData.includedEmployeeIds)) return active;
  const allowed = new Set(monthData.includedEmployeeIds);
  return active.filter((emp) => allowed.has(emp.id));
}

export function includedIdsForMonth(
  data: AppData,
  year: FiscalYear | undefined,
  monthKey: string,
): string[] {
  return includedEmployeesForMonth(data, year, monthKey).map((emp) => emp.id);
}

export function rateForMonth(emp: Employee, monthKey: string): number {
  const sorted = [...emp.rates].sort((a, b) => a.from.localeCompare(b.from));
  let amount = sorted[0]?.amount ?? 0;
  for (const rate of sorted) {
    if (rate.from <= monthKey) amount = rate.amount;
  }
  return amount;
}

export function amountForMonth(
  emp: Employee,
  monthKey: string,
  monthData?: MonthData,
): number {
  const override = monthData?.overrides?.[emp.id];
  if (typeof override === "number" && Number.isFinite(override)) return override;
  return rateForMonth(emp, monthKey);
}

export function countDays(days: DayMap | undefined): number {
  if (!days) return 0;
  let total = 0;
  for (const code of Object.values(days)) {
    total += DAY_CODE_MAP[code]?.weight ?? 0;
  }
  return Math.round(total * 100) / 100;
}

export function countMarkedCells(days: DayMap | undefined): number {
  return days ? Object.keys(days).length : 0;
}

export function serviceDuration(
  startDateIso: string,
  monthKey: string,
): { years: number; months: number; days: number; totalMonths: number } {
  if (!startDateIso) return { years: 0, months: 0, days: 0, totalMonths: 0 };
  const start = parseIsoDate(startDateIso);
  const { yearCE, month } = parseMonthKey(monthKey);
  let totalMonths =
    (yearCE - start.getFullYear()) * 12 + (month - (start.getMonth() + 1)) + 1;
  if (totalMonths < 0) totalMonths = 0;
  return {
    years: Math.floor(totalMonths / 12),
    months: totalMonths % 12,
    days: 0,
    totalMonths,
  };
}

export interface ServicePeriod {
  workArea: string;
  province: string;
  areaLevel: string;
  /** วันที่เริ่มช่วงการปฏิบัติงาน YYYY-MM-DD (ค.ศ.) */
  startDate: string;
  /** วันที่สิ้นสุดช่วงการปฏิบัติงาน YYYY-MM-DD (ค.ศ.) — ของเดือนปัจจุบันคือวันสุดท้ายของเดือนที่เบิก */
  endDate: string;
  years: number;
  months: number;
  days: number;
  totalMonths: number;
  /** true = หน่วยบริการปัจจุบัน */
  isCurrent: boolean;
}

export interface ServiceTotal {
  years: number;
  months: number;
  days: number;
  totalMonths: number;
}

export interface CurrentWorkplace {
  workArea: string;
  province: string;
  areaLevel: string;
}

/**
 * รายการสถานที่ปฏิบัติงานทั้งหมดของบุคลากร:
 * ประวัติสถานที่เดิม (เรียงเก่า → ใหม่) ตามด้วยหน่วยบริการปัจจุบัน (ถึงสิ้นเดือนที่เบิกจ่าย)
 */
export function employeeServicePeriods(
  employee: Employee,
  monthKey: string,
  current: CurrentWorkplace,
): ServicePeriod[] {
  const histories = [...(employee.workHistories ?? [])]
    .filter((item) => item.startDate && item.endDate)
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
  const periods: ServicePeriod[] = histories.map((item) => {
    const duration = serviceDuration(item.startDate, item.endDate.slice(0, 7));
    return {
      workArea: item.workArea,
      province: item.province,
      areaLevel: item.areaLevel || current.areaLevel,
      startDate: item.startDate,
      endDate: item.endDate,
      years: duration.years,
      months: duration.months,
      days: duration.days,
      totalMonths: duration.totalMonths,
      isCurrent: false,
    };
  });
  const { yearCE, month } = parseMonthKey(monthKey);
  const lastDay = pad2(getDaysInMonthCE(yearCE, month));
  const currentDuration = serviceDuration(employee.startDate, monthKey);
  periods.push({
    workArea: current.workArea,
    province: current.province,
    areaLevel: current.areaLevel,
    startDate: employee.startDate,
    endDate: `${monthKey}-${lastDay}`,
    years: currentDuration.years,
    months: currentDuration.months,
    days: currentDuration.days,
    totalMonths: currentDuration.totalMonths,
    isCurrent: true,
  });
  return periods;
}

/** รวมระยะเวลาทุกช่วงต่อเนื่องกัน (ผลรวมเดือนของทุกสถานที่ปฏิบัติงาน) */
export function serviceTotals(periods: ServicePeriod[]): ServiceTotal {
  const totalMonths = periods.reduce((sum, period) => sum + period.totalMonths, 0);
  return {
    years: Math.floor(totalMonths / 12),
    months: totalMonths % 12,
    days: 0,
    totalMonths,
  };
}

/** วันที่เริ่มปฏิบัติงานครั้งแรกสุด (สำหรับแสดงประวัติ/อายุงานต่อเนื่อง) */
export function firstServiceStartDate(employee: {
  startDate: string;
  workHistories?: Array<{ startDate: string }>;
}): string {
  const starts = [
    employee.startDate,
    ...(employee.workHistories ?? []).map((item) => item.startDate),
  ].filter(Boolean);
  starts.sort();
  return starts[0] ?? employee.startDate;
}

export function groupEmployees(employees: Employee[]): Array<{ group: string; employees: Employee[] }> {
  const map = new Map<string, Employee[]>();
  for (const emp of employees) {
    // ใบปะหน้า ฉ.11 จัดกลุ่มตามประเภทบุคลากร (เช่น ข้าราชการ / พนักงานกระทรวงสาธารณสุข)
    // ข้อมูลเดิมที่ยังไม่ได้ระบุจะใช้กลุ่มงาน/หน่วยงานเดิมเป็นค่าตั้งต้น
    const key = emp.personnelGroup?.trim() || emp.group?.trim() || "ไม่ระบุกลุ่ม";
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(emp);
  }
  return Array.from(map.entries()).map(([group, list]) => ({ group, employees: list }));
}

export interface MonthRow {
  employee: Employee;
  days: number;
  markedCells: number;
  amount: number;
  isOverride: boolean;
}

export interface MonthStats {
  monthKey: string;
  rows: MonthRow[];
  totalAmount: number;
  totalDays: number;
  activeCount: number;
  complete: boolean;
  partial: boolean;
  hasAny: boolean;
}

export function monthStats(
  data: AppData,
  year: FiscalYear | undefined,
  monthKey: string,
  employeeIds?: Iterable<string>,
): MonthStats {
  const monthData = getMonthData(year, monthKey);
  const emps = activeEmployees(data, monthKey, employeeIds);
  const rows: MonthRow[] = emps.map((employee) => {
    const daysMap = monthData.attendance[employee.id];
    const override = monthData.overrides?.[employee.id];
    return {
      employee,
      days: countDays(daysMap),
      markedCells: countMarkedCells(daysMap),
      amount: amountForMonth(employee, monthKey, monthData),
      isOverride: typeof override === "number",
    };
  });
  const totalAmount = rows.reduce((sum, row) => sum + row.amount, 0);
  const totalDays = Math.round(rows.reduce((sum, row) => sum + row.days, 0) * 100) / 100;
  const withData = rows.filter((row) => row.markedCells > 0).length;
  return {
    monthKey,
    rows,
    totalAmount,
    totalDays,
    activeCount: rows.length,
    complete: rows.length > 0 && withData === rows.length,
    partial: withData > 0 && withData < rows.length,
    hasAny: withData > 0,
  };
}

export interface YearStats {
  year: FiscalYear;
  months: MonthInfo[];
  monthStats: MonthStats[];
  employeeCount: number;
  totalAmount: number;
  totalDays: number;
  recordedMonths: number;
  completeMonths: number;
}

export function yearStats(data: AppData, yearBE: number): YearStats {
  const year = data.years.find((item) => item.year === yearBE);
  const months = fiscalMonths(yearBE);
  const stats = months.map((info) => monthStats(data, year, info.key));
  const activeIds = new Set<string>();
  for (const info of months) {
    for (const emp of activeEmployees(data, info.key)) activeIds.add(emp.id);
  }
  return {
    year: year ?? { year: yearBE, signatories: emptySignatories(), months: {} },
    months,
    monthStats: stats,
    employeeCount: activeIds.size,
    totalAmount: stats.reduce((sum, item) => sum + item.totalAmount, 0),
    totalDays: Math.round(stats.reduce((sum, item) => sum + item.totalDays, 0) * 100) / 100,
    recordedMonths: stats.filter((item) => item.hasAny).length,
    completeMonths: stats.filter((item) => item.complete).length,
  };
}

export function emptySignatories() {
  return {
    director: { name: "", line1: "", line2: "" },
    controller: { name: "", position: "" },
    payer: { name: "", position: "" },
  };
}

export function formatAmountUi(value: number): string {
  return formatNumber(value, Number.isInteger(value) ? 0 : 2);
}

export function formatDaysUi(value: number): string {
  return Number.isInteger(value) ? String(value) : String(Math.round(value * 100) / 100);
}

export function formatThaiYearShort(yearBE: number): string {
  return toThaiDigits(String(yearBE).slice(-2));
}

export function monthKeyOf(yearBE: number, month: number): string {
  const yearCE = month >= 10 ? yearBE - 1 : yearBE;
  return `${yearCE}-${pad2(month)}`;
}

export function ratePeriodLabel(from: string): string {
  const { yearCE, month } = parseMonthKey(from);
  return `${THAI_MONTHS_SHORT[month - 1]} ${String(yearCE + 543).slice(-2)}`;
}

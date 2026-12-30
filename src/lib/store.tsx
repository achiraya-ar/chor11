import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type {
  AppData,
  DayCode,
  DayMap,
  Employee,
  FiscalYear,
  MonthData,
  OrgSettings,
  Signatories,
} from "../types";
import { createSampleData, DEFAULT_SETTINGS } from "../data/seed";
import {
  activeEmployees,
  emptyMonth,
  emptySignatories,
  fiscalMonths,
  fiscalYearForDate,
  getMonthData,
} from "./fiscal";
import { getDaysInMonthCE, parseMonthKey } from "./thai";

const STORAGE_KEY = "chor11-data-v2";

function isValidData(value: unknown): value is AppData {
  if (!value || typeof value !== "object") return false;
  const data = value as Partial<AppData>;
  return (
    ((data.version as number) === 1 || data.version === 2) &&
    !!data.settings &&
    typeof data.settings.hospitalName === "string" &&
    Array.isArray(data.employees) &&
    Array.isArray(data.years)
  );
}

/**
 * เตรียมข้อมูลที่โหลด/นำเข้า:
 * - ข้อมูลรุ่น 1 (เดิมบันทึกรายชื่อคนที่เลือกไว้ 2 คนจากตัวอย่าง) → ล้างรายชื่อที่เลือก เพื่อให้ค่าเริ่มต้นเป็น "ทุกคน"
 * - ลบเครื่องหมายในวันเสาร์–อาทิตย์และวันหยุดพิเศษที่เป็นวันเสาร์–อาทิตย์
 */
function prepareLoadedData(data: AppData): AppData {
  let next = data;
  if ((data.version as number) === 1) {
    const years = data.years.map((year) => ({
      ...year,
      months: Object.fromEntries(
        Object.entries(year.months).map(([key, month]) => {
          const { includedEmployeeIds: _oldSelection, ...rest } = month;
          return [key, rest as MonthData];
        }),
      ),
    }));
    next = { ...data, version: 2, years };
  }
  return sanitizeNonWorkingMarks(next);
}

function isWeekendDate(yearCE: number, month: number, day: number): boolean {
  const dow = new Date(yearCE, month - 1, day).getDay();
  return dow === 0 || dow === 6;
}

/**
 * วันเสาร์–อาทิตย์เป็นวันหยุดที่ไม่ใช้วันทำการ:
 * ลบเครื่องหมายที่เคยบันทึกไว้ในช่องวันเสาร์–อาทิตย์ และตัดวันเสาร์–อาทิตย์ออกจากวันหยุดพิเศษ
 */
function sanitizeNonWorkingMarks(data: AppData): AppData {
  let changedAny = false;
  const years = data.years.map((year) => {
    let changedYear = false;
    const months: Record<string, MonthData> = {};
    for (const [key, month] of Object.entries(year.months)) {
      const { yearCE, month: monthNumber } = parseMonthKey(key);
      let changedMonth = false;
      const attendance: Record<string, DayMap> = {};
      for (const [employeeId, days] of Object.entries(month.attendance)) {
        let changedEmployee = false;
        const filtered: DayMap = {};
        for (const [dayKey, code] of Object.entries(days)) {
          const day = Number(dayKey);
          if (!Number.isInteger(day) || day < 1 || isWeekendDate(yearCE, monthNumber, day)) {
            changedEmployee = true;
            continue;
          }
          filtered[dayKey] = code;
        }
        attendance[employeeId] = changedEmployee ? filtered : days;
        if (changedEmployee) changedMonth = true;
      }
      let specialHolidays = month.specialHolidays;
      if (specialHolidays) {
        const filtered = specialHolidays.filter(
          (day) => Number.isInteger(day) && day >= 1 && !isWeekendDate(yearCE, monthNumber, day),
        );
        if (filtered.length !== specialHolidays.length) {
          changedMonth = true;
          specialHolidays = filtered.length > 0 ? filtered : undefined;
        }
      }
      months[key] = changedMonth
        ? { ...month, attendance, specialHolidays }
        : month;
      if (changedMonth) changedYear = true;
    }
    if (!changedYear) return year;
    changedAny = true;
    return { ...year, months };
  });
  return changedAny ? { ...data, years } : data;
}

function loadInitialData(): AppData {
  if (typeof window === "undefined") return createSampleData();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (isValidData(parsed)) return prepareLoadedData(parsed);
    }
  } catch (error) {
    console.warn("อ่านข้อมูลที่บันทึกไว้ไม่สำเร็จ", error);
  }
  return prepareLoadedData(createSampleData());
}

function createEmptyData(): AppData {
  const year = fiscalYearForDate(new Date());
  return {
    version: 2,
    settings: { ...DEFAULT_SETTINGS },
    employees: [],
    years: [
      {
        year,
        signatories: emptySignatories(),
        months: {},
      },
    ],
  };
}

function newId(prefix: string): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function updateMonthInYear(
  data: AppData,
  yearBE: number,
  monthKey: string,
  updater: (month: MonthData) => MonthData,
): AppData {
  return {
    ...data,
    years: data.years.map((year) => {
      if (year.year !== yearBE) return year;
      const current = getMonthData(year, monthKey);
      return {
        ...year,
        months: {
          ...year.months,
          [monthKey]: updater(current),
        },
      };
    }),
  };
}

export interface StoreContextValue {
  data: AppData;
  lastSavedAt: number | null;
  updateSettings: (patch: Partial<OrgSettings>) => void;
  updateSignatories: (yearBE: number, signatories: Signatories) => void;
  addFiscalYear: (yearBE: number, signatories: Signatories) => void;
  deleteFiscalYear: (yearBE: number) => void;
  addEmployee: (employee: Omit<Employee, "id">) => Employee;
  updateEmployee: (employee: Employee) => void;
  deleteEmployee: (employeeId: string) => void;
  toggleIncluded: (yearBE: number, monthKey: string, employeeId: string) => void;
  setIncluded: (yearBE: number, monthKey: string, ids: string[] | null) => void;
  setDay: (
    yearBE: number,
    monthKey: string,
    employeeId: string,
    day: number,
    code: DayCode | null,
  ) => void;
  paintDays: (
    yearBE: number,
    monthKey: string,
    updates: Array<{ employeeId: string; day: number; code: DayCode | null }>,
  ) => void;
  fillWeekdays: (yearBE: number, monthKey: string, employeeIds: string[]) => void;
  /** เติมค่าเริ่มต้น "มาทำงาน" (/) ให้วันจันทร์–ศุกร์ที่ผ่านมาแล้ว (ถึงวันนี้) เฉพาะช่องที่ยังว่าง */
  fillDefaultAttendance: (yearBE: number, monthKey: string) => void;
  /** กำหนด/ยกเลิกวันหยุดพิเศษของเดือน (ใช้กับทุกคนในเดือนนั้น) */
  toggleHoliday: (yearBE: number, monthKey: string, day: number) => void;
  clearMonth: (yearBE: number, monthKey: string) => void;
  setAmountOverride: (
    yearBE: number,
    monthKey: string,
    employeeId: string,
    amount: number | null,
  ) => void;
  replaceData: (data: AppData) => void;
  resetSample: () => void;
  clearAll: () => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AppData>(() => loadInitialData());
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const saveTimer = useRef<number | null>(null);

  useEffect(() => {
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
        setLastSavedAt(Date.now());
      } catch (error) {
        console.warn("บันทึกข้อมูลลงเครื่องไม่สำเร็จ", error);
      }
    }, 180);
    return () => {
      if (saveTimer.current) window.clearTimeout(saveTimer.current);
    };
  }, [data]);

  const updateSettings = useCallback((patch: Partial<OrgSettings>) => {
    setData((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }));
  }, []);

  const updateSignatories = useCallback((yearBE: number, signatories: Signatories) => {
    setData((prev) => ({
      ...prev,
      years: prev.years.map((year) =>
        year.year === yearBE ? { ...year, signatories } : year,
      ),
    }));
  }, []);

  const addFiscalYear = useCallback((yearBE: number, signatories: Signatories) => {
    setData((prev) => {
      if (prev.years.some((year) => year.year === yearBE)) return prev;
      const months: Record<string, MonthData> = {};
      for (const info of fiscalMonths(yearBE)) months[info.key] = emptyMonth();
      const next: FiscalYear = { year: yearBE, signatories, months };
      return { ...prev, years: [...prev.years, next].sort((a, b) => a.year - b.year) };
    });
  }, []);

  const deleteFiscalYear = useCallback((yearBE: number) => {
    setData((prev) => {
      if (prev.years.length <= 1) return prev;
      return { ...prev, years: prev.years.filter((year) => year.year !== yearBE) };
    });
  }, []);

  const addEmployee = useCallback((employee: Omit<Employee, "id">) => {
    const created: Employee = { ...employee, id: newId("emp") };
    setData((prev) => ({ ...prev, employees: [...prev.employees, created] }));
    return created;
  }, []);

  const updateEmployee = useCallback((employee: Employee) => {
    setData((prev) => ({
      ...prev,
      employees: prev.employees.map((item) => (item.id === employee.id ? employee : item)),
    }));
  }, []);

  const deleteEmployee = useCallback((employeeId: string) => {
    setData((prev) => ({
      ...prev,
      employees: prev.employees.filter((item) => item.id !== employeeId),
      years: prev.years.map((year) => ({
        ...year,
        months: Object.fromEntries(
          Object.entries(year.months).map(([key, month]) => {
            const attendance = { ...month.attendance };
            delete attendance[employeeId];
            let overrides = month.overrides;
            if (overrides && employeeId in overrides) {
              overrides = { ...overrides };
              delete overrides[employeeId];
            }
            const includedEmployeeIds = Array.isArray(month.includedEmployeeIds)
              ? month.includedEmployeeIds.filter((id) => id !== employeeId)
              : undefined;
            return [key, { ...month, includedEmployeeIds, attendance, overrides }];
          }),
        ),
      })),
    }));
  }, []);

  const toggleIncluded = useCallback(
    (yearBE: number, monthKey: string, employeeId: string) => {
      setData((prev) =>
        updateMonthInYear(prev, yearBE, monthKey, (month) => {
          const activeIds = activeEmployees(prev, monthKey).map((emp) => emp.id);
          const current = Array.isArray(month.includedEmployeeIds)
            ? activeIds.filter((id) => month.includedEmployeeIds!.includes(id))
            : activeIds;
          const nextSet = new Set(current);
          if (nextSet.has(employeeId)) nextSet.delete(employeeId);
          else nextSet.add(employeeId);
          return {
            ...month,
            includedEmployeeIds: activeIds.filter((id) => nextSet.has(id)),
          };
        }),
      );
    },
    [],
  );

  const setIncluded = useCallback(
    (yearBE: number, monthKey: string, ids: string[] | null) => {
      setData((prev) =>
        updateMonthInYear(prev, yearBE, monthKey, (month) => {
          if (ids === null) {
            const { includedEmployeeIds: _removed, ...rest } = month;
            return rest;
          }
          const activeIds = activeEmployees(prev, monthKey).map((emp) => emp.id);
          const allowed = new Set(ids);
          return {
            ...month,
            includedEmployeeIds: activeIds.filter((id) => allowed.has(id)),
          };
        }),
      );
    },
    [],
  );

  const setDay = useCallback(
    (
      yearBE: number,
      monthKey: string,
      employeeId: string,
      day: number,
      code: DayCode | null,
    ) => {
      setData((prev) =>
        updateMonthInYear(prev, yearBE, monthKey, (month) => {
          const { yearCE, month: monthNumber } = parseMonthKey(monthKey);
          // วันเสาร์–อาทิตย์ไม่อนุญาตให้ใส่หรือแก้ไขเครื่องหมายใด ๆ
          if (isWeekendDate(yearCE, monthNumber, day)) return month;
          // วันหยุดพิเศษไม่อนุญาตให้ใส่เครื่องหมาย (ยกเลิกได้ด้วยเครื่องหมายลบเท่านั้น)
          if (code && month.specialHolidays?.includes(day)) return month;
          const current = { ...(month.attendance[employeeId] ?? {}) };
          if (code) current[String(day)] = code;
          else delete current[String(day)];
          return {
            ...month,
            attendance: { ...month.attendance, [employeeId]: current },
          };
        }),
      );
    },
    [],
  );

  const paintDays = useCallback(
    (
      yearBE: number,
      monthKey: string,
      updates: Array<{ employeeId: string; day: number; code: DayCode | null }>,
    ) => {
      const { yearCE, month: monthNumber } = parseMonthKey(monthKey);
      const allowedUpdates = updates.filter(
        (update) => !isWeekendDate(yearCE, monthNumber, update.day),
      );
      if (allowedUpdates.length === 0) return;
      setData((prev) =>
        updateMonthInYear(prev, yearBE, monthKey, (month) => {
          const specialHolidays = new Set(month.specialHolidays ?? []);
          const attendance = { ...month.attendance };
          const touched = new Set<string>();
          for (const update of allowedUpdates) {
            if (update.code && specialHolidays.has(update.day)) continue;
            if (!touched.has(update.employeeId)) {
              attendance[update.employeeId] = { ...(attendance[update.employeeId] ?? {}) };
              touched.add(update.employeeId);
            }
            const days = attendance[update.employeeId];
            if (update.code) days[String(update.day)] = update.code;
            else delete days[String(update.day)];
          }
          return { ...month, attendance };
        }),
      );
    },
    [],
  );

  const fillWeekdays = useCallback(
    (yearBE: number, monthKey: string, employeeIds: string[]) => {
      const { yearCE, month } = parseMonthKey(monthKey);
      const totalDays = getDaysInMonthCE(yearCE, month);
      const weekdays: number[] = [];
      for (let day = 1; day <= totalDays; day += 1) {
        const dow = new Date(yearCE, month - 1, day).getDay();
        if (dow !== 0 && dow !== 6) weekdays.push(day);
      }
      setData((prev) =>
        updateMonthInYear(prev, yearBE, monthKey, (monthData) => {
          const holidays = new Set(monthData.specialHolidays ?? []);
          const attendance = { ...monthData.attendance };
          for (const employeeId of employeeIds) {
            const days = { ...(attendance[employeeId] ?? {}) };
            for (const day of weekdays) {
              if (!holidays.has(day) && !days[String(day)]) days[String(day)] = "/";
            }
            attendance[employeeId] = days;
          }
          return { ...monthData, attendance };
        }),
      );
    },
    [],
  );

  const fillDefaultAttendance = useCallback((yearBE: number, monthKey: string) => {
    const { yearCE, month } = parseMonthKey(monthKey);
    const totalDays = getDaysInMonthCE(yearCE, month);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const weekdayDays: number[] = [];
    for (let day = 1; day <= totalDays; day += 1) {
      const date = new Date(yearCE, month - 1, day);
      // เติมเฉพาะวันที่ผ่านมาแล้ว (รวมวันนี้) และไม่ใช่วันเสาร์–อาทิตย์
      if (date > today) continue;
      const dow = date.getDay();
      if (dow !== 0 && dow !== 6) weekdayDays.push(day);
    }
    if (weekdayDays.length === 0) return;

    setData((prev) => {
      const activeIds = activeEmployees(prev, monthKey).map((emp) => emp.id);
      if (activeIds.length === 0) return prev;
      const yearRecord = prev.years.find((year) => year.year === yearBE);
      const monthData = getMonthData(yearRecord, monthKey);
      const attendance = { ...monthData.attendance };
      let changed = false;
      const holidays = new Set(monthData.specialHolidays ?? []);
      const fillDays = weekdayDays.filter((day) => !holidays.has(day));
      for (const employeeId of activeIds) {
        const days = { ...(attendance[employeeId] ?? {}) };
        let employeeChanged = false;
        for (const day of fillDays) {
          // ไม่แตะช่องที่มีเครื่องหมายอยู่แล้ว เช่น ลา พัก ป่วย วันหยุดพิเศษ
          if (!days[String(day)]) {
            days[String(day)] = "/";
            employeeChanged = true;
          }
        }
        if (employeeChanged) {
          attendance[employeeId] = days;
          changed = true;
        }
      }
      if (!changed) return prev;
      return updateMonthInYear(prev, yearBE, monthKey, (current) => ({
        ...current,
        attendance,
      }));
    });
  }, []);

  const toggleHoliday = useCallback(
    (yearBE: number, monthKey: string, day: number) => {
      const { yearCE, month: monthNumber } = parseMonthKey(monthKey);
      // วันเสาร์–อาทิตย์เป็นวันหยุดอยู่แล้ว ไม่ต้องเพิ่มเป็นวันหยุดพิเศษ
      if (isWeekendDate(yearCE, monthNumber, day)) return;
      setData((prev) =>
        updateMonthInYear(prev, yearBE, monthKey, (month) => {
          const current = new Set(month.specialHolidays ?? []);
          const adding = !current.has(day);
          if (adding) current.add(day);
          else current.delete(day);
          const specialHolidays = Array.from(current).sort((a, b) => a - b);

          let attendance = month.attendance;
          if (adding) {
            // วันหยุดพิเศษไม่ต้องมีเครื่องหมายมาทำงาน "/" — ลบ "/" ที่เคยเติมไว้
            let changed = false;
            const nextAttendance = { ...attendance };
            for (const [employeeId, days] of Object.entries(attendance)) {
              if (days[String(day)] === "/") {
                const nextDays = { ...days };
                delete nextDays[String(day)];
                nextAttendance[employeeId] = nextDays;
                changed = true;
              }
            }
            if (changed) attendance = nextAttendance;
          }

          return {
            ...month,
            specialHolidays: specialHolidays.length > 0 ? specialHolidays : undefined,
            attendance,
          };
        }),
      );
    },
    [],
  );

  const clearMonth = useCallback((yearBE: number, monthKey: string) => {
    setData((prev) =>
      updateMonthInYear(prev, yearBE, monthKey, (month) => ({
        ...month,
        attendance: {},
        specialHolidays: month.specialHolidays,
      })),
    );
  }, []);


  const setAmountOverride = useCallback(
    (
      yearBE: number,
      monthKey: string,
      employeeId: string,
      amount: number | null,
    ) => {
      setData((prev) =>
        updateMonthInYear(prev, yearBE, monthKey, (month) => {
          const overrides = { ...(month.overrides ?? {}) };
          if (amount === null) delete overrides[employeeId];
          else overrides[employeeId] = amount;
          return { ...month, overrides: Object.keys(overrides).length ? overrides : undefined };
        }),
      );
    },
    [],
  );

  const replaceData = useCallback((next: AppData) => {
    setData(prepareLoadedData(next));
  }, []);

  const resetSample = useCallback(() => {
    setData(prepareLoadedData(createSampleData()));
  }, []);

  const clearAll = useCallback(() => {
    setData(createEmptyData());
  }, []);

  const value = useMemo<StoreContextValue>(
    () => ({
      data,
      lastSavedAt,
      updateSettings,
      updateSignatories,
      addFiscalYear,
      deleteFiscalYear,
      addEmployee,
      updateEmployee,
      deleteEmployee,
      toggleIncluded,
      setIncluded,
      setDay,
      paintDays,
      fillWeekdays,
      fillDefaultAttendance,
      toggleHoliday,
      clearMonth,
      setAmountOverride,
      replaceData,
      resetSample,
      clearAll,
    }),
    [
      data,
      lastSavedAt,
      updateSettings,
      updateSignatories,
      addFiscalYear,
      deleteFiscalYear,
      addEmployee,
      updateEmployee,
      deleteEmployee,
      toggleIncluded,
      setIncluded,
      setDay,
      paintDays,
      fillWeekdays,
      fillDefaultAttendance,
      toggleHoliday,
      clearMonth,
      setAmountOverride,
      replaceData,
      resetSample,
      clearAll,
    ],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreContextValue {
  const context = useContext(StoreContext);
  if (!context) throw new Error("useStore must be used inside AppProvider");
  return context;
}

import type { AppData, Employee } from "../../types";
import {
  activeEmployees,
  fiscalMonths,
  fiscalYearFileLabel,
  isEmployeeActive,
  type MonthInfo,
} from "../fiscal";
import { buildCoverWorkbook } from "./excel";
import { buildRequestDocx } from "./word";

export type ExportKind = "cover" | "request";
export type ExportMode = "monthly" | "combined";

export interface ExportSelection {
  yearBE: number;
  monthKeys: string[];
  includeCover: boolean;
  coverMode: ExportMode;
  includeRequest: boolean;
  requestMode: ExportMode;
  /** null = ทุกคนที่ปฏิบัติงานในช่วงที่เลือก */
  employeeIds: string[] | null;
}

export interface ExportPlanItem {
  filename: string;
  kind: ExportKind;
  mode: ExportMode;
  monthKeys: string[];
  employeeId?: string;
}

export interface ExportFile {
  filename: string;
  blob: Blob;
  kind: ExportKind;
}

function rangeLabel(infos: MonthInfo[], yearBE: number): string {
  if (infos.length === 12) return fiscalYearFileLabel(yearBE);
  if (infos.length === 1) return infos[0].sheetCode;
  return `${infos[0].sheetCode}-${infos[infos.length - 1].sheetCode}`;
}

function selectedMonthInfos(yearBE: number, monthKeys: string[]): MonthInfo[] {
  const wanted = new Set(monthKeys);
  return fiscalMonths(yearBE).filter((info) => wanted.has(info.key));
}

function selectedEmployees(data: AppData, employeeIds: string[] | null): Employee[] {
  if (!employeeIds) return data.employees;
  const allowed = new Set(employeeIds);
  return data.employees.filter((emp) => allowed.has(emp.id));
}

export function planExportFiles(data: AppData, selection: ExportSelection): ExportPlanItem[] {
  const items: ExportPlanItem[] = [];
  const months = selectedMonthInfos(selection.yearBE, selection.monthKeys);
  if (months.length === 0) return items;
  const employees = selectedEmployees(data, selection.employeeIds);

  if (selection.includeCover) {
    if (selection.coverMode === "monthly") {
      for (const info of months) {
        const active = employees.filter((emp) => isEmployeeActive(emp, info.key));
        if (active.length === 0) continue;
        items.push({
          filename: `แบบฟอร์ม ฉ.11 ปะหน้าฟอร์ม ${info.sheetCode}.xlsx`,
          kind: "cover",
          mode: "monthly",
          monthKeys: [info.key],
        });
      }
    } else {
      const activeMonths = months.filter((info) =>
        employees.some((emp) => isEmployeeActive(emp, info.key)),
      );
      if (activeMonths.length > 0) {
        items.push({
          filename: `แบบฟอร์ม ฉ.11 ปะหน้าฟอร์ม ${rangeLabel(activeMonths, selection.yearBE)}.xlsx`,
          kind: "cover",
          mode: "combined",
          monthKeys: activeMonths.map((info) => info.key),
        });
      }
    }
  }

  if (selection.includeRequest) {
    if (selection.requestMode === "monthly") {
      for (const info of months) {
        for (const emp of employees) {
          if (!isEmployeeActive(emp, info.key)) continue;
          items.push({
            filename: `ใบขอรับเงินค่าตอบแทน ฉ.11 ${info.sheetCode} - ${emp.firstName} ${emp.lastName}.docx`,
            kind: "request",
            mode: "monthly",
            monthKeys: [info.key],
            employeeId: emp.id,
          });
        }
      }
    } else {
      for (const emp of employees) {
        const activeMonths = months.filter((info) => isEmployeeActive(emp, info.key));
        if (activeMonths.length === 0) continue;
        items.push({
          filename: `ใบขอรับเงินค่าตอบแทน ฉ.11 ${rangeLabel(activeMonths, selection.yearBE)} (${emp.firstName} ${emp.lastName}).docx`,
          kind: "request",
          mode: "combined",
          monthKeys: activeMonths.map((info) => info.key),
          employeeId: emp.id,
        });
      }
    }
  }

  return items;
}

export async function buildExportFiles(
  data: AppData,
  selection: ExportSelection,
): Promise<ExportFile[]> {
  const plan = planExportFiles(data, selection);
  const files: ExportFile[] = [];
  for (const item of plan) {
    if (item.kind === "cover") {
      const blob = await buildCoverWorkbook(
        data,
        selection.yearBE,
        item.monthKeys,
        selection.employeeIds ?? undefined,
      );
      files.push({ filename: item.filename, blob, kind: "cover" });
    } else if (item.employeeId) {
      const blob = await buildRequestDocx(
        data,
        selection.yearBE,
        item.monthKeys,
        item.employeeId,
      );
      files.push({ filename: item.filename, blob, kind: "request" });
    }
  }
  return files;
}

/** ใช้สำหรับปุ่มส่งออกในหน้าเดือน: ใบปะหน้า 1 เดือน รวมเฉพาะคนที่เลือก (1 หรือ 2 คน ตามต้องการ) */
export async function buildQuickCover(
  data: AppData,
  yearBE: number,
  monthKey: string,
  employeeIds?: Iterable<string>,
): Promise<ExportFile> {
  const info = selectedMonthInfos(yearBE, [monthKey])[0];
  const blob = await buildCoverWorkbook(data, yearBE, [monthKey], employeeIds);
  return {
    filename: `แบบฟอร์ม ฉ.11 ปะหน้าฟอร์ม ${info.sheetCode}.xlsx`,
    blob,
    kind: "cover",
  };
}

/**
 * ใช้สำหรับส่งออกใบปะหน้าหลายชุดในเดือนเดียวกัน:
 * แต่ละกลุ่มคือรายชื่อคนที่อยู่ในใบปะหน้าแผ่นเดียวกัน — ถ้ามีหลายชุดจะต่อท้ายชื่อไฟล์ด้วย (ชุดที่ 1), (ชุดที่ 2), ...
 */
export async function buildQuickCovers(
  data: AppData,
  yearBE: number,
  monthKey: string,
  groups: string[][],
): Promise<ExportFile[]> {
  if (groups.length === 0) return [];
  const info = selectedMonthInfos(yearBE, [monthKey])[0];
  const seen = new Set<string>();
  const cleaned: string[][] = [];
  for (const group of groups) {
    const next: string[] = [];
    for (const id of group) {
      if (!id || seen.has(id)) continue;
      seen.add(id);
      next.push(id);
    }
    if (next.length > 0) cleaned.push(next);
  }
  const files: ExportFile[] = [];
  for (let index = 0; index < cleaned.length; index += 1) {
    const blob = await buildCoverWorkbook(data, yearBE, [monthKey], cleaned[index]);
    const suffix = cleaned.length > 1 ? ` (ชุดที่ ${index + 1})` : "";
    files.push({
      filename: `แบบฟอร์ม ฉ.11 ปะหน้าฟอร์ม ${info.sheetCode}${suffix}.xlsx`,
      blob,
      kind: "cover",
    });
  }
  return files;
}

/** ใช้สำหรับปุ่มส่งออกด่วนในหน้าเดือน: ใบขอรับเงิน 1 คน × 1 เดือน */
export async function buildQuickRequest(
  data: AppData,
  yearBE: number,
  monthKey: string,
  employeeId: string,
): Promise<ExportFile> {
  const info = selectedMonthInfos(yearBE, [monthKey])[0];
  const emp = data.employees.find((item) => item.id === employeeId);
  if (!emp) throw new Error("ไม่พบข้อมูลบุคลากร");
  const blob = await buildRequestDocx(data, yearBE, [monthKey], employeeId);
  return {
    filename: `ใบขอรับเงินค่าตอบแทน ฉ.11 ${info.sheetCode} - ${emp.firstName} ${emp.lastName}.docx`,
    blob,
    kind: "request",
  };
}

export function activeEmployeeIdsForMonths(
  data: AppData,
  yearBE: number,
  monthKeys: string[],
): string[] {
  const months = selectedMonthInfos(yearBE, monthKeys);
  const ids = new Set<string>();
  for (const info of months) {
    for (const emp of activeEmployees(data, info.key)) ids.add(emp.id);
  }
  return data.employees.filter((emp) => ids.has(emp.id)).map((emp) => emp.id);
}

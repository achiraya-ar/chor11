import ExcelJS from "exceljs";
import type { AppData, Employee, FiscalYear } from "../../types";
import {
  activeEmployees,
  amountForMonth,
  countDays,
  fiscalMonths,
  getMonthData,
  groupEmployees,
  type MonthInfo,
} from "../fiscal";
import { thaiBahtText } from "../thai";

const FONT = "TH SarabunIT๙";
const FONT_PSK = "TH SarabunPSK";

type BorderDef = { style: "thin" | "hair" | "medium"; color: { argb: string } };
const THIN: BorderDef = { style: "thin", color: { argb: "FF000000" } };
const HAIR: BorderDef = { style: "hair", color: { argb: "FF000000" } };

type Align = "left" | "center" | "right";

interface CellStyleOptions {
  font?: string;
  size?: number;
  bold?: boolean;
  underline?: boolean;
  align?: Align;
  vertical?: "top" | "middle" | "bottom";
  wrap?: boolean;
  numFmt?: string;
  fill?: string;
}

function styleCell(
  cell: ExcelJS.Cell,
  value: ExcelJS.CellValue,
  options: CellStyleOptions = {},
) {
  cell.value = value;
  cell.font = {
    name: options.font ?? FONT,
    size: options.size ?? 12,
    bold: options.bold ?? false,
    underline: options.underline ? "single" : undefined,
  };
  cell.alignment = {
    horizontal: options.align ?? "left",
    vertical: options.vertical ?? "middle",
    wrapText: options.wrap ?? false,
  };
  if (options.numFmt) cell.numFmt = options.numFmt;
  if (options.fill) {
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: options.fill },
    };
  }
}

function mergeAndSet(
  ws: ExcelJS.Worksheet,
  range: string,
  value: ExcelJS.CellValue,
  options: CellStyleOptions = {},
) {
  const [start] = range.split(":");
  ws.mergeCells(range);
  const cell = ws.getCell(start);
  styleCell(cell, value, options);
  return cell;
}

function setBorder(
  cell: ExcelJS.Cell,
  border: {
    top?: BorderDef;
    left?: BorderDef;
    right?: BorderDef;
    bottom?: BorderDef;
  },
) {
  cell.border = {
    top: border.top,
    left: border.left,
    right: border.right,
    bottom: border.bottom,
  };
}

function applyGridBorder(
  ws: ExcelJS.Worksheet,
  top: number,
  left: number,
  bottom: number,
  right: number,
  border: { top?: BorderDef; left?: BorderDef; right?: BorderDef; bottom?: BorderDef },
) {
  for (let row = top; row <= bottom; row += 1) {
    for (let col = left; col <= right; col += 1) {
      setBorder(ws.getCell(row, col), border);
    }
  }
}

const NOTES_LEFT = [
  "** สายงานแพทย์ ทันตแพทย์ (ปีที่ 1-3 ได้ 10,000/ ปีที่ 4-10 ได้ 30,000/ปีที่ 10 ขึ้นไปได้ 40,000 บาท/เดือน",
  "** สายงานพยาบาลวิชาชีพ (ปีที่ 1-3 ได้ 2,400/ ปีที่ 4-10 ได้ 3,000/ปีที่ 10 ขึ้นไปได้ 3,200 บาท/เดือน  ",
  "** สายงานในระดับปริญญาตรี ปีที่ 1-3 ได้ 1,700.- บาท/ ปีที่ 4-10 ได้ 2,300 /ปีที่ 10 ขึ้นไปได้ 2,500 บาท/เดือน",
];

const NOTES_RIGHT = [
  "** สายงานเภสัชกร (ปีที่ 1-3 ได้ 4,500/ ปีที่ 4-10 ได้ 5,500/ปีที่ 10 ขึ้นไปได้ 6,500 บาท/เดือน",
  "** สายงานสหสาขาวิชาชีพ (ปีที่ 1-3 ได้ 2,200/ ปีที่ 4-10 ได้ 2,800/ปีที่ 10 ขึ้นไปได้ 3,000 บาท/เดือน",
  "** สายงานในระดับต่ำกว่าปริญญาตรี ปีที่ 1-3 ได้ 1,000.- บาท/ ปีที่ 4-10 ได้ 1,200 /ปีที่ 10 ขึ้นไปได้ 1,500 บาท/เดือน",
];

type TableRow =
  | { type: "group"; group: string }
  | { type: "member"; employee: Employee; index: number }
  | { type: "empty" };

const TABLE_START_ROW = 7;
const TEMPLATE_TABLE_ROWS = 8; // แถว 7–14 ในไฟล์ตัวอย่าง (หัวกลุ่ม 1 แถว + สมาชิก 7 แถว)
const TEMPLATE_FOOTER_ROW = 16;
const LAST_COL = 38; // AL

export function fillCoverSheet(
  ws: ExcelJS.Worksheet,
  data: AppData,
  year: FiscalYear | undefined,
  info: MonthInfo,
  employeeIds?: Iterable<string>,
) {
  const monthData = getMonthData(year, info.key);
  const emps = activeEmployees(data, info.key, employeeIds);
  const groups = groupEmployees(emps);
  const specialHolidays = new Set(monthData.specialHolidays ?? []);
  const nonWorkingDays = new Set<number>();
  for (let day = 1; day <= info.days; day += 1) {
    const dow = new Date(info.yearCE, info.month - 1, day).getDay();
    if (dow === 0 || dow === 6 || specialHolidays.has(day)) {
      nonWorkingDays.add(day);
    }
  }

  // ── คอลัมน์และค่าพื้นฐาน ──────────────────────────────────────────────
  ws.properties.defaultRowHeight = 20.25;
  const widths: Record<number, number> = {
    1: 9.21,
    2: 12.93,
    3: 13.93,
    4: 23.36,
    36: 9.93,
    37: 10.36,
    38: 13.64,
  };
  for (let col = 1; col <= LAST_COL; col += 1) {
    ws.getColumn(col).width = widths[col] ?? 2.36;
  }

  // ── หัวเอกสาร ─────────────────────────────────────────────────────────
  mergeAndSet(
    ws,
    "A1:AL1",
    "แบบขอรับเงินค่าตอบแทนการปฏิบัติงานในโรงพยาบาลชุมชน (ฉบับที่ 11)",
    { size: 16, bold: true, align: "center" },
  );
  mergeAndSet(
    ws,
    "A2:AL2",
    `${data.settings.hospitalName}  ${data.settings.healthOffice}`,
    { size: 16, bold: true, align: "center" },
  );
  mergeAndSet(
    ws,
    "A3:AL3",
    `ประจำเดือน....${info.fullLabel.split(" ")[0]}....พ.ศ...${info.yearBE}`,
    { size: 16, bold: true, align: "center" },
  );
  ws.getRow(4).height = 12.75;

  // ── หัวตาราง (แถว 5–6) ────────────────────────────────────────────────
  const headerMerges: Array<[string, string]> = [
    ["A5:A6", "ลำดับที่"],
    ["B5:C6", "ชื่อ - สกุล"],
    ["D5:D6", "ตำแหน่ง"],
    ["E5:AI5", "วันที่ปฏิบัติ 15 วันทำการ"],
    ["AJ5:AJ6", "จำนวนวัน"],
    ["AK5:AK6", "เป็นเงินทั้งสิ้น"],
    ["AL5:AL6", "ลายมือชื่อ"],
  ];
  for (const [range, text] of headerMerges) {
    mergeAndSet(ws, range, text, {
      size: 12,
      bold: true,
      align: "center",
      vertical: "middle",
      wrap: true,
    });
  }
  for (let day = 1; day <= 31; day += 1) {
    const cell = ws.getCell(6, 4 + day); // E = 5
    styleCell(cell, day, {
      size: 10,
      bold: true,
      align: "center",
      vertical: "middle",
    });
  }
  styleCell(ws.getCell(6, 38), "ผู้รับเงิน", {
    size: 12,
    bold: true,
    align: "center",
    vertical: "middle",
  });
  applyGridBorder(ws, 5, 1, 6, LAST_COL, {
    top: THIN,
    left: THIN,
    right: THIN,
    bottom: THIN,
  });

  // ── แถวข้อมูล (กลุ่ม + บุคลากร) ───────────────────────────────────────
  const rows: TableRow[] = [];
  let memberIndex = 0;
  for (const group of groups) {
    rows.push({ type: "group", group: group.group });
    for (const employee of group.employees) {
      memberIndex += 1;
      rows.push({ type: "member", employee, index: memberIndex });
    }
  }
  const tableRows = Math.max(TEMPLATE_TABLE_ROWS, rows.length);
  while (rows.length < tableRows) rows.push({ type: "empty" });

  const lastTableRow = TABLE_START_ROW + tableRows - 1;
  const footerRow = TEMPLATE_FOOTER_ROW + (tableRows - TEMPLATE_TABLE_ROWS);
  const lastRow = footerRow + 10;

  rows.forEach((row, rowIndex) => {
    const r = TABLE_START_ROW + rowIndex;
    const isLast = rowIndex === tableRows - 1;
    const topBorder = HAIR;
    const bottomBorder = isLast ? THIN : HAIR;
    ws.getRow(r).height = 24.75;

    if (row.type === "group") {
      mergeAndSet(ws, `B${r}:D${r}`, row.group, {
        size: 12,
        bold: true,
        underline: true,
        align: "center",
        vertical: "middle",
      });
      // ขีดเส้นใต้แบบ double ให้เหมือนต้นแบบ
      const groupCell = ws.getCell(`B${r}`);
      groupCell.font = {
        name: FONT,
        size: 12,
        bold: true,
        underline: "double",
      };
      applyGridBorder(ws, r, 1, r, LAST_COL, {
        top: topBorder,
        left: THIN,
        right: THIN,
        bottom: bottomBorder,
      });
      return;
    }

    if (row.type === "member") {
      const emp = row.employee;
      styleCell(ws.getCell(r, 1), row.index, {
        size: 12,
        align: "center",
        vertical: "middle",
      });
      styleCell(ws.getCell(r, 2), `${emp.prefix}${emp.firstName}`, {
        font: FONT_PSK,
        size: 14,
        bold: true,
        align: "left",
        vertical: "middle",
      });
      styleCell(ws.getCell(r, 3), emp.lastName, {
        font: FONT_PSK,
        size: 14,
        bold: true,
        align: "left",
        vertical: "middle",
      });
      styleCell(ws.getCell(r, 4), emp.position, {
        font: FONT_PSK,
        size: 14,
        bold: true,
        align: "left",
        vertical: "middle",
      });

      const days = monthData.attendance[emp.id] ?? {};
      for (let day = 1; day <= 31; day += 1) {
        const code = days[String(day)];
        const cell = ws.getCell(r, 4 + day);
        // วันเสาร์–อาทิตย์ และวันหยุดพิเศษ ระบายแถบสีเทาเหมือนไฟล์ตัวอย่าง
        const fill = nonWorkingDays.has(day) ? "FFBFBFBF" : undefined;
        if (code === "0.5") {
          styleCell(cell, 0.5, {
            font: FONT_PSK,
            size: 12,
            bold: true,
            align: "center",
            vertical: "middle",
            numFmt: "0.0",
            fill,
          });
        } else {
          styleCell(cell, code ?? null, {
            font: FONT_PSK,
            size: 12,
            bold: true,
            align: "center",
            vertical: "middle",
            fill,
          });
        }
      }
      styleCell(ws.getCell(r, 36), countDays(days), {
        size: 12,
        align: "center",
        vertical: "middle",
      });
      styleCell(ws.getCell(r, 37), amountForMonth(emp, info.key, monthData), {
        size: 12,
        align: "center",
        vertical: "middle",
        numFmt: "#,##0",
      });
      styleCell(ws.getCell(r, 38), null, { size: 12, align: "center" });
    } else {
      for (let col = 1; col <= LAST_COL; col += 1) {
        const cell = ws.getCell(r, col);
        styleCell(cell, null, {
          size: 12,
          align: "center",
          vertical: "middle",
          fill: col >= 5 && col <= 35 ? "FFFFFFFF" : undefined,
        });
      }
    }

    applyGridBorder(ws, r, 1, r, LAST_COL, {
      top: topBorder,
      left: THIN,
      right: THIN,
      bottom: bottomBorder,
    });
    // ชื่อและนามสกุลคั่นด้วยช่องว่าง ไม่มีเส้นแบ่งกลาง
    setBorder(ws.getCell(r, 2), {
      top: topBorder,
      left: THIN,
      bottom: bottomBorder,
    });
    setBorder(ws.getCell(r, 3), {
      top: topBorder,
      right: THIN,
      bottom: bottomBorder,
    });
  });

  // ── สรุปยอดและลงนาม ──────────────────────────────────────────────────
  const total = emps.reduce(
    (sum, emp) => sum + amountForMonth(emp, info.key, monthData),
    0,
  );
  const signatories = year?.signatories;

  mergeAndSet(ws, `B${footerRow}:D${footerRow}`, "ตรวจสอบแล้ว", {
    size: 12,
    align: "center",
  });
  mergeAndSet(ws, `E${footerRow}:J${footerRow}`, "รวมเป็นเงินทั้งสิ้น", {
    size: 12,
    align: "center",
  });
  mergeAndSet(ws, `L${footerRow}:P${footerRow}`, total, {
    size: 12,
    bold: true,
    align: "center",
    numFmt: "#,##0",
  });
  styleCell(ws.getCell(footerRow, 17), "บาท", { size: 12, align: "left" });
  mergeAndSet(ws, `T${footerRow}:AK${footerRow}`, thaiBahtText(total), {
    size: 12,
    bold: true,
    align: "center",
  });
  applyGridBorder(ws, footerRow, 12, footerRow, 16, { bottom: THIN });
  applyGridBorder(ws, footerRow, 20, footerRow, 37, { bottom: THIN });

  mergeAndSet(ws, `B${footerRow + 1}:D${footerRow + 1}`, "อนุมัติให้จ่ายเงินได้", {
    size: 12,
    align: "center",
  });
  mergeAndSet(
    ws,
    `E${footerRow + 2}:AA${footerRow + 2}`,
    "ขอรับรองว่าผู้มีรายชื่อข้างต้นปฏิบัติงาน 15 วันทำการ จริง",
    { size: 12, align: "center" },
  );
  mergeAndSet(
    ws,
    `B${footerRow + 3}:D${footerRow + 3}`,
    "ลงชื่อ.................................................",
    { size: 12, align: "center" },
  );
  mergeAndSet(
    ws,
    `AB${footerRow + 3}:AK${footerRow + 3}`,
    "ลงชื่อ..............................................ผู้จ่ายเงิน",
    { size: 12, align: "center" },
  );
  mergeAndSet(
    ws,
    `B${footerRow + 4}:D${footerRow + 4}`,
    `(${signatories?.director.name ?? ""})`,
    { size: 12, align: "center" },
  );
  mergeAndSet(
    ws,
    `E${footerRow + 4}:AA${footerRow + 4}`,
    "ลงชื่อ.................................................หัวหน้าผู้ควบคุม",
    { size: 12, align: "center" },
  );
  mergeAndSet(
    ws,
    `AB${footerRow + 4}:AK${footerRow + 4}`,
    `(${signatories?.payer.name ?? ""})`,
    { size: 12, align: "center" },
  );
  mergeAndSet(
    ws,
    `B${footerRow + 5}:D${footerRow + 5}`,
    signatories?.director.line1 ?? "",
    { size: 12, align: "center" },
  );
  mergeAndSet(
    ws,
    `I${footerRow + 5}:T${footerRow + 5}`,
    `(${signatories?.controller.name ?? ""})`,
    { size: 12, align: "center" },
  );
  mergeAndSet(
    ws,
    `AB${footerRow + 5}:AK${footerRow + 5}`,
    signatories?.payer.position ?? "",
    { size: 12, align: "center" },
  );
  mergeAndSet(
    ws,
    `B${footerRow + 6}:D${footerRow + 6}`,
    signatories?.director.line2 ?? "",
    { size: 12, align: "center" },
  );
  mergeAndSet(
    ws,
    `I${footerRow + 6}:T${footerRow + 6}`,
    signatories?.controller.position ?? "",
    { size: 12, align: "center" },
  );

  // ── หมายเหตุ ──────────────────────────────────────────────────────────
  const noteStart = footerRow + 8;
  styleCell(ws.getCell(noteStart, 1), "หมายเหตุ", {
    size: 12,
    underline: true,
    align: "left",
  });
  for (let i = 0; i < 3; i += 1) {
    const r = noteStart + i;
    styleCell(ws.getCell(r, 2), NOTES_LEFT[i], {
      size: 9,
      align: "left",
      vertical: "middle",
    });
    mergeAndSet(ws, `R${r}:AL${r}`, NOTES_RIGHT[i], {
      size: 9,
      align: "left",
      vertical: "middle",
    });
  }

  // ── ตั้งค่าการพิมพ์ A4 แนวนอน ─────────────────────────────────────────
  ws.views = [{ showGridLines: false, zoomScale: 85 }];
  const useFit = tableRows > TEMPLATE_TABLE_ROWS;
  ws.pageSetup = {
    paperSize: 9,
    orientation: "landscape",
    margins: {
      left: 0.2362204724409449,
      right: 0.2362204724409449,
      top: 0.5905511811023623,
      bottom: 0.2755905511023623,
      header: 0.5511811023622047,
      footer: 0.15748031496062992,
    },
    ...(useFit
      ? { fitToPage: true, fitToWidth: 1, fitToHeight: 1 }
      : { scale: 80 }),
    printArea: `A1:AL${lastRow}`,
    horizontalCentered: false,
    verticalCentered: false,
  };
}

export async function buildCoverWorkbook(
  data: AppData,
  yearBE: number,
  monthKeys: string[],
  employeeIds?: Iterable<string>,
): Promise<Blob> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Chor11 - ฉ11";
  workbook.lastModifiedBy = "Chor11 - ฉ11";
  workbook.created = new Date();
  workbook.modified = new Date();
  const year = data.years.find((item) => item.year === yearBE);
  const wanted = new Set(monthKeys);
  const months = fiscalMonths(yearBE).filter((info) => wanted.has(info.key));
  if (months.length === 0) {
    throw new Error("ยังไม่ได้เลือกเดือนที่ต้องการส่งออก");
  }
  for (const info of months) {
    const ws = workbook.addWorksheet(info.sheetCode);
    fillCoverSheet(ws, data, year, info, employeeIds);
  }
  const buffer = await workbook.xlsx.writeBuffer();
  return new Blob([new Uint8Array(buffer as ArrayBuffer)], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

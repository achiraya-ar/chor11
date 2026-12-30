import {
  AlignmentType,
  BorderStyle,
  Document,
  LevelFormat,
  LineRuleType,
  Packer,
  PageOrientation,
  Paragraph,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TabStopType,
  TextRun,
  UnderlineType,
  VerticalAlign,
  WidthType,
  convertMillimetersToTwip,
} from "docx";
import JSZip from "jszip";
import type { AppData, Employee, FiscalYear } from "../../types";
import {
  amountForMonth,
  employeeServicePeriods,
  fiscalMonths,
  getMonthData,
  isEmployeeActive,
  serviceTotals,
  type MonthInfo,
} from "../fiscal";
import {
  THAI_MONTHS,
  formatAmountDoc,
  parseIsoDate,
  thaiBahtText,
  toThaiDigits,
} from "../thai";

const FONT = "TH SarabunIT๙";
const BODY_SIZE = 32; // 16pt
const TITLE_SIZE = 40; // 20pt
const RECEIPT_TITLE_SIZE = 44; // 22pt

const THIN_BORDER = { style: BorderStyle.SINGLE, size: 4, color: "000000" };
const NO_BORDER = { style: BorderStyle.NIL, size: 0, color: "auto" };
const REQUEST_BULLET = "request-bullet";
const RECEIPT_BULLET = "receipt-bullet";
const TABLE_BORDERS = {
  top: THIN_BORDER,
  bottom: THIN_BORDER,
  left: THIN_BORDER,
  right: THIN_BORDER,
  insideHorizontal: THIN_BORDER,
  insideVertical: THIN_BORDER,
};

interface RunSpec {
  text: string;
  bold?: boolean;
  size?: number;
  underline?: boolean;
  break?: number;
}

function textRun(
  text: string,
  options: { bold?: boolean; size?: number; underline?: boolean; break?: number } = {},
) {
  return new TextRun({
    text,
    font: FONT,
    size: options.size ?? BODY_SIZE,
    bold: options.bold,
    underline: options.underline ? { type: UnderlineType.SINGLE } : undefined,
    break: options.break,
  });
}

interface ParaOptions {
  align?: (typeof AlignmentType)[keyof typeof AlignmentType];
  bold?: boolean;
  size?: number;
  underline?: boolean;
  indentLeft?: number;
  indentRight?: number;
  firstLine?: number;
  hanging?: number;
  pageBreakBefore?: boolean;
  spacingBefore?: number;
  spacingAfter?: number;
  keepNext?: boolean;
  numbering?: { reference: string; level: number };
  tabStops?: Array<{ type: (typeof TabStopType)[keyof typeof TabStopType]; position: number }>;
}

function para(content: string | RunSpec[], options: ParaOptions = {}) {
  const runs =
    typeof content === "string"
      ? [textRun(content, { bold: options.bold, size: options.size, underline: options.underline })]
      : content.map((item) =>
          textRun(item.text, {
            bold: item.bold ?? options.bold,
            size: item.size ?? options.size,
            underline: item.underline,
            break: item.break,
          }),
        );
  return new Paragraph({
    alignment: options.align,
    pageBreakBefore: options.pageBreakBefore,
    keepNext: options.keepNext,
    numbering: options.numbering,
    spacing: {
      before: options.spacingBefore ?? 0,
      after: options.spacingAfter ?? 0,
      line: 240,
      lineRule: LineRuleType.AUTO,
    },
    indent:
      options.indentLeft !== undefined ||
      options.indentRight !== undefined ||
      options.firstLine !== undefined ||
      options.hanging !== undefined
        ? {
            left: options.indentLeft,
            right: options.indentRight,
            firstLine: options.firstLine,
            hanging: options.hanging,
          }
        : undefined,
    tabStops: options.tabStops,
    children: runs,
  });
}

function blank(size = BODY_SIZE) {
  return new Paragraph({
    spacing: { before: 0, after: 0, line: 240, lineRule: LineRuleType.AUTO },
    children: [new TextRun({ text: "", font: FONT, size })],
  });
}

function dotted(count: number) {
  return ".".repeat(count);
}

function thaiDateParts(iso: string) {
  const date = parseIsoDate(iso);
  return {
    day: toThaiDigits(date.getDate()),
    month: THAI_MONTHS[date.getMonth()],
    year: toThaiDigits(date.getFullYear() + 543),
  };
}

function requestPage(
  data: AppData,
  year: FiscalYear | undefined,
  info: MonthInfo,
  employee: Employee,
  pageBreakBefore: boolean,
): Array<Paragraph | Table> {
  const signatories = year?.signatories;
  const monthData = getMonthData(year, info.key);
  const amount = amountForMonth(employee, info.key, monthData);
  const endDay = toThaiDigits(info.days);
  const endYear = toThaiDigits(info.yearBE);
  const monthName = THAI_MONTHS[info.month - 1];
  const yearThai = toThaiDigits(info.yearBE);
  const workArea = data.settings.workArea || data.settings.hospitalName;
  const province = data.settings.province;
  const areaLevel = employee.areaLevel || "พื้นที่ปกติ ๓";
  const periods = employeeServicePeriods(employee, info.key, {
    workArea,
    province,
    areaLevel,
  });
  const totalService = serviceTotals(periods);
  const name = `${employee.prefix}${employee.firstName}`;

  const children: Array<Paragraph | Table> = [];

  // ── หน้า 1: ใบขอรับเงินค่าตอบแทน ─────────────────────────────────────
  children.push(
    para("ใบขอรับเงินค่าตอบแทนเบี้ยเลี้ยงเหมาจ่ายสำหรับเจ้าหน้าที่", {
      align: AlignmentType.CENTER,
      bold: true,
      size: TITLE_SIZE,
      pageBreakBefore,
    }),
    para("ที่ปฏิบัติงานในหน่วยบริการหรือหน่วยบริการในเครือข่าย", {
      align: AlignmentType.CENTER,
      bold: true,
    }),
    blank(),
    para(`หน่วยบริการ${data.settings.hospitalName}${dotted(33)}`, {
      align: AlignmentType.LEFT,
      indentLeft: 4320,
    }),
    para(`ประจำเดือน${dotted(7)}${monthName}${dotted(13)}พ.ศ${dotted(5)}${yearThai}${dotted(6)}`, {
      align: AlignmentType.LEFT,
      indentLeft: 4320,
    }),
    blank(),
    para(
      `ข้าพเจ้า ชื่อ${dotted(10)}${name}${dotted(6)}นามสกุล${dotted(5)}${employee.lastName}${dotted(13)}ตำแหน่ง${dotted(8)}${employee.position}${dotted(4)}`,
      { align: AlignmentType.LEFT },
    ),
    para(
      [
        { text: "ปัจจุบันปฏิบัติงานที่ รพศ./รพท./" },
        { text: "รพ.", underline: true },
        {
          text: `/รพ.สต${dotted(8)}${workArea}${dotted(14)}จังหวัด${province}${dotted(7)}ระดับ/กลุ่ม...${areaLevel}.....`,
        },
      ],
      { align: AlignmentType.LEFT },
    ),
    para(
      `ปฏิบัติงานในหน่วยบริการหรือหน่วยบริการในเครือข่าย${dotted(10)}${toThaiDigits(totalService.years)}${dotted(8)}ปี${dotted(9)}${toThaiDigits(totalService.months)}${dotted(5)}เดือน (นับถึงสิ้นเดือนที่เบิกจ่าย)`,
      { align: AlignmentType.LEFT },
    ),
    para("โดยมีรายละเอียดการปฏิบัติงาน ดังนี้ (เฉพาะสายแพทย์ตอบข้อ ๑ ด้วย)", {
      align: AlignmentType.LEFT,
    }),
    para("๑. ฝึกเพิ่มพูนทักษะ (ปีที่ ๑) รวมระยะเวลาการปฏิบัติงาน.............ปี...............เดือน  ดังนี้", {
      align: AlignmentType.LEFT,
    }),
    para(
      "รพศ./รพท.........................................จังหวัด..........................ตั้งแต่............................ถึง.........................",
      {
        align: AlignmentType.LEFT,
        numbering: { reference: REQUEST_BULLET, level: 0 },
      },
    ),
    para(
      "รพศ./รพท.........................................จังหวัด..........................ตั้งแต่............................ถึง.........................",
      {
        align: AlignmentType.LEFT,
        numbering: { reference: REQUEST_BULLET, level: 0 },
      },
    ),
  );

  const workSectionNumbers = ["๒", "๓", "๔", "๕", "๖", "๗"];
  const emptyDateLine =
    "    ตั้งแต่วันที่.........................................ถึงวันที่..................................รวม.....................ปี......................เดือน...........วัน";
  workSectionNumbers.forEach((sectionNumber, index) => {
    const period = periods[index];
    if (!period) {
      children.push(
        para(
          `${sectionNumber}. ปฏิบัติงานที่รพศ./รพท./รพ./รพ.สต............................................จังหวัด...........................จัดระดับ..........................`,
          { align: AlignmentType.LEFT },
        ),
        para(emptyDateLine, { align: AlignmentType.LEFT }),
      );
      return;
    }
    const start = thaiDateParts(period.startDate);
    const end = thaiDateParts(period.endDate);
    children.push(
      para(
        [
          { text: `${sectionNumber}. ปฏิบัติงานที่รพศ./รพท./รพ./` },
          { text: "รพ", underline: true },
          {
            text: `.สต${dotted(13)}${period.workArea}${dotted(14)}จังหวัด${dotted(5)}${period.province}${dotted(10)}จัดระดับ${dotted(3)}${period.areaLevel}.....`,
          },
        ],
        { align: AlignmentType.LEFT },
      ),
      para(
        `    ตั้งแต่วันที่...${start.day}...${start.month}....${start.year}....ถึงวันที่...${end.day}....${end.month}....${end.year}....รวม.....${toThaiDigits(period.years)}.......ปี....${toThaiDigits(period.months)}....เดือน...${toThaiDigits(period.days)}....วัน`,
        { align: AlignmentType.LEFT },
      ),
    );
  });

  children.push(
    para(
      `รวมทั้งสิ้น${dotted(13)}${toThaiDigits(totalService.years)}${dotted(12)}ปี${dotted(11)}${toThaiDigits(totalService.months)}${dotted(14)}เดือน${dotted(10)}${toThaiDigits(totalService.days)}${dotted(16)}วัน`,
      { align: AlignmentType.LEFT },
    ),
    para("ข้าพเจ้าขอรับรองว่าข้อมูลดังกล่าว เป็นความจริงทุกประการ", {
      align: AlignmentType.LEFT,
      indentLeft: 720,
    }),
    blank(),
    para(dotted(49), { align: AlignmentType.CENTER }),
    para(`(${name}  ${employee.lastName})`, { align: AlignmentType.CENTER }),
    para(`ตำแหน่ง..${employee.position}...`, { align: AlignmentType.CENTER }),
    blank(),
    para(dotted(53), { align: AlignmentType.RIGHT }),
    para(`(${signatories?.controller.name ?? ""})`, { align: AlignmentType.RIGHT }),
    para(`ตำแหน่ง...${signatories?.controller.position ?? ""}....`, { align: AlignmentType.RIGHT }),
    para("ผู้รับรอง", {
      align: AlignmentType.CENTER,
      indentLeft: 6480,
      firstLine: 720,
    }),
    para("หัวหน้าหน่วยบริการ/หัวหน้าฝ่าย/ตึก/หัวหน้าหน่วยงาน", {
      align: AlignmentType.RIGHT,
    }),
  );

  // ── หน้า 2: ใบสำคัญรับเงิน ────────────────────────────────────────────
  const amountText = formatAmountDoc(amount);
  const idCardThai = toThaiDigits(employee.idCard);
  const houseNoThai = toThaiDigits(employee.houseNo);
  const mooThai = toThaiDigits(employee.moo);
  const itemLine =
    "ได้รับเงินค่าตอบแทนเจ้าหน้าที่ที่ปฏิบัติงานให้กับหน่วยบริการในสังกัดกระทรวงสาธารณสุขพ.ศ.๒๕๖๗";
  const monthLine = `ประจำเดือน${dotted(4)}${monthName}${dotted(7)}พ.ศ${dotted(6)}${yearThai}${dotted(10)}`;

  const leftCellChildren: Paragraph[] = [
    para(itemLine, {
      align: AlignmentType.LEFT,
      numbering: { reference: RECEIPT_BULLET, level: 0 },
    }),
    para(monthLine, { align: AlignmentType.LEFT, indentLeft: 320 }),
    para("เป็นเงิน", { align: AlignmentType.LEFT, indentLeft: 320 }),
  ];
  for (let i = 0; i < 10; i += 1) {
    leftCellChildren.push(para("", { indentLeft: 320 }));
  }
  const rightCellChildren: Paragraph[] = [para(amountText, { align: AlignmentType.CENTER })];
  for (let i = 0; i < 2; i += 1) rightCellChildren.push(para(""));

  const receiptTable = new Table({
    width: { size: 9355, type: WidthType.DXA },
    columnWidths: [6946, 2409],
    indent: { size: 392, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    borders: TABLE_BORDERS,
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          new TableCell({
            width: { size: 6946, type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            children: [para("รายการ", { align: AlignmentType.CENTER, bold: true })],
          }),
          new TableCell({
            width: { size: 2409, type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            children: [para("จำนวนเงิน", { align: AlignmentType.CENTER, bold: true })],
          }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          new TableCell({
            width: { size: 6946, type: WidthType.DXA },
            verticalAlign: VerticalAlign.TOP,
            children: leftCellChildren,
          }),
          new TableCell({
            width: { size: 2409, type: WidthType.DXA },
            verticalAlign: VerticalAlign.TOP,
            children: rightCellChildren,
          }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          new TableCell({
            width: { size: 6946, type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            borders: {
              top: THIN_BORDER,
              left: NO_BORDER,
              bottom: NO_BORDER,
              right: THIN_BORDER,
            },
            children: [para("รวมเงิน", { align: AlignmentType.CENTER, bold: true })],
          }),
          new TableCell({
            width: { size: 2409, type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            borders: { left: THIN_BORDER },
            children: [para(amountText, { align: AlignmentType.CENTER })],
          }),
        ],
      }),
    ],
  });

  children.push(
    para("ใบสำคัญรับเงิน", {
      align: AlignmentType.CENTER,
      bold: true,
      size: RECEIPT_TITLE_SIZE,
      pageBreakBefore: true,
    }),
    blank(),
    para(`ที่${dotted(10)}${data.settings.hospitalName}${dotted(11)}`, {
      align: AlignmentType.RIGHT,
    }),
    para(
      `วันที่${dotted(6)}${endDay}${dotted(5)}เดือน${dotted(7)}${monthName}${dotted(8)}พ.ศ${dotted(4)}${yearThai}${dotted(6)}`,
      { align: AlignmentType.RIGHT },
    ),
    blank(),
    para(
      `ข้าพเจ้า${dotted(5)}${name}${dotted(3)}${employee.lastName}${dotted(6)}เลขบัตรประจำตัวประชาชน${dotted(5)}${idCardThai}${dotted(6)}`,
      { align: AlignmentType.LEFT, indentLeft: 720 },
    ),
    para(
      [
        {
          text: `อยู่บ้านเลขที่${dotted(3)}${houseNoThai}${dotted(5)}หมู่ที่${dotted(5)}${mooThai}${dotted(4)}ตำบล${dotted(8)}${employee.tambon}${dotted(6)}อำเภอ${dotted(4)}${employee.amphoe}${dotted(8)}จังหวัด${dotted(6)}${employee.province}${dotted(14)}  `,
        },
        {
          text: `ได้รับเงินจาก${data.settings.hospitalName}`,
          break: 1,
        },
        { text: "   กระทรวงสาธารณสุข" },
      ],
      { align: AlignmentType.LEFT },
    ),
    para("ดังรายการต่อไปนี้", { align: AlignmentType.LEFT }),
    receiptTable,
    blank(),
    para(`จำนวนเงิน  (${dotted(9)}-${thaiBahtText(amount)}-${dotted(13)})`, {
      align: AlignmentType.LEFT,
      indentLeft: 720,
    }),
    para("(ตัวอักษร)", { align: AlignmentType.LEFT, indentLeft: 2940 }),
    blank(),
    para(`(ลงชื่อ)${dotted(52)}ผู้รับเงิน`, { align: AlignmentType.RIGHT, indentRight: 660 }),
    para(`(${name}  ${employee.lastName})`, {
      align: AlignmentType.RIGHT,
      indentRight: 1320,
    }),
    blank(),
    blank(),
    blank(),
    para(`(ลงชื่อ)${dotted(52)}ผู้จ่ายเงิน`, { align: AlignmentType.RIGHT, indentRight: 560 }),
    para(`(${signatories?.payer.name ?? ""})`, {
      align: AlignmentType.RIGHT,
      indentRight: 1560,
    }),
    para(`${signatories?.payer.position ?? ""}`, {
      align: AlignmentType.RIGHT,
      indentRight: 1080,
    }),
  );

  return children;
}

async function markRunsAsComplexScript(blob: Blob): Promise<Blob> {
  const zip = await JSZip.loadAsync(blob);
  const documentFile = zip.file("word/document.xml");
  if (!documentFile) return blob;
  const xml = await documentFile.async("string");
  const patched = xml.replace(
    /<w:r>((?:(?!<\/w:r>)[\s\S])*?)<\/w:r>/g,
    (whole, inner: string) => {
      if (!/<w:t[\s>]/.test(inner)) return whole;
      if (/<w:rPr>[\s\S]*?<\/w:rPr>/.test(inner)) {
        if (/<w:cs\b/.test(inner)) return whole;
        return `<w:r>${inner.replace("</w:rPr>", "<w:cs/></w:rPr>")}</w:r>`;
      }
      return `<w:r><w:rPr><w:cs/></w:rPr>${inner}</w:r>`;
    },
  );
  if (patched === xml) return blob;
  zip.file("word/document.xml", patched);
  return zip.generateAsync({
    type: "blob",
    compression: "DEFLATE",
    mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
}

export async function buildRequestDocx(
  data: AppData,
  yearBE: number,
  monthKeys: string[],
  employeeId: string,
): Promise<Blob> {
  const employee = data.employees.find((item) => item.id === employeeId);
  if (!employee) throw new Error("ไม่พบข้อมูลบุคลากร");
  const year = data.years.find((item) => item.year === yearBE);
  const wanted = new Set(monthKeys);
  const months = fiscalMonths(yearBE).filter(
    (info) => wanted.has(info.key) && isEmployeeActive(employee, info.key),
  );
  if (months.length === 0) {
    throw new Error("ไม่มีเดือนที่ปฏิบัติงานสำหรับบุคลากรคนนี้ในช่วงที่เลือก");
  }
  const children: Array<Paragraph | Table> = [];
  months.forEach((info, index) => {
    children.push(...requestPage(data, year, info, employee, index > 0));
  });

  const doc = new Document({
    creator: "Chor11 - ฉ11",
    title: `ใบขอรับเงินค่าตอบแทน ฉ.11 - ${employee.firstName} ${employee.lastName}`,
    description: "ใบขอรับเงินค่าตอบแทนเบี้ยเลี้ยงเหมาจ่ายสำหรับเจ้าหน้าที่ปฏิบัติงานในหน่วยบริการ",
    numbering: {
      config: [
        {
          reference: REQUEST_BULLET,
          levels: [
            {
              level: 0,
              format: LevelFormat.BULLET,
              text: "•",
              alignment: AlignmentType.LEFT,
              style: {
                paragraph: { indent: { left: 1139, hanging: 360 } },
                run: { font: FONT, size: BODY_SIZE },
              },
            },
          ],
        },
        {
          reference: RECEIPT_BULLET,
          levels: [
            {
              level: 0,
              format: LevelFormat.BULLET,
              text: "-",
              alignment: AlignmentType.LEFT,
              style: {
                paragraph: { indent: { left: 320, hanging: 360 } },
                run: { font: FONT, size: BODY_SIZE },
              },
            },
          ],
        },
      ],
    },
    styles: {
      default: {
        document: {
          run: {
            font: FONT,
            size: BODY_SIZE,
            color: "000000",
            language: { value: "en-US", eastAsia: "en-US", bidirectional: "th-TH" },
          },
          paragraph: {
            spacing: { before: 0, after: 0, line: 240, lineRule: LineRuleType.AUTO },
          },
        },
      },
    },
    sections: [
      {
        properties: {
          page: {
            size: {
              width: convertMillimetersToTwip(210),
              height: convertMillimetersToTwip(297),
              orientation: PageOrientation.PORTRAIT,
            },
            margin: {
              top: 426,
              right: 851,
              bottom: 426,
              left: 1418,
              header: 709,
              footer: 709,
              gutter: 0,
            },
          },
        },
        children,
      },
    ],
  });

  const raw = await Packer.toBlob(doc);
  return markRunsAsComplexScript(raw);
}

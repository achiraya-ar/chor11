import fs from "node:fs";
import path from "node:path";
import ExcelJS from "exceljs";
import JSZip from "jszip";
import mammoth from "mammoth";
import { createSampleData } from "../src/data/seed";
import { buildCoverWorkbook } from "../src/lib/export/excel";
import { buildRequestDocx } from "../src/lib/export/word";
import {
  buildQuickCover,
  buildQuickCovers,
  planExportFiles,
  type ExportSelection,
} from "../src/lib/export/plan";
import {
  employeeServicePeriods,
  fiscalMonths,
  includedEmployeesForMonth,
  monthStats,
  serviceTotals,
} from "../src/lib/fiscal";
import { thaiBahtText } from "../src/lib/thai";

const outDir = "C:/Users/com07/AppData/Local/Temp/opencode/chor11-inspect/generated";
fs.mkdirSync(outDir, { recursive: true });

function assert(condition: unknown, message: string) {
  if (!condition) throw new Error(`ASSERT FAILED: ${message}`);
}

async function blobToBuffer(blob: Blob): Promise<Buffer> {
  return Buffer.from(await blob.arrayBuffer());
}

async function readWorkbook(blob: Blob) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await blobToBuffer(blob) as unknown as ArrayBuffer);
  return wb;
}

async function readDocxText(blob: Blob) {
  const buffer = await blobToBuffer(blob);
  const result = await mammoth.extractRawText({ buffer });
  return result.value;
}

async function docxXml(blob: Blob) {
  const zip = await JSZip.loadAsync(await blobToBuffer(blob));
  return zip.file("word/document.xml")!.async("string");
}

async function main() {
  const data = createSampleData();

  // ── Thai baht text ──────────────────────────────────────────────────
  assert(thaiBahtText(2800) === "สองพันแปดร้อยบาทถ้วน", "baht 2800");
  assert(thaiBahtText(1500) === "หนึ่งพันห้าร้อยบาทถ้วน", "baht 1500");
  assert(thaiBahtText(1200) === "หนึ่งพันสองร้อยบาทถ้วน", "baht 1200");
  assert(thaiBahtText(2200) === "สองพันสองร้อยบาทถ้วน", "baht 2200");
  assert(thaiBahtText(7700) === "เจ็ดพันเจ็ดร้อยบาทถ้วน", "baht 7700");
  assert(thaiBahtText(8000) === "แปดพันบาทถ้วน", "baht 8000");
  assert(thaiBahtText(0) === "ศูนย์บาทถ้วน", "baht 0");
  assert(thaiBahtText(101.25) === "หนึ่งร้อยเอ็ดบาทยี่สิบห้าสตางค์", "baht 101.25");

  // ── Cover: FY2569 Oct 68 (4 people) ────────────────────────────────
  const oct69 = fiscalMonths(2569)[0];
  const coverOct = await buildCoverWorkbook(data, 2569, [oct69.key]);
  fs.writeFileSync(path.join(outDir, "cover-2569-oct.xlsx"), await blobToBuffer(coverOct));
  const wbOct = await readWorkbook(coverOct);
  assert(wbOct.worksheets.length === 1, "cover oct sheet count");
  const wsOct = wbOct.worksheets[0];
  assert(wsOct.name === "ตค 68", `sheet name ${wsOct.name}`);
  assert(String(wsOct.getCell("A3").value).includes("ตุลาคม"), "A3 month");
  assert(String(wsOct.getCell("A3").value).includes("2568"), "A3 year");
  assert(wsOct.getCell("B7").value === "กลุ่มงานแพทย์แผนไทย", "group row");
  assert(wsOct.getCell("B8").value === "นางสาวกานดา", "B8");
  assert(wsOct.getCell("B10").value === "นางสาวปิยะดา", "B10");
  assert(wsOct.getCell("B11").value === "นางสาวอรุณี", "B11");
  assert(wsOct.getCell("AJ8").value === 20.5, `AJ8 ${wsOct.getCell("AJ8").value}`);
  assert(wsOct.getCell("AK8").value === 2800, "AK8");
  assert(wsOct.getCell("AK11").value === 2200, "AK11");
  assert(wsOct.getCell("L16").value === 7700, `L16 ${wsOct.getCell("L16").value}`);
  assert(wsOct.getCell("T16").value === "เจ็ดพันเจ็ดร้อยบาทถ้วน", `T16 ${wsOct.getCell("T16").value}`);
  assert(wsOct.getCell("B20").value === "(นายวิชัย พัฒนา)", "B20");
  console.log("cover oct 69 OK: total", wsOct.getCell("L16").value, "merges", wsOct.model.merges?.length);

  // ── Cover: FY2569 Feb 69 (rate change) ──────────────────────────────
  const feb69 = fiscalMonths(2569)[4];
  const coverFeb = await buildCoverWorkbook(data, 2569, [feb69.key]);
  fs.writeFileSync(path.join(outDir, "cover-2569-feb.xlsx"), await blobToBuffer(coverFeb));
  const wsFeb = (await readWorkbook(coverFeb)).worksheets[0];
  assert(wsFeb.getCell("AK10").value === 1500, `AK10 Feb ${wsFeb.getCell("AK10").value}`);
  assert(wsFeb.getCell("L16").value === 5800, `L16 Feb ${wsFeb.getCell("L16").value}`);
  assert(wsFeb.getCell("T16").value === "ห้าพันแปดร้อยบาทถ้วน", `T16 Feb ${wsFeb.getCell("T16").value}`);
  console.log("cover feb 69 OK: total", wsFeb.getCell("L16").value);

  // ── Cover: FY2568 full year ─────────────────────────────────────────
  const all68 = fiscalMonths(2568).map((m) => m.key);
  const coverYear = await buildCoverWorkbook(data, 2568, all68);
  fs.writeFileSync(path.join(outDir, "cover-2568-full.xlsx"), await blobToBuffer(coverYear));
  const wbYear = await readWorkbook(coverYear);
  assert(wbYear.worksheets.length === 12, "cover year sheet count");
  assert(wbYear.worksheets.map((w) => w.name).join(",") === "ตค 67,พย 67,ธค 67,มค 68,กพ 68,มีค 68,เมย 68,พค 68,มิย 68,กค 68,สค 68,กย 68", "sheet names year 68");
  const wsOct68 = wbYear.worksheets[0];
  assert(wsOct68.getCell("L16").value === 5500, `L16 oct68 ${wsOct68.getCell("L16").value}`);
  assert(wsOct68.getCell("T16").value === "ห้าพันห้าร้อยบาทถ้วน", "T16 oct68");
  assert(wsOct68.getCell("B20").value === "(นายสมชาย ใจดี)", "B20 year68");
  assert(wsOct68.getCell("B21").value === "ผู้อำนวยการโรงพยาบาลโคกสำโรง", "B21 year68");
  console.log("cover year 68 OK: sheets", wbYear.worksheets.length);

  // ── Cover: FY2569 Nov 68 (emp-004 not active) ───────────────────────
  const nov69 = fiscalMonths(2569)[1];
  const coverNov = await buildCoverWorkbook(data, 2569, [nov69.key]);
  const wsNov = (await readWorkbook(coverNov)).worksheets[0];
  assert(wsNov.getCell("B10").value === "นางสาวปิยะดา", "nov B10 emp-003");
  assert(wsNov.getCell("B11").value === null, "nov B11 empty");
  assert(wsNov.getCell("L16").value === 5500, `L16 nov69 ${wsNov.getCell("L16").value}`);
  console.log("cover nov 69 OK: total", wsNov.getCell("L16").value);

  // ── Request: 1 month (emp-001 Oct 68) ───────────────────────────────
  const reqOct = await buildRequestDocx(data, 2569, [oct69.key], "emp-001");
  fs.writeFileSync(path.join(outDir, "request-2569-oct-emp-001.docx"), await blobToBuffer(reqOct));
  const reqOctText = await readDocxText(reqOct);
  const reqOctXml = await docxXml(reqOct);
  assert(reqOctText.includes("นางสาวกานดา"), "req name");
  assert(reqOctText.includes("๒,๘๐๐.-"), "req amount");
  assert(reqOctText.includes("สองพันแปดร้อยบาทถ้วน"), "req words");
  assert(reqOctText.includes("ใบสำคัญรับเงิน"), "req receipt title");
  assert((reqOctXml.match(/<w:tbl>/g) || []).length === 1, "req table count");
  assert((reqOctXml.match(/<w:pageBreakBefore\/>/g) || []).length === 1, "req page break count");
  assert(reqOctXml.includes("w:cs"), "complex script flag");
  console.log("request oct 69 OK: chars", reqOctText.length);

  // ── Request: full year (emp-002 FY2568) ─────────────────────────────
  const reqYear = await buildRequestDocx(data, 2568, all68, "emp-002");
  fs.writeFileSync(path.join(outDir, "request-2568-full-emp-002.docx"), await blobToBuffer(reqYear));
  const reqYearText = await readDocxText(reqYear);
  const reqYearXml = await docxXml(reqYear);
  assert((reqYearXml.match(/<w:tbl>/g) || []).length === 12, "req year table count");
  assert((reqYearXml.match(/<w:pageBreakBefore\/>/g) || []).length === 23, `req year page breaks ${(reqYearXml.match(/<w:pageBreakBefore\/>/g) || []).length}`);
  assert(reqYearText.includes("๑,๕๐๐.-"), "req year amount");
  assert(reqYearText.includes("กันยายน"), "req year sep");
  console.log("request year 68 OK: tables 12, page breaks 23");

  // ── Request: Feb 69 emp-003 rate 1500 ───────────────────────────────
  const reqFeb = await buildRequestDocx(data, 2569, [feb69.key], "emp-003");
  fs.writeFileSync(path.join(outDir, "request-2569-feb-emp-003.docx"), await blobToBuffer(reqFeb));
  const reqFebText = await readDocxText(reqFeb);
  assert(reqFebText.includes("๑,๕๐๐.-"), "req feb amount");
  assert(reqFebText.includes("หนึ่งพันห้าร้อยบาทถ้วน"), "req feb words");
  console.log("request feb 69 OK");

  // ── Request: emp-004 full year 2569 should only include Oct ─────────
  const reqJirawan = await buildRequestDocx(data, 2569, fiscalMonths(2569).map((m) => m.key), "emp-004");
  const reqJirawanXml = await docxXml(reqJirawan);
  assert((reqJirawanXml.match(/<w:tbl>/g) || []).length === 1, "emp-004 only oct");
  console.log("request emp-004 OK: only active month");

  // ── Request: work transfer history + continuous service ─────────────
  const transferData = createSampleData();
  const transferred = transferData.employees.find((emp) => emp.id === "emp-002")!;
  transferred.startDate = "2025-03-01";
  transferred.areaLevel = "พื้นที่ปกติ ๓";
  transferred.workHistories = [
    {
      id: "wh-test-1",
      workArea: "หน่วยบริการเดิม",
      province: "ลพบุรี",
      areaLevel: "พื้นที่ปกติ ๓",
      startDate: "2010-12-01",
      endDate: "2025-02-28",
    },
  ];
  const transferPeriods = employeeServicePeriods(transferred, oct69.key, {
    workArea: transferData.settings.workArea || transferData.settings.hospitalName,
    province: transferData.settings.province,
    areaLevel: transferred.areaLevel,
  });
  assert(transferPeriods.length === 2, `transfer periods ${transferPeriods.length}`);
  assert(
    transferPeriods[0].workArea === "หน่วยบริการเดิม" &&
      transferPeriods[0].years === 14 &&
      transferPeriods[0].months === 3,
    "transfer previous period 14y3m",
  );
  assert(
    transferPeriods[1].isCurrent &&
      transferPeriods[1].years === 0 &&
      transferPeriods[1].months === 8,
    "transfer current period 8m",
  );
  const transferTotal = serviceTotals(transferPeriods);
  assert(
    transferTotal.years === 14 && transferTotal.months === 11,
    `transfer total ${transferTotal.years}y${transferTotal.months}m`,
  );
  const reqTransfer = await buildRequestDocx(
    transferData,
    2569,
    [oct69.key],
    "emp-002",
  );
  fs.writeFileSync(
    path.join(outDir, "request-2569-oct-transfer.docx"),
    await blobToBuffer(reqTransfer),
  );
  const transferText = await readDocxText(reqTransfer);
  assert(transferText.includes("หน่วยบริการเดิม"), "transfer doc previous workplace");
  assert(transferText.includes("๑...ธันวาคม....๒๕๕๓"), "transfer doc previous start");
  assert(transferText.includes("๒๘....กุมภาพันธ์....๒๕๖๘"), "transfer doc previous end");
  assert(transferText.includes("๑๔.......ปี....๓....เดือน...๐....วัน"), "transfer doc previous total");
  assert(
    transferText.includes("๓. ปฏิบัติงานที่รพศ./รพท./รพ./รพ.สต"),
    "transfer doc current as item 3",
  );
  assert(transferText.includes("๑...มีนาคม....๒๕๖๘"), "transfer doc current start");
  assert(transferText.includes("๓๑....ตุลาคม....๒๕๖๘"), "transfer doc current end");
  assert(transferText.includes("๐.......ปี....๘....เดือน...๐....วัน"), "transfer doc current total");
  assert(
    transferText.includes("..........๑๔........ปี.........๑๑.....เดือน (นับถึงสิ้นเดือนที่เบิกจ่าย)"),
    "transfer doc continuous top total",
  );
  assert(
    transferText.includes(
      "รวมทั้งสิ้น.............๑๔............ปี...........๑๑..............เดือน..........๐................วัน",
    ),
    "transfer doc continuous grand total",
  );
  console.log("work transfer + continuous service OK: 14y3m + 8m = 14y11m");

  // ── Monthly selection: 1 person or 2 people in the same cover ───────
  const year69 = data.years.find((year) => year.year === 2569);
  const defaultSelected = includedEmployeesForMonth(data, year69, oct69.key);
  assert(defaultSelected.length === 4, `default selected count ${defaultSelected.length}`);
  assert(
    defaultSelected.map((emp) => emp.firstName).join(",") === "กานดา,มาลี,ปิยะดา,อรุณี",
    "default selected names (all active)",
  );
  const defaultStats = monthStats(data, year69, oct69.key, defaultSelected.map((emp) => emp.id));
  assert(defaultStats.totalAmount === 7700, `default total ${defaultStats.totalAmount}`);
  const twoIds = ["emp-002", "emp-003"];
  const twoStats = monthStats(data, year69, oct69.key, twoIds);
  assert(twoStats.totalAmount === 2700, `two-person total ${twoStats.totalAmount}`);
  const quickTwo = await buildQuickCover(
    data,
    2569,
    oct69.key,
    twoIds,
  );
  const quickTwoBook = await readWorkbook(quickTwo.blob);
  const quickTwoSheet = quickTwoBook.worksheets[0];
  assert(quickTwoSheet.getCell("B8").value === "นางมาลี", "two-person B8");
  assert(quickTwoSheet.getCell("B9").value === "นางสาวปิยะดา", "two-person B9");
  assert(quickTwoSheet.getCell("B10").value === null, "two-person B10 empty");
  assert(quickTwoSheet.getCell("L16").value === 2700, "two-person total");
  assert(quickTwoSheet.getCell("T16").value === "สองพันเจ็ดร้อยบาทถ้วน", "two-person words");

  const oneStats = monthStats(data, year69, oct69.key, ["emp-001"]);
  assert(oneStats.totalAmount === 2800, `one-person total ${oneStats.totalAmount}`);
  const quickOne = await buildQuickCover(data, 2569, oct69.key, ["emp-001"]);
  const quickOneSheet = (await readWorkbook(quickOne.blob)).worksheets[0];
  assert(quickOneSheet.getCell("B8").value === "นางสาวกานดา", "one-person B8");
  assert(quickOneSheet.getCell("B9").value === null, "one-person B9 empty");
  assert(quickOneSheet.getCell("L16").value === 2800, "one-person total");
  assert(quickOneSheet.getCell("T16").value === "สองพันแปดร้อยบาทถ้วน", "one-person words");
  console.log("1-person / 2-person cover OK");

  // ── Multiple cover sheets in one month (cover grouping) ─────────────
  const splitCovers = await buildQuickCovers(data, 2569, oct69.key, [
    ["emp-001"],
    ["emp-002", "emp-003"],
    ["emp-001"], // duplicate id must not be repeated in another cover
    [],
  ]);
  assert(splitCovers.length === 2, `split covers count ${splitCovers.length}`);
  assert(
    splitCovers[0].filename === "แบบฟอร์ม ฉ.11 ปะหน้าฟอร์ม ตค 68 (ชุดที่ 1).xlsx",
    `split cover 1 filename ${splitCovers[0].filename}`,
  );
  assert(
    splitCovers[1].filename === "แบบฟอร์ม ฉ.11 ปะหน้าฟอร์ม ตค 68 (ชุดที่ 2).xlsx",
    `split cover 2 filename ${splitCovers[1].filename}`,
  );
  const splitBook1 = await readWorkbook(splitCovers[0].blob);
  const splitSheet1 = splitBook1.worksheets[0];
  assert(splitSheet1.getCell("B8").value === "นางสาวกานดา", "split cover 1 B8");
  assert(splitSheet1.getCell("B9").value === null, "split cover 1 B9 empty");
  assert(splitSheet1.getCell("L16").value === 2800, `split cover 1 total ${splitSheet1.getCell("L16").value}`);
  const splitBook2 = await readWorkbook(splitCovers[1].blob);
  const splitSheet2 = splitBook2.worksheets[0];
  assert(splitSheet2.getCell("B8").value === "นางมาลี", "split cover 2 B8");
  assert(splitSheet2.getCell("B9").value === "นางสาวปิยะดา", "split cover 2 B9");
  assert(splitSheet2.getCell("B10").value === null, "split cover 2 B10 empty");
  assert(splitSheet2.getCell("L16").value === 2700, `split cover 2 total ${splitSheet2.getCell("L16").value}`);
  const singleCoverAgain = await buildQuickCovers(data, 2569, oct69.key, [
    ["emp-001", "emp-002"],
  ]);
  assert(singleCoverAgain.length === 1, "single cover group count");
  assert(
    singleCoverAgain[0].filename === "แบบฟอร์ม ฉ.11 ปะหน้าฟอร์ม ตค 68.xlsx",
    `single cover filename ${singleCoverAgain[0].filename}`,
  );
  console.log("cover grouping OK: 2 covers + single cover filename");

  // ── Plan filenames ──────────────────────────────────────────────────
  const selection: ExportSelection = {
    yearBE: 2569,
    monthKeys: [oct69.key, nov69.key],
    includeCover: true,
    coverMode: "monthly",
    includeRequest: true,
    requestMode: "monthly",
    employeeIds: null,
  };
  const plan = planExportFiles(data, selection);
  console.log("plan monthly:", plan.map((p) => p.filename));
  assert(plan.filter((p) => p.kind === "cover").length === 2, "plan cover count");
  assert(plan.filter((p) => p.kind === "request").length === 7, `plan request count ${plan.filter((p) => p.kind === "request").length}`);

  const planCombined = planExportFiles(data, {
    ...selection,
    coverMode: "combined",
    requestMode: "combined",
  });
  console.log("plan combined:", planCombined.map((p) => p.filename));
  assert(planCombined.length === 5, `plan combined count ${planCombined.length}`);

  console.log("\nALL EXPORT CHECKS PASSED");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});


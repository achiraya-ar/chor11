import { Fragment, useEffect, useMemo, useState } from "react";
import { Eye, FileSpreadsheet, FileText } from "lucide-react";
import type { AppData, Employee } from "../types";
import {
  activeEmployees,
  amountForMonth,
  countDays,
  employeeServicePeriods,
  fiscalMonths,
  getMonthData,
  groupEmployees,
  monthInfoFromKey,
  serviceTotals,
} from "../lib/fiscal";
import {
  THAI_MONTHS,
  formatAmountDoc,
  formatNumber,
  parseIsoDate,
  thaiBahtText,
  toThaiDigits,
} from "../lib/thai";
import { Button, Modal } from "./ui";

export interface PreviewRequest {
  kind: "cover" | "request";
  yearBE: number;
  monthKey: string;
  employeeId?: string;
  /** รายชื่อคนที่เลือกให้อยู่ในใบปะหน้า (ไม่ระบุ = ทุกคนที่ปฏิบัติงานในเดือนนั้น) */
  employeeIds?: string[];
}

interface DocumentPreviewModalProps {
  request: PreviewRequest | null;
  data: AppData;
  onClose: () => void;
}

function thaiDate(iso: string) {
  const date = parseIsoDate(iso);
  return {
    day: toThaiDigits(date.getDate()),
    month: THAI_MONTHS[date.getMonth()],
    year: toThaiDigits(date.getFullYear() + 543),
  };
}

function CoverPreview({
  data,
  yearBE,
  monthKey,
  employeeIds,
}: {
  data: AppData;
  yearBE: number;
  monthKey: string;
  employeeIds?: string[];
}) {
  const info = monthInfoFromKey(monthKey);
  const year = data.years.find((item) => item.year === yearBE);
  const monthData = getMonthData(year, monthKey);
  const emps = activeEmployees(data, monthKey, employeeIds);
  const groups = groupEmployees(emps);
  const rows: Array<
    | { type: "group"; group: string }
    | { type: "member"; employee: Employee; index: number }
    | { type: "empty" }
  > = [];
  let index = 0;
  for (const group of groups) {
    rows.push({ type: "group", group: group.group });
    for (const emp of group.employees) {
      index += 1;
      rows.push({ type: "member", employee: emp, index });
    }
  }
  while (rows.length < 8) rows.push({ type: "empty" });
  const total = emps.reduce(
    (sum, emp) => sum + amountForMonth(emp, monthKey, monthData),
    0,
  );
  const sig = year?.signatories;
  const monthName = info.fullLabel.split(" ")[0];

  return (
    <div className="doc-paper doc-paper--cover">
      <div className="cover-preview__title">
        แบบขอรับเงินค่าตอบแทนการปฏิบัติงานในโรงพยาบาลชุมชน (ฉบับที่ 11)
      </div>
      <div className="cover-preview__org">
        {data.settings.hospitalName} {data.settings.healthOffice}
      </div>
      <div className="cover-preview__month">
        ประจำเดือน....{monthName}....พ.ศ...{info.yearBE}
      </div>

      <table className="cover-preview__table">
        <colgroup>
          <col style={{ width: "5.2%" }} />
          <col style={{ width: "15.5%" }} />
          <col style={{ width: "13.5%" }} />
          {Array.from({ length: 31 }, (_, i) => (
            <col key={i} style={{ width: "1.5%" }} />
          ))}
          <col style={{ width: "5.6%" }} />
          <col style={{ width: "6%" }} />
          <col style={{ width: "7.7%" }} />
        </colgroup>
        <thead>
          <tr>
            <th rowSpan={2}>ลำดับที่</th>
            <th rowSpan={2}>ชื่อ - สกุล</th>
            <th rowSpan={2}>ตำแหน่ง</th>
            <th colSpan={31}>วันที่ปฏิบัติ 15 วันทำการ</th>
            <th rowSpan={2}>จำนวนวัน</th>
            <th rowSpan={2}>เป็นเงินทั้งสิ้น</th>
            <th rowSpan={2}>ลายมือชื่อ</th>
          </tr>
          <tr>
            {Array.from({ length: 31 }, (_, i) => (
              <th key={i} className="cover-preview__daynum">
                {i + 1}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, rowIndex) => {
            if (row.type === "group") {
              return (
                <tr key={`g-${rowIndex}`} className="cover-preview__group-row">
                  <td />
                  <td colSpan={3} className="cover-preview__group">
                    {row.group}
                  </td>
                  {Array.from({ length: 31 }, (_, i) => (
                    <td key={i} />
                  ))}
                  <td />
                  <td />
                  <td />
                </tr>
              );
            }
            if (row.type === "empty") {
              return (
                <tr key={`e-${rowIndex}`} className="cover-preview__empty-row">
                  {Array.from({ length: 38 }, (_, i) => (
                    <td key={i} />
                  ))}
                </tr>
              );
            }
            const emp = row.employee;
            const days = monthData.attendance[emp.id] ?? {};
            return (
              <tr key={emp.id}>
                <td className="center">{row.index}</td>
                <td colSpan={2} className="cover-preview__name">
                  {emp.prefix}
                  {emp.firstName} {emp.lastName}
                </td>
                <td className="cover-preview__position">{emp.position}</td>
                {Array.from({ length: 31 }, (_, i) => {
                  const code = days[String(i + 1)];
                  return (
                    <td key={i} className="center cover-preview__day">
                      {code ?? ""}
                    </td>
                  );
                })}
                <td className="center">{countDays(days)}</td>
                <td className="center">{formatNumber(amountForMonth(emp, monthKey, monthData))}</td>
                <td />
              </tr>
            );
          })}
        </tbody>
      </table>

      <div className="cover-preview__footer">
        <div className="cover-preview__footer-grid">
          <div className="cover-preview__sign sign-left">
            <span>ตรวจสอบแล้ว</span>
            <span>อนุมัติให้จ่ายเงินได้</span>
            <span className="cover-preview__dotted">ลงชื่อ.................................................</span>
            <strong>({sig?.director.name ?? ""})</strong>
            <span>{sig?.director.line1 ?? ""}</span>
            <span>{sig?.director.line2 ?? ""}</span>
          </div>
          <div className="cover-preview__total">
            <div className="cover-preview__total-row">
              <span>รวมเป็นเงินทั้งสิ้น</span>
              <strong className="cover-preview__total-amount">{formatNumber(total)}</strong>
              <span>บาท</span>
              <strong className="cover-preview__total-words">{thaiBahtText(total)}</strong>
            </div>
            <div className="cover-preview__cert">
              ขอรับรองว่าผู้มีรายชื่อข้างต้นปฏิบัติงาน 15 วันทำการ จริง
            </div>
            <div className="cover-preview__sign sign-center">
              <span className="cover-preview__dotted">
                ลงชื่อ.................................................หัวหน้าผู้ควบคุม
              </span>
              <strong>({sig?.controller.name ?? ""})</strong>
              <span>{sig?.controller.position ?? ""}</span>
            </div>
          </div>
          <div className="cover-preview__sign sign-right">
            <span className="cover-preview__dotted">
              ลงชื่อ..............................................ผู้จ่ายเงิน
            </span>
            <strong>({sig?.payer.name ?? ""})</strong>
            <span>{sig?.payer.position ?? ""}</span>
          </div>
        </div>
        <div className="cover-preview__notes">
          <div className="cover-preview__notes-title">หมายเหตุ</div>
          <div>
            <p>** สายงานแพทย์ ทันตแพทย์ (ปีที่ 1-3 ได้ 10,000/ ปีที่ 4-10 ได้ 30,000/ปีที่ 10 ขึ้นไปได้ 40,000 บาท/เดือน</p>
            <p>** สายงานพยาบาลวิชาชีพ (ปีที่ 1-3 ได้ 2,400/ ปีที่ 4-10 ได้ 3,000/ปีที่ 10 ขึ้นไปได้ 3,200 บาท/เดือน</p>
            <p>** สายงานในระดับปริญญาตรี ปีที่ 1-3 ได้ 1,700.- บาท/ ปีที่ 4-10 ได้ 2,300 /ปีที่ 10 ขึ้นไปได้ 2,500 บาท/เดือน</p>
          </div>
          <div>
            <p>** สายงานเภสัชกร (ปีที่ 1-3 ได้ 4,500/ ปีที่ 4-10 ได้ 5,500/ปีที่ 10 ขึ้นไปได้ 6,500 บาท/เดือน</p>
            <p>** สายงานสหสาขาวิชาชีพ (ปีที่ 1-3 ได้ 2,200/ ปีที่ 4-10 ได้ 2,800/ปีที่ 10 ขึ้นไปได้ 3,000 บาท/เดือน</p>
            <p>** สายงานในระดับต่ำกว่าปริญญาตรี ปีที่ 1-3 ได้ 1,000.- บาท/ ปีที่ 4-10 ได้ 1,200 /ปีที่ 10 ขึ้นไปได้ 1,500 บาท/เดือน</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function RequestPreview({
  data,
  yearBE,
  monthKey,
  employee,
}: {
  data: AppData;
  yearBE: number;
  monthKey: string;
  employee: Employee;
}) {
  const info = monthInfoFromKey(monthKey);
  const year = data.years.find((item) => item.year === yearBE);
  const monthData = getMonthData(year, monthKey);
  const amount = amountForMonth(employee, monthKey, monthData);
  const monthName = THAI_MONTHS[info.month - 1];
  const yearThai = toThaiDigits(info.yearBE);
  const endDay = toThaiDigits(info.days);
  const sig = year?.signatories;
  const name = `${employee.prefix}${employee.firstName}`;
  const workArea = data.settings.workArea || data.settings.hospitalName;
  const province = data.settings.province;
  const areaLevel = employee.areaLevel || "พื้นที่ปกติ ๓";
  const periods = employeeServicePeriods(employee, monthKey, {
    workArea,
    province,
    areaLevel,
  });
  const totalService = serviceTotals(periods);
  const workSectionNumbers = ["๒", "๓", "๔", "๕", "๖", "๗"];
  const dotted = (n: number) => ".".repeat(n);

  const emptySection = (num: string) => (
    <>
      <p>
        {num}. ปฏิบัติงานที่รพศ./รพท./รพ./รพ.สต............................................จังหวัด...........................จัดระดับ..........................
      </p>
      <p>
        {"    "}ตั้งแต่วันที่.........................................ถึงวันที่..................................รวม.....................ปี......................เดือน...........วัน
      </p>
    </>
  );

  return (
    <>
      <div className="doc-paper doc-paper--portrait">
        <div className="doc-page-label">หน้า 1 • ใบขอรับเงินค่าตอบแทน</div>
        <p className="doc-title">ใบขอรับเงินค่าตอบแทนเบี้ยเลี้ยงเหมาจ่ายสำหรับเจ้าหน้าที่</p>
        <p className="doc-title doc-title--sub">ที่ปฏิบัติงานในหน่วยบริการหรือหน่วยบริการในเครือข่าย</p>
        <p>&nbsp;</p>
        <p>หน่วยบริการ{data.settings.hospitalName}{dotted(33)}</p>
        <p>ประจำเดือน{dotted(10)}{monthName}{dotted(10)}พ.ศ{dotted(5)}{yearThai}{dotted(6)}</p>
        <p>&nbsp;</p>
        <p className="doc-hanging">
          ข้าพเจ้า ชื่อ{dotted(6)}{name}{dotted(4)}นามสกุล{dotted(4)}{employee.lastName}{dotted(6)}ตำแหน่ง{dotted(6)}{employee.position}{dotted(2)}
        </p>
        <p>
          ปัจจุบันปฏิบัติงานที่ รพศ./รพท./<u>รพ.</u>/รพ.สต{dotted(8)}{workArea}{dotted(14)}จังหวัด{province}{dotted(7)}ระดับ/กลุ่ม...{areaLevel}.....
        </p>
        <p>
          ปฏิบัติงานในหน่วยบริการหรือหน่วยบริการในเครือข่าย{dotted(10)}{toThaiDigits(totalService.years)}{dotted(8)}ปี{dotted(9)}{toThaiDigits(totalService.months)}{dotted(5)}เดือน (นับถึงสิ้นเดือนที่เบิกจ่าย)
        </p>
        <p>โดยมีรายละเอียดการปฏิบัติงาน ดังนี้ (เฉพาะสายแพทย์ตอบข้อ ๑ ด้วย)</p>
        <p>๑. ฝึกเพิ่มพูนทักษะ (ปีที่ ๑) รวมระยะเวลาการปฏิบัติงาน.............ปี...............เดือน  ดังนี้</p>
        <p>รพศ./รพท.........................................จังหวัด..........................ตั้งแต่............................ถึง.........................</p>
        <p>รพศ./รพท.........................................จังหวัด..........................ตั้งแต่............................ถึง.........................</p>
        {workSectionNumbers.map((sectionNumber, index) => {
          const period = periods[index];
          if (!period) return <Fragment key={sectionNumber}>{emptySection(sectionNumber)}</Fragment>;
          const start = thaiDate(period.startDate);
          const end = thaiDate(period.endDate);
          return (
            <Fragment key={sectionNumber}>
              <p>
                {sectionNumber}. ปฏิบัติงานที่รพศ./รพท./รพ./<u>รพ</u>.สต{dotted(13)}{period.workArea}{dotted(14)}จังหวัด{dotted(5)}{period.province}{dotted(10)}จัดระดับ{dotted(3)}{period.areaLevel}.....
              </p>
              <p>
                {"    "}ตั้งแต่วันที่...{start.day}...{start.month}....{start.year}....ถึงวันที่...{end.day}....{end.month}....{end.year}....รวม.....{toThaiDigits(period.years)}.......ปี....{toThaiDigits(period.months)}....เดือน...{toThaiDigits(period.days)}....วัน
              </p>
            </Fragment>
          );
        })}
        <p>
          รวมทั้งสิ้น{dotted(13)}{toThaiDigits(totalService.years)}{dotted(12)}ปี{dotted(11)}{toThaiDigits(totalService.months)}{dotted(14)}เดือน{dotted(10)}{toThaiDigits(totalService.days)}{dotted(16)}วัน
        </p>
        <p className="doc-indent">ข้าพเจ้าขอรับรองว่าข้อมูลดังกล่าว เป็นความจริงทุกประการ</p>
        <p>&nbsp;</p>
        <p className="center">{dotted(49)}</p>
        <p className="center">({name}  {employee.lastName})</p>
        <p className="center">ตำแหน่ง..{employee.position}...</p>
        <p>&nbsp;</p>
        <p className="right">{dotted(53)}</p>
        <p className="right">({sig?.controller.name ?? ""})</p>
        <p className="right">ตำแหน่ง...{sig?.controller.position ?? ""}....</p>
        <p className="doc-controller-label">ผู้รับรอง</p>
        <p className="right">หัวหน้าหน่วยบริการ/หัวหน้าฝ่าย/ตึก/หัวหน้าหน่วยงาน</p>
      </div>

      <div className="doc-paper doc-paper--portrait">
        <div className="doc-page-label">หน้า 2 • ใบสำคัญรับเงิน</div>
        <p className="doc-title doc-title--receipt">ใบสำคัญรับเงิน</p>
        <p>&nbsp;</p>
        <p className="right">ที่{dotted(10)}{data.settings.hospitalName}{dotted(11)}</p>
        <p className="right">
          วันที่{dotted(6)}{endDay}{dotted(5)}เดือน{dotted(7)}{monthName}{dotted(8)}พ.ศ{dotted(4)}{yearThai}{dotted(6)}
        </p>
        <p>&nbsp;</p>
        <p>
          ข้าพเจ้า{dotted(5)}{name}{dotted(3)}{employee.lastName}{dotted(6)}เลขบัตรประจำตัวประชาชน{dotted(5)}{toThaiDigits(employee.idCard)}{dotted(6)}
        </p>
        <p>
          อยู่บ้านเลขที่{dotted(3)}{toThaiDigits(employee.houseNo)}{dotted(5)}หมู่ที่{dotted(5)}{toThaiDigits(employee.moo)}{dotted(4)}ตำบล{dotted(8)}{employee.tambon}{dotted(6)}อำเภอ{dotted(4)}{employee.amphoe}{dotted(8)}จังหวัด{dotted(6)}{employee.province}{dotted(14)} ได้รับเงินจาก{data.settings.hospitalName}  กระทรวงสาธารณสุข
        </p>
        <p>ดังรายการต่อไปนี้</p>
        <table className="doc-receipt-table">
          <colgroup>
            <col style={{ width: "74.2%" }} />
            <col style={{ width: "25.8%" }} />
          </colgroup>
          <thead>
            <tr>
              <th>รายการ</th>
              <th>จำนวนเงิน</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <p>ได้รับเงินค่าตอบแทนเจ้าหน้าที่ที่ปฏิบัติงานให้กับหน่วยบริการในสังกัดกระทรวงสาธารณสุขพ.ศ.๒๕๖๗</p>
                <p className="doc-receipt-month">
                  <span>ประจำเดือน......{monthName}.......พ.ศ......{yearThai}..........</span>
                  <span>เป็นเงิน</span>
                </p>
                <div className="doc-receipt-space" />
              </td>
              <td className="center">{formatAmountDoc(amount)}</td>
            </tr>
            <tr>
              <td className="center"><strong>รวมเงิน</strong></td>
              <td className="center">{formatAmountDoc(amount)}</td>
            </tr>
          </tbody>
        </table>
        <p>&nbsp;</p>
        <p>จำนวนเงิน  ({dotted(9)}-{thaiBahtText(amount)}-{dotted(13)})</p>
        <p className="doc-indent">(ตัวอักษร)</p>
        <p>&nbsp;</p>
        <p className="right">(ลงชื่อ){dotted(52)}ผู้รับเงิน</p>
        <p className="doc-receipt-sign-name">({name}  {employee.lastName})</p>
        <p>&nbsp;</p>
        <p>&nbsp;</p>
        <p>&nbsp;</p>
        <p className="right">(ลงชื่อ){dotted(52)}ผู้จ่ายเงิน</p>
        <p className="doc-receipt-sign-name">({sig?.payer.name ?? ""})</p>
        <p className="doc-receipt-sign-name">{sig?.payer.position ?? ""}</p>
      </div>
    </>
  );
}

export function DocumentPreviewModal({ request, data, onClose }: DocumentPreviewModalProps) {
  const [tab, setTab] = useState<"cover" | "request">("cover");

  useEffect(() => {
    if (request) setTab(request.kind);
  }, [request]);

  const info = request ? monthInfoFromKey(request.monthKey) : null;
  const year = request ? data.years.find((item) => item.year === request.yearBE) : undefined;
  const employee = useMemo(() => {
    if (!request) return undefined;
    if (request.employeeId) {
      return data.employees.find((item) => item.id === request.employeeId);
    }
    return activeEmployees(data, request.monthKey)[0];
  }, [request, data]);

  if (!request || !info) return null;

  return (
    <Modal
      open={Boolean(request)}
      title="ตัวอย่างเอกสาร"
      subtitle={`${info.fullLabel} • ปีงบประมาณ ${request.yearBE}${employee ? ` • ${employee.firstName} ${employee.lastName}` : ""}`}
      onClose={onClose}
      size="preview"
      footer={
        <Button variant="ghost" onClick={onClose}>
          ปิดตัวอย่าง
        </Button>
      }
    >
      <div className="preview-tabs" role="tablist" aria-label="เลือกประเภทเอกสารตัวอย่าง">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "cover"}
          className={`preview-tab ${tab === "cover" ? "is-active" : ""}`}
          onClick={() => setTab("cover")}
        >
          <FileSpreadsheet size={17} />
          ใบปะหน้า ฉ.11 (.xlsx)
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "request"}
          className={`preview-tab ${tab === "request" ? "is-active" : ""}`}
          onClick={() => setTab("request")}
        >
          <FileText size={17} />
          ใบขอรับเงิน (.docx)
        </button>
        <span className="preview-tabs__hint">
          <Eye size={14} /> ตัวอย่างจากข้อมูลจริง — ไฟล์ส่งออกจะเหมือนต้นแบบ
        </span>
      </div>

      <div className="preview-stage">
        {tab === "cover" ? (
          <CoverPreview
            data={data}
            yearBE={request.yearBE}
            monthKey={request.monthKey}
            employeeIds={request.employeeIds}
          />
        ) : employee ? (
          <RequestPreview
            data={data}
            yearBE={request.yearBE}
            monthKey={request.monthKey}
            employee={employee}
          />
        ) : (
          <div className="preview-empty">ไม่มีบุคลากรสำหรับแสดงตัวอย่าง</div>
        )}
      </div>
    </Modal>
  );
}

export type DayCode = "/" | "0.5" | "ก" | "พ" | "ป" | "ห" | "ล";

export type DayMap = Record<string, DayCode>;

export interface RatePeriod {
  id: string;
  /** เดือนที่เริ่มมีผล ในรูปแบบ YYYY-MM (ค.ศ.) */
  from: string;
  amount: number;
}

/** ประวัติสถานที่ปฏิบัติงานเดิมก่อนย้ายมาที่หน่วยบริการปัจจุบัน */
export interface WorkHistoryPeriod {
  id: string;
  /** สถานที่ปฏิบัติงานเดิม เช่น หน่วยบริการเดิม */
  workArea: string;
  /** จังหวัด เช่น ลพบุรี */
  province: string;
  /** ระดับพื้นที่/กลุ่มงานย่อย เช่น พื้นที่ปกติ ๓ */
  areaLevel: string;
  /** วันที่เริ่มปฏิบัติงานที่สถานที่เดิม YYYY-MM-DD (ค.ศ.) */
  startDate: string;
  /** วันที่สิ้นสุดการปฏิบัติงานที่สถานที่เดิม YYYY-MM-DD (ค.ศ.) */
  endDate: string;
}

export interface Employee {
  id: string;
  prefix: string;
  firstName: string;
  lastName: string;
  position: string;
  group: string;
  /** ประเภทบุคลากร/กลุ่มที่แสดงเป็นหัวข้อกลุ่มในใบปะหน้า ฉ.11 เช่น ข้าราชการ, พนักงานกระทรวงสาธารณสุข */
  personnelGroup?: string;
  idCard: string;
  houseNo: string;
  moo: string;
  tambon: string;
  amphoe: string;
  province: string;
  /** วันที่เริ่มปฏิบัติงานที่หน่วยบริการปัจจุบัน รูปแบบ YYYY-MM-DD (ค.ศ.) */
  startDate: string;
  /**
   * ประวัติสถานที่ปฏิบัติงานเดิม (ก่อนย้ายมาที่หน่วยบริการปัจจุบัน) เรียงจากเก่าไปใหม่
   * ใช้แสดงในข้อ ๒, ๓, ... ของใบขอรับเงิน และนับอายุงานรวมต่อเนื่องให้อัตโนมัติ
   */
  workHistories?: WorkHistoryPeriod[];
  /** เดือนที่เริ่มแสดงในระบบ YYYY-MM (ค.ศ.) */
  activeFrom: string;
  /** เดือนสุดท้ายที่แสดงในระบบ YYYY-MM (ค.ศ.) — ไม่ระบุคือยังปฏิบัติงานอยู่ */
  activeTo?: string;
  areaLevel: string;
  category: string;
  rates: RatePeriod[];
  color?: string;
  /**
   * รูปโปรไฟล์ (data URL ที่แนบในโปรแกรม)
   * - ไม่ระบุ = ลองใช้รูปในโฟลเดอร์ `รูป` ตามชื่อก่อน หากไม่มีจึงแสดงตัวอักษรย่อ
   * - "" = ผู้ใช้ลบรูปออกแล้ว ให้แสดงตัวอักษรย่อ
   */
  photo?: string;
}

export interface DirectorSignatory {
  name: string;
  line1: string;
  line2: string;
}

export interface Signatories {
  director: DirectorSignatory;
  controller: {
    name: string;
    position: string;
  };
  payer: {
    name: string;
    position: string;
  };
}

export interface MonthData {
  /** รายชื่อบุคลากรที่เลือกให้อยู่ในใบปะหน้า/ใบขอรับเงินของเดือนนี้ (ไม่ระบุ = ทุกคนที่ปฏิบัติงานในเดือนนั้น) */
  includedEmployeeIds?: string[];
  /** employeeId -> { "1": "/", "2": "0.5", ... } */
  attendance: Record<string, DayMap>;
  /** employeeId -> จำนวนเงินที่กำหนดเองเฉพาะเดือนนี้ */
  overrides?: Record<string, number>;
  /** วันที่เป็นวันหยุดพิเศษของเดือนนี้ (เลขวันที่ 1–31) — แสดงเป็นแถบสีเทาจุด ๆ */
  specialHolidays?: number[];
  /** ค่าตอบแทนของเดือนนี้จ่ายแล้วหรือยัง */
  paid?: boolean;
  /** วันที่บันทึกว่าจ่ายแล้ว รูปแบบ YYYY-MM-DD (ค.ศ.) */
  paidDate?: string;
}

export interface FiscalYear {
  /** ปีงบประมาณ พ.ศ. เช่น 2569 */
  year: number;
  signatories: Signatories;
  /** key = YYYY-MM (ค.ศ.) ของเดือนนั้น ๆ */
  months: Record<string, MonthData>;
}

export interface OrgSettings {
  hospitalName: string;
  province: string;
  healthOffice: string;
  workArea: string;
}

export interface AppData {
  /** รุ่นโครงสร้างข้อมูล: 2 = ค่าเริ่มต้น "เลือกทุกคน" (ไม่มีรายชื่อเลือกค้างจากตัวอย่างเดิม) */
  version: 2;
  settings: OrgSettings;
  employees: Employee[];
  years: FiscalYear[];
}

export interface SalaryCategory {
  id: string;
  label: string;
  tiers: Array<{ label: string; amount: number }>;
}

export const SALARY_CATEGORIES: SalaryCategory[] = [
  {
    id: "doctor",
    label: "สายงานแพทย์ / ทันตแพทย์",
    tiers: [
      { label: "ปีที่ 1–3", amount: 10000 },
      { label: "ปีที่ 4–10", amount: 30000 },
      { label: "ปีที่ 10 ขึ้นไป", amount: 40000 },
    ],
  },
  {
    id: "pharmacist",
    label: "สายงานเภสัชกร",
    tiers: [
      { label: "ปีที่ 1–3", amount: 4500 },
      { label: "ปีที่ 4–10", amount: 5500 },
      { label: "ปีที่ 10 ขึ้นไป", amount: 6500 },
    ],
  },
  {
    id: "nurse",
    label: "สายงานพยาบาลวิชาชีพ",
    tiers: [
      { label: "ปีที่ 1–3", amount: 2400 },
      { label: "ปีที่ 4–10", amount: 3000 },
      { label: "ปีที่ 10 ขึ้นไป", amount: 3200 },
    ],
  },
  {
    id: "multidisciplinary",
    label: "สายงานสหสาขาวิชาชีพ",
    tiers: [
      { label: "ปีที่ 1–3", amount: 2200 },
      { label: "ปีที่ 4–10", amount: 2800 },
      { label: "ปีที่ 10 ขึ้นไป", amount: 3000 },
    ],
  },
  {
    id: "bachelor",
    label: "สายงานระดับปริญญาตรี",
    tiers: [
      { label: "ปีที่ 1–3", amount: 1700 },
      { label: "ปีที่ 4–10", amount: 2300 },
      { label: "ปีที่ 10 ขึ้นไป", amount: 2500 },
    ],
  },
  {
    id: "vocational",
    label: "สายงานระดับต่ำกว่าปริญญาตรี",
    tiers: [
      { label: "ปีที่ 1–3", amount: 1000 },
      { label: "ปีที่ 4–10", amount: 1200 },
      { label: "ปีที่ 10 ขึ้นไป", amount: 1500 },
    ],
  },
  {
    id: "custom",
    label: "กำหนดอัตราเอง",
    tiers: [],
  },
];

export interface DayCodeMeta {
  code: DayCode;
  label: string;
  shortLabel: string;
  weight: number;
  tone: "work" | "half" | "personal" | "off" | "leave" | "holiday";
  description: string;
}

export const DAY_CODES: DayCodeMeta[] = [
  {
    code: "/",
    label: "ปฏิบัติงาน",
    shortLabel: "เต็มวัน",
    weight: 1,
    tone: "work",
    description: "นับเป็น 1 วัน",
  },
  {
    code: "0.5",
    label: "ครึ่งวัน",
    shortLabel: "0.5 วัน",
    weight: 0.5,
    tone: "half",
    description: "นับเป็น 0.5 วัน",
  },
  {
    code: "ก",
    label: "ลากิจ",
    shortLabel: "ลากิจ",
    weight: 0,
    tone: "personal",
    description: "ลากิจ — ไม่นับรวมจำนวนวัน",
  },
  {
    code: "พ",
    label: "ลาพักผ่อน",
    shortLabel: "ลาพักผ่อน",
    weight: 0,
    tone: "off",
    description: "ลาพักผ่อน — ไม่นับรวมจำนวนวัน",
  },
  {
    code: "ป",
    label: "ลาป่วย",
    shortLabel: "ลาป่วย",
    weight: 0,
    tone: "leave",
    description: "ลาป่วย — ไม่นับรวมจำนวนวัน",
  },
  {
    code: "ห",
    label: "วันหยุดพิเศษ (แบบเดิม)",
    shortLabel: "วันหยุดพิเศษ",
    weight: 0,
    tone: "holiday",
    description: "ข้อมูลเดิม — ปัจจุบันใช้วันที่เป็นวันหยุดพิเศษของเดือนแทน",
  },
  {
    code: "ล",
    label: "ลา (ข้อมูลเดิม)",
    shortLabel: "ไม่นับวัน",
    weight: 0,
    tone: "leave",
    description: "ลา — แสดงในตาราง แต่ไม่นับรวมจำนวนวัน",
  },
];

export const DAY_CODE_MAP: Record<DayCode, DayCodeMeta> = Object.fromEntries(
  DAY_CODES.map((item) => [item.code, item]),
) as Record<DayCode, DayCodeMeta>;

export const PREFIX_OPTIONS = ["นางสาว", "นาง", "นาย", "ดร.", "น.ส."];

/** ตัวเลือกแนะนำสำหรับกลุ่มบุคลากรในใบปะหน้า ฉ.11 (พิมพ์ค่าอื่นเองได้) */
export const PERSONNEL_GROUP_OPTIONS = [
  "ข้าราชการ",
  "พนักงานกระทรวงสาธารณสุข",
  "พนักงานราชการ",
  "ลูกจ้างประจำ",
  "ลูกจ้างชั่วคราว",
  "พนักงานจ้างเหมาบริการ",
  "พนักงานอัตราจ้าง",
];

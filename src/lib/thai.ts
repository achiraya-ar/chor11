export const THAI_MONTHS = [
  "มกราคม",
  "กุมภาพันธ์",
  "มีนาคม",
  "เมษายน",
  "พฤษภาคม",
  "มิถุนายน",
  "กรกฎาคม",
  "สิงหาคม",
  "กันยายน",
  "ตุลาคม",
  "พฤศจิกายน",
  "ธันวาคม",
];

export const THAI_MONTHS_SHORT = [
  "ม.ค.",
  "ก.พ.",
  "มี.ค.",
  "เม.ย.",
  "พ.ค.",
  "มิ.ย.",
  "ก.ค.",
  "ส.ค.",
  "ก.ย.",
  "ต.ค.",
  "พ.ย.",
  "ธ.ค.",
];

/** ชื่อเดือนแบบไม่มีจุด ใช้เป็นชื่อชีตและชื่อไฟล์ เช่น ตค 67 */
export const THAI_MONTHS_SHEET = [
  "มค",
  "กพ",
  "มีค",
  "เมย",
  "พค",
  "มิย",
  "กค",
  "สค",
  "กย",
  "ตค",
  "พย",
  "ธค",
];

export const THAI_WEEKDAYS_SHORT = ["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"];

const THAI_DIGITS = ["๐", "๑", "๒", "๓", "๔", "๕", "๖", "๗", "๘", "๙"];
const THAI_NUMBER_WORDS = [
  "ศูนย์",
  "หนึ่ง",
  "สอง",
  "สาม",
  "สี่",
  "ห้า",
  "หก",
  "เจ็ด",
  "แปด",
  "เก้า",
];

export function toThaiDigits(value: string | number): string {
  return String(value).replace(/[0-9]/g, (digit) => THAI_DIGITS[Number(digit)]);
}

export function fromThaiDigits(value: string): string {
  return String(value).replace(/[๐-๙]/g, (digit) => {
    const index = THAI_DIGITS.indexOf(digit);
    return index >= 0 ? String(index) : digit;
  });
}

export function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

export function parseIsoDate(iso: string): Date {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year, (month || 1) - 1, day || 1, 12, 0, 0, 0);
}

export function toIsoDate(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function todayIso(): string {
  return toIsoDate(new Date());
}

export function getDaysInMonthCE(yearCE: number, month: number): number {
  return new Date(yearCE, month, 0).getDate();
}

export function monthKeyFromParts(yearCE: number, month: number): string {
  return `${yearCE}-${pad2(month)}`;
}

export function parseMonthKey(key: string): { yearCE: number; month: number } {
  const [year, month] = key.split("-").map(Number);
  return { yearCE: year, month };
}

export function formatMonthKeyThai(monthKey: string, short = false): string {
  const { yearCE, month } = parseMonthKey(monthKey);
  const names = short ? THAI_MONTHS_SHORT : THAI_MONTHS;
  return `${names[month - 1]} ${toThaiDigits(yearCE + 543)}`;
}

export function formatThaiDateLong(iso: string): string {
  if (!iso) return "";
  const date = parseIsoDate(iso);
  return `${date.getDate()} ${THAI_MONTHS[date.getMonth()]} ${date.getFullYear() + 543}`;
}

export function formatThaiDateShort(iso: string): string {
  if (!iso) return "";
  const date = parseIsoDate(iso);
  return `${date.getDate()} ${THAI_MONTHS_SHORT[date.getMonth()]} ${date.getFullYear() + 543}`;
}

export function formatThaiDateNumeric(iso: string): string {
  if (!iso) return "";
  const date = parseIsoDate(iso);
  return `${date.getDate()}/${date.getMonth() + 1}/${date.getFullYear() + 543}`;
}

export function formatNumber(value: number, decimals = 0): string {
  if (!Number.isFinite(value)) return "0";
  const negative = value < 0;
  const fixed = Math.abs(value).toFixed(decimals);
  const [integer, fraction] = fixed.split(".");
  const withCommas = integer.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const text = fraction ? `${withCommas}.${fraction}` : withCommas;
  return `${negative ? "-" : ""}${text}`;
}

export function formatDays(value: number): string {
  if (!Number.isFinite(value)) return "0";
  return Number.isInteger(value) ? String(value) : String(Math.round(value * 100) / 100);
}

export function formatThaiNumber(value: number, decimals = 0): string {
  return toThaiDigits(formatNumber(value, decimals));
}

/** จำนวนเงินในเอกสารราชการ เช่น ๒,๘๐๐.- */
export function formatAmountDoc(amount: number): string {
  const rounded = Math.round(amount * 100) / 100;
  if (Number.isInteger(rounded)) {
    return `${toThaiDigits(formatNumber(rounded, 0))}.-`;
  }
  return toThaiDigits(formatNumber(rounded, 2));
}

function thaiGroupWords(value: number): string {
  const places = ["", "สิบ", "ร้อย", "พัน", "หมื่น", "แสน"];
  const text = String(value);
  const length = text.length;
  let out = "";
  for (let i = 0; i < length; i += 1) {
    const digit = Number(text[i]);
    const place = length - i - 1;
    if (digit === 0) continue;
    if (place === 0) {
      out += digit === 1 && length > 1 ? "เอ็ด" : THAI_NUMBER_WORDS[digit];
    } else if (place === 1) {
      if (digit === 1) out += "สิบ";
      else if (digit === 2) out += "ยี่สิบ";
      else out += `${THAI_NUMBER_WORDS[digit]}สิบ`;
    } else {
      out += `${THAI_NUMBER_WORDS[digit]}${places[place]}`;
    }
  }
  return out;
}

export function thaiNumberWords(value: number): string {
  if (!Number.isFinite(value)) return "";
  if (value === 0) return "ศูนย์";
  const integer = Math.floor(Math.abs(value));
  let remaining = integer;
  let out = "";
  const million = Math.floor(remaining / 1_000_000);
  if (million > 0) {
    out += `${million >= 1_000_000 ? thaiNumberWords(million) : thaiGroupWords(million)}ล้าน`;
    remaining %= 1_000_000;
  }
  if (remaining > 0) out += thaiGroupWords(remaining);
  return `${value < 0 ? "ลบ" : ""}${out}`;
}

export function thaiBahtText(amount: number): string {
  const negative = amount < 0;
  const absolute = Math.abs(amount);
  let baht = Math.floor(absolute + 1e-9);
  let satang = Math.round((absolute - baht) * 100);
  if (satang === 100) {
    baht += 1;
    satang = 0;
  }
  let text = `${thaiNumberWords(baht)}บาท`;
  text += satang === 0 ? "ถ้วน" : `${thaiNumberWords(satang)}สตางค์`;
  return negative ? `ลบ${text}` : text;
}

export function initials(firstName: string, lastName: string): string {
  const a = Array.from(firstName.trim())[0] ?? "";
  const b = Array.from(lastName.trim())[0] ?? "";
  return `${a}${b}` || "?";
}

export function fullName(employee: {
  prefix: string;
  firstName: string;
  lastName: string;
}): string {
  return `${employee.prefix}${employee.firstName} ${employee.lastName}`.trim();
}

export function shortName(employee: { firstName: string; lastName: string }): string {
  return `${employee.firstName} ${employee.lastName}`.trim();
}

export function safeFileName(name: string): string {
  return name
    .replace(/[\\/:*?"<>|]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

export function digitsOnly(value: string): string {
  return fromThaiDigits(value).replace(/\D/g, "");
}

export function isValidIdCard(value: string): boolean {
  return digitsOnly(value).length === 13;
}

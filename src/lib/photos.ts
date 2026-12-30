import type { Employee } from "../types";

/**
 * รูปโปรไฟล์ของบุคลากร
 * - รูปที่มีอยู่ในโฟลเดอร์ `รูป` ด้านนอกสุดของโปรเจกต์ จะถูกโหลดมาใช้ทันที
 *   โดยจับคู่จากชื่อไฟล์ เช่น `กานดา.jpg` → ชื่อบุคลากร "กานดา"
 * - รูปที่แนบใหม่จะถูกย่อขนาดและเก็บเป็น data URL ไว้ในข้อมูลของบุคลากร (บันทึกลงเครื่อง)
 * - หากไม่มีรูปทั้งสองแบบ จะคืนค่า null เพื่อให้แสดงตัวอักษรย่อแทน
 */

const folderModules = import.meta.glob(
  "../../รูป/*.{jpg,jpeg,png,webp,gif,JPG,JPEG,PNG,WEBP,GIF}",
  { eager: true, query: "?url", import: "default" },
) as Record<string, string>;

function normalizeName(value: string): string {
  return value.trim().normalize("NFC").toLowerCase();
}

function decodePathPart(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

const folderPhotos = new Map<string, string>();
for (const [path, url] of Object.entries(folderModules)) {
  const rawFile = path.split("/").pop() ?? "";
  const file = decodePathPart(rawFile);
  const base = file.replace(/\.[^.]+$/, "");
  if (base) folderPhotos.set(normalizeName(base), url);
}

type PhotoEmployee = Pick<Employee, "firstName" | "lastName" | "photo"> & {
  prefix?: string;
};

/** รูปจากโฟลเดอร์ `รูป` (ถ้ามี) โดยดูจากชื่อบุคลากร */
export function folderPhotoFor(employee: PhotoEmployee): string | null {
  const first = employee.firstName.trim();
  if (!first) return null;
  const prefix = employee.prefix?.trim() ?? "";
  const last = employee.lastName.trim();
  const candidates = [
    first,
    `${prefix}${first}`,
    last ? `${first} ${last}` : "",
    last ? `${prefix}${first} ${last}` : "",
    last ? `${prefix}${first}${last}` : "",
  ];
  for (const candidate of candidates) {
    if (!candidate) continue;
    const hit = folderPhotos.get(normalizeName(candidate));
    if (hit) return hit;
  }
  return null;
}

/**
 * รูปที่จะแสดงของบุคลากร
 * - `photo` เป็น data URL/URL → ใช้รูปนั้น
 * - `photo` เป็น "" → ผู้ใช้ลบรูปออกแล้ว → แสดงตัวอักษรย่อ
 * - ไม่มี `photo` → ลองหารูปในโฟลเดอร์ `รูป` ก่อน แล้วจึงแสดงตัวอักษรย่อ
 */
export function resolveEmployeePhoto(employee: PhotoEmployee): string | null {
  if (typeof employee.photo === "string") {
    const trimmed = employee.photo.trim();
    return trimmed ? trimmed : null;
  }
  return folderPhotoFor(employee);
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("โหลดรูปภาพไม่สำเร็จ"));
    image.src = src;
  });
}

/** ย่อรูปที่แนบให้มีด้านยาวสุดไม่เกิน maxSize แล้วเก็บเป็น JPEG data URL */
export async function fileToCompressedDataUrl(
  file: File,
  maxSize = 480,
  quality = 0.82,
): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await loadImage(objectUrl);
    const width = image.naturalWidth || image.width;
    const height = image.naturalHeight || image.height;
    if (!width || !height) throw new Error("ไม่พบขนาดรูปภาพ");
    const scale = Math.min(1, maxSize / Math.max(width, height));
    const targetWidth = Math.max(1, Math.round(width * scale));
    const targetHeight = Math.max(1, Math.round(height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("ไม่สามารถประมวลผลรูปภาพได้");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, targetWidth, targetHeight);
    context.drawImage(image, 0, 0, targetWidth, targetHeight);
    return canvas.toDataURL("image/jpeg", quality);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

import JSZip from "jszip";
import { safeFileName } from "../thai";

export function isTauri(): boolean {
  return (
    typeof window !== "undefined" &&
    ("__TAURI_INTERNALS__" in window || "__TAURI__" in window)
  );
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? "");
      const comma = result.indexOf(",");
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(reader.error ?? new Error("อ่านไฟล์ไม่สำเร็จ"));
    reader.readAsDataURL(blob);
  });
}

async function blobToBytes(blob: Blob): Promise<Uint8Array> {
  return new Uint8Array(await blob.arrayBuffer());
}

const textEncoder = new TextEncoder();

function packFiles(files: Array<{ filename: string; bytes: Uint8Array }>): Uint8Array {
  let total = 4;
  const entries = files.map((file) => {
    const name = textEncoder.encode(file.filename);
    total += 4 + name.length + 4 + file.bytes.length;
    return { name, bytes: file.bytes };
  });
  const payload = new Uint8Array(total);
  const view = new DataView(payload.buffer);
  let offset = 0;
  view.setUint32(offset, entries.length, true);
  offset += 4;
  for (const entry of entries) {
    view.setUint32(offset, entry.name.length, true);
    offset += 4;
    payload.set(entry.name, offset);
    offset += entry.name.length;
    view.setUint32(offset, entry.bytes.length, true);
    offset += 4;
    payload.set(entry.bytes, offset);
    offset += entry.bytes.length;
  }
  return payload;
}

export function downloadInBrowser(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = safeFileName(filename);
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function saveBlob(blob: Blob, filename: string): Promise<boolean> {
  if (isTauri()) {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const savedPath = await invoke<string | null>(
        "save_export_raw",
        await blobToBytes(blob),
        { headers: { "x-file-name": encodeURIComponent(filename) } },
      );
      return Boolean(savedPath);
    } catch (error) {
      console.warn("Raw save failed, falling back to base64 IPC", error);
      const { invoke } = await import("@tauri-apps/api/core");
      const savedPath = await invoke<string | null>("save_export", {
        defaultName: filename,
        base64Data: await blobToBase64(blob),
      });
      return Boolean(savedPath);
    }
  }
  downloadInBrowser(blob, filename);
  return true;
}

export async function saveFilesToFolder(
  files: Array<{ blob: Blob; filename: string }>,
  folderName: string,
): Promise<string | null> {
  if (isTauri()) {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const entries = await Promise.all(
        files.map(async (file) => ({
          filename: file.filename,
          bytes: await blobToBytes(file.blob),
        })),
      );
      return await invoke<string | null>(
        "save_export_folder_raw",
        packFiles(entries),
        { headers: { "x-folder-name": encodeURIComponent(folderName) } },
      );
    } catch (error) {
      console.warn("Raw folder save failed, falling back to base64 IPC", error);
      const { invoke } = await import("@tauri-apps/api/core");
      const payload = await Promise.all(
        files.map(async (file) => ({
          name: file.filename,
          base64Data: await blobToBase64(file.blob),
        })),
      );
      return await invoke<string | null>("save_export_folder", {
        folderName,
        files: payload,
      });
    }
  }
  const zip = new JSZip();
  for (const file of files) {
    zip.file(safeFileName(file.filename), file.blob);
  }
  const blob = await zip.generateAsync({ type: "blob", compression: "DEFLATE" });
  downloadInBrowser(blob, `${safeFileName(folderName)}.zip`);
  return `${folderName}.zip`;
}

export interface SaveResult {
  saved: boolean;
  message: string;
  path?: string;
}

/**
 * บันทึกไฟล์ที่สร้างแล้ว
 * - 1 ไฟล์: เปิดหน้าต่างบันทึกไฟล์ (เดสก์ท็อป) หรือดาวน์โหลด (เว็บ)
 * - หลายไฟล์: เดสก์ท็อปเลือกโฟลเดอร์แล้วแยกไฟล์ให้ / เว็บดาวน์โหลดเป็น ZIP
 */
export async function saveExportFiles(
  files: Array<{ blob: Blob; filename: string }>,
  folderName: string,
): Promise<SaveResult> {
  if (files.length === 0) {
    return { saved: false, message: "ไม่มีไฟล์ที่ต้องบันทึก" };
  }
  if (files.length === 1) {
    const saved = await saveBlob(files[0].blob, files[0].filename);
    return saved
      ? { saved: true, message: `บันทึกไฟล์ ${files[0].filename} แล้ว` }
      : { saved: false, message: "ยกเลิกการบันทึกไฟล์" };
  }
  const result = await saveFilesToFolder(files, folderName);
  if (!result) return { saved: false, message: "ยกเลิกการบันทึกไฟล์" };
  if (isTauri()) {
    return {
      saved: true,
      message: `บันทึก ${files.length} ไฟล์ลงโฟลเดอร์ “${folderName}” แล้ว`,
      path: result,
    };
  }
  return {
    saved: true,
    message: `ดาวน์โหลด ${files.length} ไฟล์เป็น ${result} แล้ว`,
    path: result,
  };
}

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Building2,
  CalendarRange,
  Database,
  Download,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
  UserCheck,
} from "lucide-react";
import { useStore } from "../lib/store";
import type { AppData, FiscalYear, Signatories } from "../types";
import { emptySignatories, fiscalYearLabel } from "../lib/fiscal";
import { Button, ConfirmDialog, Field, Modal, useToast } from "../components/ui";
import { saveBlob } from "../lib/export/save";

function cloneSignatories(signatories: Signatories): Signatories {
  return JSON.parse(JSON.stringify(signatories)) as Signatories;
}

function isValidBackup(value: unknown): value is AppData {
  if (!value || typeof value !== "object") return false;
  const data = value as Partial<AppData>;
  return (
    ((data.version as number) === 1 || data.version === 2) &&
    !!data.settings &&
    typeof data.settings.hospitalName === "string" &&
    Array.isArray(data.employees) &&
    Array.isArray(data.years) &&
    data.years.every(
      (year) =>
        year &&
        typeof year.year === "number" &&
        !!year.signatories &&
        typeof year.months === "object",
    )
  );
}

export function SettingsScreen() {
  const {
    data,
    updateSettings,
    updateSignatories,
    addFiscalYear,
    deleteFiscalYear,
    replaceData,
    resetSample,
    clearAll,
  } = useStore();
  const { pushToast } = useToast();

  const sortedYears = useMemo(
    () => [...data.years].sort((a, b) => a.year - b.year),
    [data.years],
  );
  const latestYear = sortedYears[sortedYears.length - 1]?.year ?? 2569;
  const [selectedYear, setSelectedYear] = useState<number>(latestYear);

  useEffect(() => {
    if (!sortedYears.some((year) => year.year === selectedYear)) {
      setSelectedYear(latestYear);
    }
  }, [sortedYears, latestYear, selectedYear]);

  const yearRecord = data.years.find((year) => year.year === selectedYear);
  const signatories = yearRecord?.signatories ?? emptySignatories();

  const [addYearOpen, setAddYearOpen] = useState(false);
  const [newYearValue, setNewYearValue] = useState("");
  const [addYearError, setAddYearError] = useState("");
  const [deleteYearTarget, setDeleteYearTarget] = useState<FiscalYear | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [pendingImport, setPendingImport] = useState<AppData | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const updateSignatory = (
    section: keyof Signatories,
    field: string,
    value: string,
  ) => {
    if (!yearRecord) return;
    const next = cloneSignatories(signatories) as unknown as Record<
      string,
      Record<string, string>
    >;
    next[section][field] = value;
    updateSignatories(selectedYear, next as unknown as Signatories);
  };

  const openAddYear = () => {
    const nextYear = (sortedYears[sortedYears.length - 1]?.year ?? 2569) + 1;
    setNewYearValue(String(nextYear));
    setAddYearError("");
    setAddYearOpen(true);
  };

  const handleAddYear = () => {
    const yearBE = Number(newYearValue);
    if (!Number.isInteger(yearBE) || yearBE < 2500 || yearBE > 2700) {
      setAddYearError("กรุณากรอกปีงบประมาณเป็นตัวเลข 4 หลัก เช่น 2570");
      return;
    }
    if (data.years.some((year) => year.year === yearBE)) {
      setAddYearError(`มีปีงบประมาณ ${yearBE} อยู่ในระบบแล้ว`);
      return;
    }
    const source = yearRecord ?? sortedYears[sortedYears.length - 1];
    const copied = source ? cloneSignatories(source.signatories) : emptySignatories();
    addFiscalYear(yearBE, copied);
    setSelectedYear(yearBE);
    setAddYearOpen(false);
    pushToast(`เพิ่มปีงบประมาณ ${yearBE} แล้ว (คัดลอกผู้ลงนามจากปีงบ ${source?.year ?? "-"})`);
  };

  const handleBackup = async () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: "application/json",
    });
    const now = new Date();
    const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
    const saved = await saveBlob(blob, `Chor11-backup-${stamp}.json`);
    pushToast(saved ? "สำรองข้อมูลเป็นไฟล์ JSON แล้ว" : "ยกเลิกการสำรองข้อมูล", saved ? "success" : "info");
  };

  const handleImportFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!isValidBackup(parsed)) {
        pushToast("ไฟล์สำรองไม่ถูกต้องหรือไม่ใช่ไฟล์ของ Chor11", "error");
        return;
      }
      setPendingImport(parsed);
    } catch (error) {
      console.error(error);
      pushToast("อ่านไฟล์สำรองไม่สำเร็จ", "error");
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  return (
    <div className="page page--settings">
      <div className="page-heading">
        <div>
          <h1>ตั้งค่า</h1>
          <p className="page-heading__sub">
            ข้อมูลหน่วยงาน ผู้ลงนาม และการสำรองข้อมูล
          </p>
        </div>
      </div>

      <div className="settings-grid">
        <div className="settings-column">
          <section className="card settings-card">
            <div className="settings-card__head">
              <span className="settings-card__icon">
                <Building2 size={20} />
              </span>
              <div>
                <h2>ข้อมูลหน่วยบริการ</h2>
              </div>
            </div>
            <div className="form-grid form-grid--2">
              <Field label="ชื่อโรงพยาบาล" required>
                <input
                  className="input"
                  value={data.settings.hospitalName}
                  onChange={(event) => updateSettings({ hospitalName: event.target.value })}
                  placeholder="เช่น โรงพยาบาลสระโบสถ์"
                />
              </Field>
              <Field label="สำนักงานสาธารณสุขจังหวัด" required>
                <input
                  className="input"
                  value={data.settings.healthOffice}
                  onChange={(event) => updateSettings({ healthOffice: event.target.value })}
                  placeholder="เช่น สำนักงานสาธารณสุขจังหวัดลพบุรี"
                />
              </Field>
              <Field label="จังหวัด" required>
                <input
                  className="input"
                  value={data.settings.province}
                  onChange={(event) => updateSettings({ province: event.target.value })}
                  placeholder="เช่น ลพบุรี"
                />
              </Field>
              <Field label="พื้นที่ปฏิบัติงาน">
                <input
                  className="input"
                  value={data.settings.workArea}
                  onChange={(event) => updateSettings({ workArea: event.target.value })}
                  placeholder="เช่น สระโบสถ์"
                />
              </Field>
            </div>
            <div className="org-preview">
              <span>ตัวอย่างหัวเอกสาร</span>
              <strong>
                {data.settings.hospitalName || "ชื่อโรงพยาบาล"}{" "}
                {data.settings.healthOffice || "สำนักงานสาธารณสุขจังหวัด"}
              </strong>
            </div>
          </section>

          <section className="card settings-card">
            <div className="settings-card__head settings-card__head--wrap">
              <div className="settings-card__head-left">
                <span className="settings-card__icon settings-card__icon--gold">
                  <UserCheck size={20} />
                </span>
                <div>
                  <h2>ผู้ลงนาม</h2>
                  <p>
                    ปีงบประมาณ {selectedYear} ({fiscalYearLabel(selectedYear)})
                  </p>
                </div>
              </div>
              <div className="year-switcher year-switcher--compact" role="tablist" aria-label="เลือกปีงบประมาณสำหรับผู้ลงนาม">
                {sortedYears.map((year) => (
                  <button
                    key={year.year}
                    type="button"
                    role="tab"
                    aria-selected={year.year === selectedYear}
                    className={`year-pill ${year.year === selectedYear ? "is-active" : ""}`}
                    onClick={() => setSelectedYear(year.year)}
                  >
                    {year.year}
                  </button>
                ))}
              </div>
            </div>

            <div className="signatory-block">
              <div className="signatory-block__title">
                <span className="signatory-step">1</span>
                <div>
                  <h3>ผู้อำนวยการ / ผู้บริหาร</h3>
                </div>
              </div>
              <div className="form-grid form-grid--2">
                <Field label="ชื่อ – นามสกุล" className="span-2">
                  <input
                    className="input"
                    value={signatories.director.name}
                    onChange={(event) => updateSignatory("director", "name", event.target.value)}
                    placeholder="เช่น นายวิชัย พัฒนา"
                  />
                </Field>
                <Field label="ตำแหน่ง (บรรทัด 1)">
                  <input
                    className="input"
                    value={signatories.director.line1}
                    onChange={(event) => updateSignatory("director", "line1", event.target.value)}
                    placeholder="เช่น นายแพทย์ชำนาญการ รักษาการในตำแหน่ง"
                  />
                </Field>
                <Field label="ตำแหน่ง (บรรทัด 2)">
                  <input
                    className="input"
                    value={signatories.director.line2}
                    onChange={(event) => updateSignatory("director", "line2", event.target.value)}
                    placeholder="เช่น ผู้อำนวยการโรงพยาบาล..."
                  />
                </Field>
              </div>
            </div>

            <div className="signatory-block">
              <div className="signatory-block__title">
                <span className="signatory-step">2</span>
                <div>
                  <h3>หัวหน้าผู้ควบคุม</h3>
                </div>
              </div>
              <div className="form-grid form-grid--2">
                <Field label="ชื่อ – นามสกุล">
                  <input
                    className="input"
                    value={signatories.controller.name}
                    onChange={(event) => updateSignatory("controller", "name", event.target.value)}
                    placeholder="เช่น นางสาวกานดา แสนดี"
                  />
                </Field>
                <Field label="ตำแหน่ง">
                  <input
                    className="input"
                    value={signatories.controller.position}
                    onChange={(event) =>
                      updateSignatory("controller", "position", event.target.value)
                    }
                    placeholder="เช่น แพทย์แผนไทยปฏิบัติการ"
                  />
                </Field>
              </div>
            </div>

            <div className="signatory-block">
              <div className="signatory-block__title">
                <span className="signatory-step">3</span>
                <div>
                  <h3>ผู้จ่ายเงิน</h3>
                </div>
              </div>
              <div className="form-grid form-grid--2">
                <Field label="ชื่อ – นามสกุล">
                  <input
                    className="input"
                    value={signatories.payer.name}
                    onChange={(event) => updateSignatory("payer", "name", event.target.value)}
                    placeholder="เช่น นางสาววิภา สุขใจ"
                  />
                </Field>
                <Field label="ตำแหน่ง">
                  <input
                    className="input"
                    value={signatories.payer.position}
                    onChange={(event) => updateSignatory("payer", "position", event.target.value)}
                    placeholder="เช่น เจ้าพนักงานการเงินและบัญชีชำนาญงาน"
                  />
                </Field>
              </div>
            </div>
          </section>
        </div>

        <div className="settings-column settings-column--side">
          <section className="card settings-card">
            <div className="settings-card__head">
              <span className="settings-card__icon settings-card__icon--violet">
                <CalendarRange size={20} />
              </span>
              <div>
                <h2>ปีงบประมาณ</h2>
              </div>
            </div>
            <div className="fiscal-year-list">
              {sortedYears.map((year) => {
                const active = year.year === selectedYear;
                return (
                  <div key={year.year} className={`fiscal-year-item ${active ? "is-active" : ""}`}>
                    <button
                      type="button"
                      className="fiscal-year-item__main"
                      onClick={() => setSelectedYear(year.year)}
                    >
                      <span className="fiscal-year-item__radio" />
                      <div>
                        <strong>ปีงบประมาณ {year.year}</strong>
                        <span>{fiscalYearLabel(year.year)}</span>
                      </div>
                    </button>
                    <button
                      type="button"
                      className="icon-btn icon-btn--ghost icon-btn--danger"
                      onClick={() => setDeleteYearTarget(year)}
                      disabled={sortedYears.length <= 1}
                      title={
                        sortedYears.length <= 1
                          ? "ต้องมีอย่างน้อย 1 ปีงบประมาณ"
                          : `ลบปีงบประมาณ ${year.year}`
                      }
                      aria-label={`ลบปีงบประมาณ ${year.year}`}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                );
              })}
            </div>
            <Button variant="soft" icon={<Plus size={17} />} onClick={openAddYear} className="full-width">
              เพิ่มปีงบประมาณใหม่
            </Button>
          </section>

          <section className="card settings-card">
            <div className="settings-card__head">
              <span className="settings-card__icon settings-card__icon--teal">
                <Database size={20} />
              </span>
              <div>
                <h2>ข้อมูลและการสำรอง</h2>
                <p>ข้อมูลเก็บในเครื่องนี้ ควรสำรองไว้เป็นระยะ</p>
              </div>
            </div>
            <div className="data-actions">
              <Button variant="outline" icon={<Download size={17} />} onClick={handleBackup}>
                สำรองข้อมูล (.json)
              </Button>
              <Button
                variant="outline"
                icon={<Upload size={17} />}
                onClick={() => fileInputRef.current?.click()}
              >
                นำเข้าข้อมูลสำรอง
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                className="visually-hidden"
                onChange={(event) => handleImportFile(event.target.files?.[0])}
              />
            </div>
            <div className="data-danger">
              <Button variant="ghost" icon={<RotateCcw size={16} />} onClick={() => setConfirmReset(true)}>
                คืนค่าข้อมูลตัวอย่าง 68–69
              </Button>
              <Button variant="ghost" icon={<Trash2 size={16} />} onClick={() => setConfirmClear(true)}>
                ล้างข้อมูลทั้งหมด
              </Button>
            </div>
          </section>
        </div>
      </div>

      <Modal
        open={addYearOpen}
        title="เพิ่มปีงบประมาณใหม่"
        subtitle="ตารางวันปฏิบัติงานของปีใหม่จะเริ่มต้นว่าง และคัดลอกผู้ลงนามจากปีงบปัจจุบัน"
        onClose={() => setAddYearOpen(false)}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setAddYearOpen(false)}>
              ยกเลิก
            </Button>
            <Button onClick={handleAddYear}>เพิ่มปีงบประมาณ</Button>
          </>
        }
      >
        <div className="add-year-form">
          <Field label="ปีงบประมาณ พ.ศ." error={addYearError} hint="เช่น 2570 หมายถึง ต.ค. 2569 – ก.ย. 2570">
            <input
              className="input input--lg"
              type="number"
              min={2500}
              max={2700}
              value={newYearValue}
              onChange={(event) => {
                setNewYearValue(event.target.value);
                setAddYearError("");
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") handleAddYear();
              }}
              autoFocus
            />
          </Field>
        </div>
      </Modal>

      <ConfirmDialog
        open={deleteYearTarget !== null}
        title={`ลบปีงบประมาณ ${deleteYearTarget?.year ?? ""}?`}
        message={
          <span>
            ข้อมูลวันปฏิบัติงานและผู้ลงนามทั้งหมดของปีงบประมาณ{" "}
            <strong>{deleteYearTarget?.year}</strong> จะถูกลบอย่างถาวร
          </span>
        }
        confirmLabel="ลบปีงบประมาณ"
        onConfirm={() => {
          if (!deleteYearTarget) return;
          deleteFiscalYear(deleteYearTarget.year);
          pushToast(`ลบปีงบประมาณ ${deleteYearTarget.year} แล้ว`, "info");
        }}
        onClose={() => setDeleteYearTarget(null)}
      />

      <ConfirmDialog
        open={confirmReset}
        title="คืนค่าข้อมูลตัวอย่าง 68–69?"
        message="ข้อมูลปัจจุบันทั้งหมดจะถูกแทนที่ด้วยข้อมูลตัวอย่างจากไฟล์ปีงบ 68 และ 69 (บุคลากร 4 คน และตารางวันปฏิบัติงาน)"
        confirmLabel="คืนค่าข้อมูลตัวอย่าง"
        onConfirm={() => {
          resetSample();
          pushToast("คืนค่าข้อมูลตัวอย่างปีงบ 68–69 แล้ว");
        }}
        onClose={() => setConfirmReset(false)}
      />

      <ConfirmDialog
        open={confirmClear}
        title="ล้างข้อมูลทั้งหมด?"
        message="บุคลากร ตารางวันปฏิบัติงาน และปีงบประมาณทั้งหมดจะถูกลบ เหลือเพียงปีงบประมาณว่างหนึ่งปีสำหรับเริ่มต้นใหม่"
        confirmLabel="ล้างข้อมูลทั้งหมด"
        onConfirm={() => {
          clearAll();
          pushToast("ล้างข้อมูลทั้งหมดแล้ว", "info");
        }}
        onClose={() => setConfirmClear(false)}
      />

      <ConfirmDialog
        open={pendingImport !== null}
        title="นำเข้าข้อมูลจากไฟล์สำรอง?"
        message={
          pendingImport ? (
            <span>
              ไฟล์สำรองมีบุคลากร <strong>{pendingImport.employees.length} คน</strong> และปีงบประมาณ{" "}
              <strong>{pendingImport.years.length} ปี</strong>
              <br />
              ข้อมูลปัจจุบันทั้งหมดจะถูกแทนที่ด้วยข้อมูลจากไฟล์นี้
            </span>
          ) : null
        }
        confirmLabel="นำเข้าข้อมูล"
        tone="primary"
        onConfirm={() => {
          if (!pendingImport) return;
          replaceData(pendingImport);
          setSelectedYear(
            [...pendingImport.years].sort((a, b) => a.year - b.year).slice(-1)[0]?.year ?? 2569,
          );
          pushToast("นำเข้าข้อมูลสำรองเรียบร้อยแล้ว");
        }}
        onClose={() => setPendingImport(null)}
      />
    </div>
  );
}

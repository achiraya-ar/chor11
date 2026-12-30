import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { ImagePlus, Plus, Sparkles, Trash2 } from "lucide-react";
import {
  PERSONNEL_GROUP_OPTIONS,
  PREFIX_OPTIONS,
  SALARY_CATEGORIES,
  type Employee,
} from "../types";
import { useStore } from "../lib/store";
import {
  formatThaiDateLong,
  fullName,
  isValidIdCard,
  monthKeyFromParts,
  parseIsoDate,
  parseMonthKey,
  todayIso,
} from "../lib/thai";
import { Avatar, Button, Field, Modal, useToast } from "./ui";
import { DatePickerBE, MonthYearPicker } from "./DateInputs";
import { fileToCompressedDataUrl, resolveEmployeePhoto } from "../lib/photos";

export type EmployeeInput = Omit<Employee, "id"> & { id?: string };

interface EmployeeFormModalProps {
  open: boolean;
  employee: Employee | null;
  /** คัดลอกข้อมูลจากบุคลากรคนนี้เพื่อสร้างรายการใหม่ (ยังไม่มี id) */
  copyFrom?: Employee | null;
  onClose: () => void;
  onSave: (input: EmployeeInput) => void;
}

interface RateDraft {
  id: string;
  from: string;
  amount: string;
}

interface WorkHistoryDraft {
  id: string;
  workArea: string;
  province: string;
  areaLevel: string;
  startDate: string;
  endDate: string;
}

interface Draft {
  prefix: string;
  firstName: string;
  lastName: string;
  position: string;
  group: string;
  personnelGroup: string;
  idCard: string;
  houseNo: string;
  moo: string;
  tambon: string;
  amphoe: string;
  province: string;
  startDate: string;
  activeFrom: string;
  activeToEnabled: boolean;
  activeTo: string;
  areaLevel: string;
  category: string;
  rates: RateDraft[];
  workHistories: WorkHistoryDraft[];
  color: string;
  photo?: string;
}

const COLORS = [
  "#6D28D9",
  "#D98E00",
  "#0F766E",
  "#BE185D",
  "#2563EB",
  "#B45309",
  "#475569",
];

function makeRateId() {
  return `rate-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function makeHistoryId() {
  return `work-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function suggestRates(categoryId: string, startDate: string): RateDraft[] {
  const category = SALARY_CATEGORIES.find((item) => item.id === categoryId);
  if (!category || category.tiers.length === 0) return [];
  const start = parseIsoDate(startDate);
  const offsets = [0, 3, 9];
  return category.tiers.map((tier, index) => ({
    id: makeRateId(),
    from: monthKeyFromParts(start.getFullYear() + offsets[index], start.getMonth() + 1),
    amount: String(tier.amount),
  }));
}

export function EmployeeFormModal({
  open,
  employee,
  copyFrom = null,
  onClose,
  onSave,
}: EmployeeFormModalProps) {
  const { data } = useStore();
  const { pushToast } = useToast();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const photoInputRef = useRef<HTMLInputElement>(null);

  const defaultGroup = useMemo(() => {
    const counts = new Map<string, number>();
    for (const emp of data.employees) {
      counts.set(emp.group, (counts.get(emp.group) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "กลุ่มงานแพทย์แผนไทย";
  }, [data.employees]);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    const source = employee ?? copyFrom;
    if (source) {
      setDraft({
        prefix: source.prefix,
        firstName: source.firstName,
        lastName: source.lastName,
        position: source.position,
        group: source.group,
        personnelGroup: source.personnelGroup?.trim() || source.group,
        idCard: source.idCard,
        houseNo: source.houseNo,
        moo: source.moo,
        tambon: source.tambon,
        amphoe: source.amphoe,
        province: source.province,
        startDate: source.startDate,
        activeFrom: source.activeFrom,
        activeToEnabled: Boolean(source.activeTo),
        activeTo: source.activeTo || source.activeFrom,
        areaLevel: source.areaLevel || "พื้นที่ปกติ ๓",
        category: source.category || "custom",
        rates: source.rates.map((rate) => ({
          id: employee ? rate.id : makeRateId(),
          from: rate.from,
          amount: String(rate.amount),
        })),
        workHistories: (source.workHistories ?? []).map((item) => ({
          id: employee ? item.id : makeHistoryId(),
          workArea: item.workArea,
          province: item.province,
          areaLevel: item.areaLevel,
          startDate: item.startDate,
          endDate: item.endDate,
        })),
        color: source.color || COLORS[0],
        photo: source.photo,
      });
    } else {
      const today = todayIso();
      const monthKey = today.slice(0, 7);
      const category = SALARY_CATEGORIES.find((item) => item.id === "multidisciplinary");
      setDraft({
        prefix: "นางสาว",
        firstName: "",
        lastName: "",
        position: "",
        group: defaultGroup,
        personnelGroup: "",
        idCard: "",
        houseNo: "",
        moo: "",
        tambon: "",
        amphoe: "",
        province: data.settings.province || "ลพบุรี",
        startDate: today,
        activeFrom: monthKey,
        activeToEnabled: false,
        activeTo: monthKey,
        areaLevel: "พื้นที่ปกติ ๓",
        category: "multidisciplinary",
        rates: [
          {
            id: makeRateId(),
            from: monthKey,
            amount: String(category?.tiers[0]?.amount ?? ""),
          },
        ],
        workHistories: [],
        color: COLORS[data.employees.length % COLORS.length],
        photo: undefined,
      });
    }
  }, [open, employee, copyFrom, defaultGroup, data.settings.province, data.employees.length]);

  const isCopy = !employee && Boolean(copyFrom);

  if (!draft) {
    return (
      <Modal
        open={open}
        title={isCopy ? "คัดลอกข้อมูลบุคลากร" : "เพิ่มบุคลากร"}
        onClose={onClose}
        size="lg"
        children={null}
      />
    );
  }

  const update = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((prev) => (prev ? { ...prev, [key]: value } : prev));
    setErrors((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key as string];
      return next;
    });
  };

  const handlePhotoChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      pushToast("กรุณาเลือกไฟล์รูปภาพ (jpg, png หรือ webp)", "error");
      return;
    }
    try {
      const dataUrl = await fileToCompressedDataUrl(file);
      update("photo", dataUrl);
    } catch {
      pushToast("อ่านไฟล์รูปภาพไม่สำเร็จ ลองเลือกไฟล์อื่น", "error");
    }
  };

  const updateWorkHistory = (id: string, patch: Partial<WorkHistoryDraft>) => {
    if (!draft) return;
    update(
      "workHistories",
      draft.workHistories.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
  };

  const addWorkHistory = () => {
    if (!draft) return;
    if (draft.workHistories.length >= 5) {
      pushToast("เพิ่มประวัติสถานที่ปฏิบัติงานเดิมได้สูงสุด 5 ช่วง (ใช้ข้อ ๒–๖ ส่วนข้อ ๗ เป็นสถานที่ปัจจุบัน)", "info");
      return;
    }
    update("workHistories", [
      ...draft.workHistories,
      {
        id: makeHistoryId(),
        workArea: "",
        province: draft.province || data.settings.province || "",
        areaLevel: draft.areaLevel || "พื้นที่ปกติ ๓",
        startDate: draft.startDate,
        endDate: draft.startDate,
      },
    ]);
  };

  const removeWorkHistory = (id: string) => {
    if (!draft) return;
    update(
      "workHistories",
      draft.workHistories.filter((item) => item.id !== id),
    );
  };

  const previewEmployee = {
    prefix: draft.prefix,
    firstName: draft.firstName || "?",
    lastName: draft.lastName || "",
    color: draft.color,
    photo: draft.photo,
  };
  const hasPhoto = Boolean(resolveEmployeePhoto(previewEmployee));
  const photoHint =
    draft.photo === ""
      ? "ไม่มีรูป — ระบบจะแสดงตัวอักษรย่อแทน"
      : draft.photo
        ? "รูปจะถูกเก็บไว้ในเครื่องนี้และติดไปกับข้อมูลสำรอง"
        : hasPhoto
          ? "ใช้รูปจากโฟลเดอร์ รูป (จับคู่ตามชื่อบุคลากร)"
          : "ยังไม่มีรูป — ระบบจะแสดงตัวอักษรย่อแทน (แนบภายหลังได้)";

  const category = SALARY_CATEGORIES.find((item) => item.id === draft.category);

  const handleStartDateChange = (nextDate: string) => {
    const oldStartMonth = draft.startDate.slice(0, 7);
    const nextMonth = nextDate.slice(0, 7);
    setDraft((prev) => {
      if (!prev) return prev;
      const next = { ...prev, startDate: nextDate };
      if (prev.activeFrom === oldStartMonth) {
        next.activeFrom = nextMonth;
        if (prev.rates.length === 1 && prev.rates[0].from === oldStartMonth) {
          next.rates = [{ ...prev.rates[0], from: nextMonth }];
        }
      }
      if (prev.activeToEnabled && prev.activeTo === oldStartMonth) {
        next.activeTo = nextMonth;
      }
      return next;
    });
  };

  const handleCategoryChange = (nextCategoryId: string) => {
    const nextCategory = SALARY_CATEGORIES.find((item) => item.id === nextCategoryId);
    setDraft((prev) => {
      if (!prev) return prev;
      const next = { ...prev, category: nextCategoryId };
      if (
        nextCategory &&
        nextCategory.tiers.length > 0 &&
        prev.rates.length === 1 &&
        !prev.rates[0].amount
      ) {
        next.rates = [{ ...prev.rates[0], amount: String(nextCategory.tiers[0].amount) }];
      }
      return next;
    });
  };

  const handleSuggestRates = () => {
    if (!category || category.tiers.length === 0) {
      pushToast("สายงานนี้กำหนดอัตราเอง กรุณากรอกอัตราด้วยตนเอง", "info");
      return;
    }
    const suggested = suggestRates(draft.category, draft.startDate);
    update("rates", suggested);
    pushToast("สร้างอัตราตามอายุงานให้แล้ว — ตรวจสอบและแก้ไขได้ตามต้องการ", "info");
  };

  const updateRate = (id: string, patch: Partial<RateDraft>) => {
    update(
      "rates",
      draft.rates.map((rate) => (rate.id === id ? { ...rate, ...patch } : rate)),
    );
  };

  const addRate = () => {
    const last = draft.rates[draft.rates.length - 1];
    update("rates", [
      ...draft.rates,
      { id: makeRateId(), from: last?.from || draft.activeFrom, amount: "" },
    ]);
  };

  const removeRate = (id: string) => {
    if (draft.rates.length <= 1) return;
    update(
      "rates",
      draft.rates.filter((rate) => rate.id !== id),
    );
  };

  const validate = (): boolean => {
    const next: Record<string, string> = {};
    if (!draft.firstName.trim()) next.firstName = "กรุณากรอกชื่อ";
    if (!draft.lastName.trim()) next.lastName = "กรุณากรอกนามสกุล";
    if (!draft.position.trim()) next.position = "กรุณากรอกตำแหน่ง";
    if (!draft.group.trim()) next.group = "กรุณากรอกกลุ่มงาน";
    if (!draft.personnelGroup.trim()) next.personnelGroup = "กรุณาระบุประเภทบุคลากร";
    if (!draft.idCard.trim()) next.idCard = "กรุณากรอกเลขบัตรประชาชน";
    else if (!isValidIdCard(draft.idCard)) next.idCard = "เลขบัตรประชาชนต้องมี 13 หลัก";
    if (!draft.houseNo.trim()) next.houseNo = "กรุณากรอกบ้านเลขที่";
    if (!draft.tambon.trim()) next.tambon = "กรุณากรอกตำบล";
    if (!draft.amphoe.trim()) next.amphoe = "กรุณากรอกอำเภอ";
    if (!draft.province.trim()) next.province = "กรุณากรอกจังหวัด";
    if (!draft.startDate) next.startDate = "กรุณาเลือกวันที่เริ่มปฏิบัติงาน";
    if (draft.activeToEnabled && draft.activeTo < draft.activeFrom) {
      next.activeTo = "เดือนสุดท้ายต้องไม่ก่อนเดือนที่เริ่มปฏิบัติงาน";
    }
    const histories = [...draft.workHistories].sort((a, b) =>
      a.startDate.localeCompare(b.startDate),
    );
    if (histories.length > 0) {
      for (const row of histories) {
        if (!row.workArea.trim()) {
          next.workHistories = "กรุณากรอกสถานที่ปฏิบัติงานเดิม";
          break;
        }
        if (!row.province.trim()) {
          next.workHistories = "กรุณากรอกจังหวัดของสถานที่ปฏิบัติงานเดิม";
          break;
        }
        if (!row.startDate || !row.endDate) {
          next.workHistories = "กรุณาเลือกวันที่เริ่มและวันที่สิ้นสุดของสถานที่เดิม";
          break;
        }
        if (row.endDate < row.startDate) {
          next.workHistories = "วันที่สิ้นสุดของสถานที่เดิมต้องไม่ก่อนวันที่เริ่ม";
          break;
        }
        if (draft.startDate && row.endDate >= draft.startDate) {
          next.workHistories =
            "วันที่สิ้นสุดของสถานที่เดิมต้องก่อนวันที่เริ่มปฏิบัติงานปัจจุบัน";
          break;
        }
      }
      if (!next.workHistories) {
        for (let index = 1; index < histories.length; index += 1) {
          if (histories[index].startDate <= histories[index - 1].endDate) {
            next.workHistories = "ประวัติสถานที่ปฏิบัติงานเดิมต้องไม่ทับซ้อนกัน";
            break;
          }
        }
      }
    }
    const validRates = draft.rates.filter((rate) => rate.amount.trim() !== "");
    if (validRates.length === 0) next.rates = "กรุณากำหนดอัตราค่าตอบแทนอย่างน้อย 1 ช่วง";
    for (const rate of draft.rates) {
      const amount = Number(rate.amount);
      if (rate.amount.trim() === "" || !Number.isFinite(amount) || amount <= 0) {
        next.rates = "จำนวนเงินในแต่ละช่วงต้องเป็นตัวเลขมากกว่า 0";
        break;
      }
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSave = () => {
    if (!validate()) return;
    const rateMap = new Map<string, number>();
    for (const rate of draft.rates) {
      rateMap.set(rate.from, Number(rate.amount));
    }
    const rates = [...rateMap.entries()]
      .map(([from, amount]) => ({
        id: draft.rates.find((item) => item.from === from)?.id ?? makeRateId(),
        from,
        amount,
      }))
      .sort((a, b) => a.from.localeCompare(b.from));
    const workHistories = [...draft.workHistories]
      .sort((a, b) => a.startDate.localeCompare(b.startDate))
      .map((item) => ({
        id: item.id || makeHistoryId(),
        workArea: item.workArea.trim(),
        province: item.province.trim(),
        areaLevel: item.areaLevel.trim() || "พื้นที่ปกติ ๓",
        startDate: item.startDate,
        endDate: item.endDate,
      }));

    onSave({
      id: employee?.id,
      prefix: draft.prefix,
      firstName: draft.firstName.trim(),
      lastName: draft.lastName.trim(),
      position: draft.position.trim(),
      group: draft.group.trim(),
      personnelGroup: draft.personnelGroup.trim(),
      idCard: draft.idCard.trim(),
      houseNo: draft.houseNo.trim(),
      moo: draft.moo.trim(),
      tambon: draft.tambon.trim(),
      amphoe: draft.amphoe.trim(),
      province: draft.province.trim(),
      startDate: draft.startDate,
      activeFrom: draft.activeFrom,
      activeTo: draft.activeToEnabled ? draft.activeTo : undefined,
      areaLevel: draft.areaLevel.trim() || "พื้นที่ปกติ ๓",
      category: draft.category,
      rates,
      workHistories: workHistories.length > 0 ? workHistories : undefined,
      color: draft.color,
      photo: draft.photo,
    });
  };

  return (
    <Modal
      open={open}
      title={employee ? "แก้ไขข้อมูลบุคลากร" : isCopy ? "คัดลอกข้อมูลบุคลากร" : "เพิ่มบุคลากร"}
      subtitle={
        isCopy && copyFrom
          ? `คัดลอกจาก ${fullName(copyFrom)} — แก้ไขชื่อหรือช่วงเวลาที่ปฏิบัติงานได้ก่อนบันทึกเป็นรายการใหม่`
          : "ใช้ในเอกสาร ฉ.11 และใบขอรับเงิน"
      }
      onClose={onClose}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            ยกเลิก
          </Button>
          <Button onClick={handleSave}>
            {employee ? "บันทึกการแก้ไข" : isCopy ? "บันทึกเป็นบุคลากรใหม่" : "เพิ่มบุคลากร"}
          </Button>
        </>
      }
    >
      <div className="employee-form">
        <section className="form-section">
          <h3 className="form-section__title">ข้อมูลทั่วไป</h3>
          <div className="photo-field">
            <Avatar employee={previewEmployee} size={76} />
            <div className="photo-field__body">
              <strong className="photo-field__title">รูปโปรไฟล์</strong>
              <span className="photo-field__hint">{photoHint}</span>
              <div className="photo-field__actions">
                <Button
                  variant="soft"
                  size="sm"
                  icon={<ImagePlus size={15} />}
                  onClick={() => photoInputRef.current?.click()}
                >
                  {hasPhoto ? "เปลี่ยนรูป" : "แนบรูป"}
                </Button>
                {hasPhoto && (
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={<Trash2 size={15} />}
                    onClick={() => update("photo", "")}
                  >
                    ลบรูป
                  </Button>
                )}
              </div>
            </div>
            <input
              ref={photoInputRef}
              className="photo-field__input"
              type="file"
              accept="image/*"
              onChange={handlePhotoChange}
              tabIndex={-1}
              aria-hidden="true"
            />
          </div>
          <div className="form-grid form-grid--3">
            <Field label="คำนำหน้า" required>
              <select
                className="select"
                value={draft.prefix}
                onChange={(event) => update("prefix", event.target.value)}
              >
                {PREFIX_OPTIONS.map((prefix) => (
                  <option key={prefix} value={prefix}>
                    {prefix}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="ชื่อ" required error={errors.firstName}>
              <input
                className="input"
                value={draft.firstName}
                onChange={(event) => update("firstName", event.target.value)}
                placeholder="เช่น กานดา"
              />
            </Field>
            <Field label="นามสกุล" required error={errors.lastName}>
              <input
                className="input"
                value={draft.lastName}
                onChange={(event) => update("lastName", event.target.value)}
                placeholder="เช่น แสนดี"
              />
            </Field>
            <Field label="ตำแหน่ง" required error={errors.position} className="span-2">
              <input
                className="input"
                value={draft.position}
                onChange={(event) => update("position", event.target.value)}
                placeholder="เช่น แพทย์แผนไทยปฏิบัติการ"
              />
            </Field>
            <Field label="กลุ่มงาน / หน่วยงาน" required error={errors.group}>
              <input
                className="input"
                value={draft.group}
                onChange={(event) => update("group", event.target.value)}
                placeholder="เช่น กลุ่มงานแพทย์แผนไทย"
              />
            </Field>
            <Field
              label="ประเภทบุคลากร (กลุ่มในใบปะหน้า ฉ.11)"
              required
              error={errors.personnelGroup}
              className="span-2"
            >
              <input
                className="input"
                list="personnel-group-options"
                value={draft.personnelGroup}
                onChange={(event) => update("personnelGroup", event.target.value)}
                placeholder="เช่น ข้าราชการ, พนักงานกระทรวงสาธารณสุข"
              />
              <datalist id="personnel-group-options">
                {PERSONNEL_GROUP_OPTIONS.map((option) => (
                  <option key={option} value={option} />
                ))}
              </datalist>
            </Field>
            <Field label="สายงาน (แนะนำอัตรา)">
              <select
                className="select"
                value={draft.category}
                onChange={(event) => handleCategoryChange(event.target.value)}
              >
                {SALARY_CATEGORIES.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        </section>

        <section className="form-section">
          <h3 className="form-section__title">การปฏิบัติงาน</h3>
          <div className="form-grid form-grid--3">
            <Field
              label="วันที่เริ่มปฏิบัติงาน"
              required
              error={errors.startDate}
              hint={draft.startDate ? `ตรงกับ ${formatThaiDateLong(draft.startDate)}` : undefined}
            >
              <DatePickerBE
                value={draft.startDate}
                onChange={handleStartDateChange}
                ariaLabel="วันที่เริ่มปฏิบัติงาน"
              />
            </Field>
            <Field label="เริ่มแสดงในระบบเดือน" required>
              <MonthYearPicker
                value={draft.activeFrom}
                onChange={(value) => update("activeFrom", value)}
                ariaLabel="เริ่มแสดงในระบบเดือน"
              />
            </Field>
            <Field label="ระดับพื้นที่ / กลุ่มงานย่อย">
              <input
                className="input"
                value={draft.areaLevel}
                onChange={(event) => update("areaLevel", event.target.value)}
                placeholder="เช่น พื้นที่ปกติ ๓"
              />
            </Field>
            <div className="span-3 active-to-row">
              <label className="checkbox-line">
                <input
                  type="checkbox"
                  checked={draft.activeToEnabled}
                  onChange={(event) => update("activeToEnabled", event.target.checked)}
                />
                <span>กำหนดเดือนสุดท้ายที่แสดง</span>
              </label>
              {draft.activeToEnabled && (
                <div className="active-to-picker">
                  <MonthYearPicker
                    value={draft.activeTo}
                    onChange={(value) => update("activeTo", value)}
                    ariaLabel="เดือนสุดท้ายที่แสดงในระบบ"
                  />
                  {errors.activeTo && <span className="field__error">{errors.activeTo}</span>}
                </div>
              )}
            </div>
          </div>
          <div className="work-history">
            <div className="work-history__head">
              <div className="work-history__title">
                <strong>ประวัติสถานที่ปฏิบัติงานเดิม (ถ้ามีการย้ายหน่วยบริการ)</strong>
                <span>
                  ใช้พิมพ์เป็นข้อ ๒, ๓, ... ในใบขอรับเงิน และระบบจะนับอายุงานต่อเนื่องให้ — สถานที่ปัจจุบัน (
                  {data.settings.workArea || data.settings.hospitalName || "หน่วยบริการปัจจุบัน"})
                  จะแสดงในข้อถัดไปให้อัตโนมัติ
                </span>
              </div>
              <Button
                variant="soft"
                size="sm"
                icon={<Plus size={15} />}
                onClick={addWorkHistory}
                disabled={draft.workHistories.length >= 5}
              >
                เพิ่มประวัติ
              </Button>
            </div>
            {draft.workHistories.length > 0 && (
              <div className="work-history__list">
                {draft.workHistories.map((row, index) => (
                  <div className="work-history-row" key={row.id}>
                    <span className="work-history-row__index">{index + 1}</span>
                    <div className="work-history-row__fields">
                      <label className="work-history-field work-history-field--area">
                        <span>สถานที่ปฏิบัติงานเดิม</span>
                        <input
                          className="input"
                          value={row.workArea}
                          onChange={(event) =>
                            updateWorkHistory(row.id, { workArea: event.target.value })
                          }
                          placeholder="เช่น หน่วยบริการเดิม"
                        />
                      </label>
                      <label className="work-history-field work-history-field--province">
                        <span>จังหวัด</span>
                        <input
                          className="input"
                          value={row.province}
                          onChange={(event) =>
                            updateWorkHistory(row.id, { province: event.target.value })
                          }
                          placeholder="เช่น ลพบุรี"
                        />
                      </label>
                      <label className="work-history-field work-history-field--level">
                        <span>ระดับพื้นที่</span>
                        <input
                          className="input"
                          value={row.areaLevel}
                          onChange={(event) =>
                            updateWorkHistory(row.id, { areaLevel: event.target.value })
                          }
                          placeholder="เช่น พื้นที่ปกติ ๓"
                        />
                      </label>
                      <div className="work-history-field work-history-field--date">
                        <span>ตั้งแต่วันที่</span>
                        <DatePickerBE
                          value={row.startDate}
                          onChange={(value) =>
                            updateWorkHistory(row.id, { startDate: value })
                          }
                          ariaLabel={`วันที่เริ่มปฏิบัติงานเดิมช่วงที่ ${index + 1}`}
                        />
                      </div>
                      <div className="work-history-field work-history-field--date">
                        <span>ถึงวันที่</span>
                        <DatePickerBE
                          value={row.endDate}
                          onChange={(value) =>
                            updateWorkHistory(row.id, { endDate: value })
                          }
                          ariaLabel={`วันที่สิ้นสุดการปฏิบัติงานเดิมช่วงที่ ${index + 1}`}
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      className="icon-btn icon-btn--ghost icon-btn--danger work-history-row__remove"
                      onClick={() => removeWorkHistory(row.id)}
                      title="ลบประวัติช่วงนี้"
                      aria-label={`ลบประวัติสถานที่เดิมช่วงที่ ${index + 1}`}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))}
              </div>
            )}
            {errors.workHistories && (
              <span className="field__error">{errors.workHistories}</span>
            )}
            {draft.workHistories.length === 0 && (
              <span className="work-history__empty">
                หากไม่มีการย้ายสถานที่ ให้เว้นว่างไว้ — ระบบจะใช้ “วันที่เริ่มปฏิบัติงาน” ด้านบนเป็นจุดเริ่มต้นคำนวณอายุงานเหมือนเดิม
              </span>
            )}
          </div>
        </section>

        <section className="form-section">
          <h3 className="form-section__title">ที่อยู่และเลขบัตรประชาชน</h3>
          <div className="form-grid form-grid--3">
            <Field label="เลขบัตรประจำตัวประชาชน" required error={errors.idCard}>
              <input
                className="input"
                value={draft.idCard}
                onChange={(event) => update("idCard", event.target.value)}
                placeholder="1-0000-00001-00-1"
                inputMode="numeric"
              />
            </Field>
            <Field label="บ้านเลขที่" required error={errors.houseNo}>
              <input
                className="input"
                value={draft.houseNo}
                onChange={(event) => update("houseNo", event.target.value)}
                placeholder="เช่น 123"
              />
            </Field>
            <Field label="หมู่ที่">
              <input
                className="input"
                value={draft.moo}
                onChange={(event) => update("moo", event.target.value)}
                placeholder="เช่น 1"
              />
            </Field>
            <Field label="ตำบล" required error={errors.tambon}>
              <input
                className="input"
                value={draft.tambon}
                onChange={(event) => update("tambon", event.target.value)}
                placeholder="เช่น ตำบลตัวอย่าง"
              />
            </Field>
            <Field label="อำเภอ" required error={errors.amphoe}>
              <input
                className="input"
                value={draft.amphoe}
                onChange={(event) => update("amphoe", event.target.value)}
                placeholder="เช่น อำเภอตัวอย่าง"
              />
            </Field>
            <Field label="จังหวัด" required error={errors.province}>
              <input
                className="input"
                value={draft.province}
                onChange={(event) => update("province", event.target.value)}
                placeholder="เช่น ลพบุรี"
              />
            </Field>
          </div>
        </section>

        <section className="form-section">
          <div className="form-section__head">
            <div>
              <h3 className="form-section__title">อัตราค่าตอบแทน</h3>
            </div>
            {category && category.tiers.length > 0 && (
              <Button
                variant="soft"
                size="sm"
                icon={<Sparkles size={15} />}
                onClick={handleSuggestRates}
              >
                แนะนำอัตราตามอายุงาน
              </Button>
            )}
          </div>
          <div className="rate-list">
            {draft.rates.map((rate, index) => (
              <div key={rate.id} className="rate-row">
                <div className="rate-row__index">{index + 1}</div>
                <div className="rate-row__field">
                  <span className="rate-row__label">มีผลตั้งแต่เดือน</span>
                  <MonthYearPicker
                    value={rate.from}
                    onChange={(value) => updateRate(rate.id, { from: value })}
                    ariaLabel={`อัตราที่ ${index + 1} มีผลตั้งแต่เดือน`}
                  />
                </div>
                <div className="rate-row__field rate-row__field--amount">
                  <span className="rate-row__label">จำนวนเงิน (บาท)</span>
                  <input
                    className="input"
                    type="number"
                    min={0}
                    step={100}
                    value={rate.amount}
                    onChange={(event) => updateRate(rate.id, { amount: event.target.value })}
                    placeholder="เช่น 2800"
                  />
                </div>
                <button
                  type="button"
                  className="icon-btn icon-btn--ghost rate-row__remove"
                  onClick={() => removeRate(rate.id)}
                  disabled={draft.rates.length <= 1}
                  aria-label="ลบช่วงอัตรานี้"
                  title="ลบช่วงอัตรานี้"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>
          {errors.rates && <span className="field__error">{errors.rates}</span>}
          <Button variant="ghost" size="sm" icon={<Plus size={15} />} onClick={addRate}>
            เพิ่มช่วงอัตราใหม่
          </Button>
          {category && category.tiers.length > 0 && (
            <details className="rate-reference-details">
              <summary>ดูเกณฑ์อัตราแนะนำ ({category.label})</summary>
              <p className="rate-reference">
                {category.tiers
                  .map((tier) => `${tier.label} ${tier.amount.toLocaleString("en-US")} บาท`)
                  .join(" • ")}
              </p>
            </details>
          )}
        </section>
      </div>
    </Modal>
  );
}

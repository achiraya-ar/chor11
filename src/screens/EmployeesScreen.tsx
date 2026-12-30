import { Fragment, useMemo, useState } from "react";
import {
  CalendarDays,
  ChevronDown,
  Copy,
  CreditCard,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  UserRound,
  Users,
} from "lucide-react";
import { useStore } from "../lib/store";
import {
  SALARY_CATEGORIES,
  type Employee,
} from "../types";
import {
  formatMonthKeyThai,
  formatNumber,
  formatThaiDateLong,
  fullName,
  monthKeyFromParts,
} from "../lib/thai";
import {
  employeeServicePeriods,
  rateForMonth,
  serviceTotals,
} from "../lib/fiscal";
import { Avatar, Button, ConfirmDialog, EmptyState, useToast } from "../components/ui";
import { EmployeeFormModal, type EmployeeInput } from "../components/EmployeeFormModal";

function isCurrentEmployee(employee: Employee, currentMonthKey: string): boolean {
  return !employee.activeTo || employee.activeTo >= currentMonthKey;
}

export function EmployeesScreen() {
  const { data, addEmployee, updateEmployee, deleteEmployee } = useStore();
  const { pushToast } = useToast();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Employee | null>(null);
  const [copying, setCopying] = useState<Employee | null>(null);
  const [deleting, setDeleting] = useState<Employee | null>(null);
  const [showEnded, setShowEnded] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const now = new Date();
  const currentMonthKey = monthKeyFromParts(now.getFullYear(), now.getMonth() + 1);

  const sortedEmployees = useMemo(() => data.employees, [data.employees]);
  const activeCount = useMemo(
    () => sortedEmployees.filter((emp) => isCurrentEmployee(emp, currentMonthKey)).length,
    [sortedEmployees, currentMonthKey],
  );
  const endedCount = sortedEmployees.length - activeCount;
  const visibleEmployees = useMemo(() => {
    const current = sortedEmployees.filter((emp) => isCurrentEmployee(emp, currentMonthKey));
    if (!showEnded) return current;
    const ended = sortedEmployees.filter((emp) => !isCurrentEmployee(emp, currentMonthKey));
    return [...current, ...ended];
  }, [sortedEmployees, showEnded, currentMonthKey]);

  const openAdd = () => {
    setEditing(null);
    setCopying(null);
    setFormOpen(true);
  };

  const openEdit = (employee: Employee) => {
    setEditing(employee);
    setCopying(null);
    setFormOpen(true);
  };

  const openCopy = (employee: Employee) => {
    setEditing(null);
    setCopying(employee);
    setFormOpen(true);
  };

  const handleSave = (input: EmployeeInput) => {
    if (input.id) {
      const existing = data.employees.find((item) => item.id === input.id);
      if (existing) {
        updateEmployee({ ...input, id: input.id });
        pushToast(`บันทึกข้อมูล ${input.firstName} ${input.lastName} แล้ว`);
      }
    } else {
      const { id: _ignored, ...rest } = input;
      addEmployee(rest);
      pushToast(`เพิ่มบุคลากร ${input.firstName} ${input.lastName} แล้ว`);
    }
    setFormOpen(false);
    setEditing(null);
    setCopying(null);
  };

  return (
    <div className="page page--employees">
      <div className="page-heading">
        <div>
          <h1>บุคลากร</h1>
          <p className="page-heading__sub">
            จัดการข้อมูลและอัตราค่าตอบแทนของเจ้าหน้าที่
          </p>
        </div>
        <Button icon={<Plus size={18} />} onClick={openAdd}>
          เพิ่มบุคลากร
        </Button>
      </div>

      <div className="employees-toolbar">
        <div className="employees-toolbar__count">
          <span>
            <strong>{activeCount} คน</strong> ปฏิบัติงานอยู่
          </span>
          {endedCount > 0 && (
            <span className="employees-toolbar__sub">· ทั้งหมด {sortedEmployees.length} คน</span>
          )}
        </div>
        {endedCount > 0 && (
          <button
            type="button"
            role="switch"
            aria-checked={showEnded}
            className={`ended-switch ${showEnded ? "is-on" : ""}`}
            onClick={() => setShowEnded((prev) => !prev)}
            title={
              showEnded
                ? "ซ่อนบุคลากรที่สิ้นสุดการแสดงผลแล้ว"
                : "แสดงบุคลากรที่สิ้นสุดการแสดงผลแล้ว"
            }
          >
            <span className="ended-switch__track">
              <span className="ended-switch__thumb" />
            </span>
            <span className="ended-switch__label">
              แสดงคนที่สิ้นสุดแล้ว ({endedCount})
            </span>
          </button>
        )}
      </div>

      {sortedEmployees.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<UserRound size={30} />}
            title="ยังไม่มีข้อมูลบุคลากร"
            description="เริ่มต้นด้วยการเพิ่มบุคลากรคนแรก พร้อมกำหนดตำแหน่ง ที่อยู่ และอัตราค่าตอบแทน"
            action={
              <Button icon={<Plus size={18} />} onClick={openAdd}>
                เพิ่มบุคลากรคนแรก
              </Button>
            }
          />
        </div>
      ) : visibleEmployees.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<UserRound size={30} />}
            title="ไม่มีบุคลากรที่ปฏิบัติงานอยู่"
            description={`บุคลากรทั้งหมด ${sortedEmployees.length} คน สิ้นสุดการแสดงผลแล้ว — เปิดสวิตช์ “แสดงคนที่สิ้นสุดแล้ว” ด้านบนเพื่อดูข้อมูล`}
            action={
              <Button variant="soft" onClick={() => setShowEnded(true)}>
                แสดงคนที่สิ้นสุดแล้ว ({endedCount})
              </Button>
            }
          />
        </div>
      ) : (
        <div className="card employee-table-card">
          <div className="employee-table-wrap">
            <table className="employee-table">
              <thead>
                <tr>
                  <th>บุคลากร</th>
                  <th className="employee-table__group-head">กลุ่มงาน</th>
                  <th className="employee-table__rate-head">ค่าตอบแทน</th>
                  <th className="employee-table__status-head">สถานะ</th>
                  <th className="employee-table__actions-head" aria-label="จัดการ" />
                </tr>
              </thead>
              <tbody>
                {visibleEmployees.map((emp) => {
                  const isCurrent = isCurrentEmployee(emp, currentMonthKey);
                  const isExpanded = expandedId === emp.id;
                  const category =
                    SALARY_CATEGORIES.find((item) => item.id === emp.category)?.label ??
                    "กำหนดอัตราเอง";
                  const serviceEnd = isCurrent ? currentMonthKey : (emp.activeTo ?? currentMonthKey);
                  const servicePeriods = employeeServicePeriods(emp, serviceEnd, {
                    workArea: data.settings.workArea || data.settings.hospitalName,
                    province: data.settings.province,
                    areaLevel: emp.areaLevel || "พื้นที่ปกติ ๓",
                  });
                  const service = serviceTotals(servicePeriods);
                  const histories = [...(emp.workHistories ?? [])].sort((a, b) =>
                    a.startDate.localeCompare(b.startDate),
                  );
                  const currentRate = rateForMonth(emp, serviceEnd);
                  const rates = [...emp.rates].sort((a, b) => a.from.localeCompare(b.from));
                  return (
                    <Fragment key={emp.id}>
                      <tr className={isCurrent ? "" : "is-ended"}>
                        <td className="employee-table__person-cell">
                          <button
                            type="button"
                            className="employee-table__person"
                            onClick={() => setExpandedId(isExpanded ? null : emp.id)}
                            aria-expanded={isExpanded}
                            title={isExpanded ? "ซ่อนรายละเอียด" : "ดูรายละเอียด"}
                          >
                            <Avatar employee={emp} size={38} />
                            <span className="employee-table__person-text">
                              <strong>{fullName(emp)}</strong>
                              <small>{emp.position}</small>
                            </span>
                            <ChevronDown
                              size={15}
                              className={`employee-table__chevron ${isExpanded ? "is-open" : ""}`.trim()}
                            />
                          </button>
                        </td>
                        <td className="employee-table__group">{emp.group}</td>
                        <td className="employee-table__rate">
                          <strong>{formatNumber(currentRate)}</strong>
                          <span> บาท</span>
                        </td>
                        <td className="employee-table__status">
                          <span className={`status-pill ${isCurrent ? "is-active" : "is-ended"}`}>
                            {isCurrent ? "ปฏิบัติงานอยู่" : "สิ้นสุดการแสดงผล"}
                          </span>
                        </td>
                        <td className="employee-table__actions">
                          <button
                            type="button"
                            className="icon-btn icon-btn--ghost"
                            onClick={() => openCopy(emp)}
                            title="คัดลอกข้อมูลบุคลากร (สร้างรายการใหม่)"
                            aria-label={`คัดลอกข้อมูล ${fullName(emp)}`}
                          >
                            <Copy size={16} />
                          </button>
                          <button
                            type="button"
                            className="icon-btn icon-btn--ghost"
                            onClick={() => openEdit(emp)}
                            title="แก้ไขข้อมูล"
                            aria-label={`แก้ไขข้อมูล ${fullName(emp)}`}
                          >
                            <Pencil size={16} />
                          </button>
                          <button
                            type="button"
                            className="icon-btn icon-btn--ghost icon-btn--danger"
                            onClick={() => setDeleting(emp)}
                            title="ลบข้อมูล"
                            aria-label={`ลบข้อมูล ${fullName(emp)}`}
                          >
                            <Trash2 size={16} />
                          </button>
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr className="employee-table__detail-row">
                          <td colSpan={5}>
                            <div className="employee-table__detail">
                              <div className="employee-card__info">
                                <div className="info-line">
                                  <UserRound size={15} />
                                  <span>ประเภทบุคลากร</span>
                                  <strong>{emp.personnelGroup?.trim() || emp.group}</strong>
                                </div>
                                <div className="info-line">
                                  <Users size={15} />
                                  <span>กลุ่มงาน</span>
                                  <strong>{emp.group}</strong>
                                </div>
                                <div className="info-line">
                                  <CreditCard size={15} />
                                  <span>เลขบัตรประชาชน</span>
                                  <strong>{emp.idCard}</strong>
                                </div>
                                <div className="info-line">
                                  <MapPin size={15} />
                                  <span>ที่อยู่</span>
                                  <strong>
                                    {emp.houseNo}
                                    {emp.moo ? ` ม.${emp.moo}` : ""} ต.{emp.tambon} อ.{emp.amphoe} จ.{emp.province}
                                  </strong>
                                </div>
                                <div className="info-line">
                                  <CalendarDays size={15} />
                                  <span>เริ่มงานปัจจุบัน</span>
                                  <strong>
                                    {formatThaiDateLong(emp.startDate)}
                                    <em>
                                      (อายุงานต่อเนื่อง {service.years} ปี {service.months} เดือน)
                                    </em>
                                  </strong>
                                </div>
                                {histories.length > 0 && (
                                  <div className="info-line">
                                    <MapPin size={15} />
                                    <span>สถานที่เดิม</span>
                                    <strong>
                                      {histories
                                        .map(
                                          (item) =>
                                            `${item.workArea} (${formatMonthKeyThai(item.startDate.slice(0, 7), true)} – ${formatMonthKeyThai(item.endDate.slice(0, 7), true)})`,
                                        )
                                        .join(" · ")}
                                    </strong>
                                  </div>
                                )}
                              </div>

                              <div className="employee-card__rates">
                                <div className="employee-card__rates-head">
                                  <span>ประวัติอัตราค่าตอบแทน</span>
                                  <small>{category}</small>
                                </div>
                                <div className="rate-chips">
                                  {rates.map((rate) => (
                                    <span key={rate.id} className="rate-chip">
                                      <small>{formatMonthKeyThai(rate.from, true)}</small>
                                      <strong>{formatNumber(rate.amount)} บาท</strong>
                                    </span>
                                  ))}
                                </div>
                                <div className="employee-card__period">
                                  ช่วงที่แสดงในระบบ:{" "}
                                  <strong>
                                    {formatMonthKeyThai(emp.activeFrom, true)}
                                    {emp.activeTo ? ` – ${formatMonthKeyThai(emp.activeTo, true)}` : " เป็นต้นไป"}
                                  </strong>
                                </div>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <EmployeeFormModal
        open={formOpen}
        employee={editing}
        copyFrom={copying}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
          setCopying(null);
        }}
        onSave={handleSave}
      />

      <ConfirmDialog
        open={deleting !== null}
        title="ลบข้อมูลบุคลากร?"
        message={
          deleting ? (
            <span>
              ต้องการลบ <strong>{fullName(deleting)}</strong> ออกจากทะเบียนหรือไม่
              <br />
              เครื่องหมายวันปฏิบัติงานและยอดเงินที่กำหนดเองของบุคลากรคนนี้ในทุกปีงบประมาณจะถูกลบไปด้วย
            </span>
          ) : null
        }
        confirmLabel="ลบข้อมูล"
        onConfirm={() => {
          if (!deleting) return;
          deleteEmployee(deleting.id);
          pushToast(`ลบข้อมูล ${deleting.firstName} ${deleting.lastName} แล้ว`, "info");
        }}
        onClose={() => setDeleting(null)}
      />
    </div>
  );
}

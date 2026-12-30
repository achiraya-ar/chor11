import {
  THAI_MONTHS,
  getDaysInMonthCE,
  monthKeyFromParts,
  parseIsoDate,
  parseMonthKey,
  toIsoDate,
} from "../lib/thai";

const YEAR_OPTIONS = Array.from({ length: 131 }, (_, index) => 2500 + index);

interface MonthYearPickerProps {
  /** ค่าในรูปแบบ YYYY-MM (ค.ศ.) */
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  ariaLabel?: string;
}

export function MonthYearPicker({
  value,
  onChange,
  disabled = false,
  ariaLabel,
}: MonthYearPickerProps) {
  const { yearCE, month } = parseMonthKey(value || "2025-01");
  const yearBE = yearCE + 543;

  const update = (nextMonth: number, nextYearBE: number) => {
    onChange(monthKeyFromParts(nextYearBE - 543, nextMonth));
  };

  return (
    <div className="month-year-picker" aria-label={ariaLabel}>
      <select
        className="select"
        value={month}
        disabled={disabled}
        onChange={(event) => update(Number(event.target.value), yearBE)}
        aria-label={ariaLabel ? `${ariaLabel} เดือน` : "เดือน"}
      >
        {THAI_MONTHS.map((name, index) => (
          <option key={name} value={index + 1}>
            {name}
          </option>
        ))}
      </select>
      <select
        className="select month-year-picker__year"
        value={yearBE}
        disabled={disabled}
        onChange={(event) => update(month, Number(event.target.value))}
        aria-label={ariaLabel ? `${ariaLabel} ปี พ.ศ.` : "ปี พ.ศ."}
      >
        {YEAR_OPTIONS.map((year) => (
          <option key={year} value={year}>
            {year}
          </option>
        ))}
      </select>
    </div>
  );
}

interface DatePickerBEProps {
  /** ค่าในรูปแบบ YYYY-MM-DD (ค.ศ.) */
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  ariaLabel?: string;
}

export function DatePickerBE({
  value,
  onChange,
  disabled = false,
  ariaLabel,
}: DatePickerBEProps) {
  const date = parseIsoDate(value || "2025-01-01");
  const yearCE = date.getFullYear();
  const yearBE = yearCE + 543;
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const daysInMonth = getDaysInMonthCE(yearCE, month);

  const update = (nextDay: number, nextMonth: number, nextYearBE: number) => {
    const safeYearCE = nextYearBE - 543;
    const maxDay = getDaysInMonthCE(safeYearCE, nextMonth);
    const safeDay = Math.min(Math.max(1, nextDay), maxDay);
    onChange(toIsoDate(new Date(safeYearCE, nextMonth - 1, safeDay, 12, 0, 0, 0)));
  };

  return (
    <div className="date-picker-be" aria-label={ariaLabel}>
      <select
        className="select date-picker-be__day"
        value={Math.min(day, daysInMonth)}
        disabled={disabled}
        onChange={(event) => update(Number(event.target.value), month, yearBE)}
        aria-label={ariaLabel ? `${ariaLabel} วัน` : "วัน"}
      >
        {Array.from({ length: daysInMonth }, (_, index) => index + 1).map((d) => (
          <option key={d} value={d}>
            {d}
          </option>
        ))}
      </select>
      <select
        className="select"
        value={month}
        disabled={disabled}
        onChange={(event) => update(day, Number(event.target.value), yearBE)}
        aria-label={ariaLabel ? `${ariaLabel} เดือน` : "เดือน"}
      >
        {THAI_MONTHS.map((name, index) => (
          <option key={name} value={index + 1}>
            {name}
          </option>
        ))}
      </select>
      <select
        className="select date-picker-be__year"
        value={yearBE}
        disabled={disabled}
        onChange={(event) => update(day, month, Number(event.target.value))}
        aria-label={ariaLabel ? `${ariaLabel} ปี พ.ศ.` : "ปี พ.ศ."}
      >
        {YEAR_OPTIONS.map((year) => (
          <option key={year} value={year}>
            {year}
          </option>
        ))}
      </select>
    </div>
  );
}

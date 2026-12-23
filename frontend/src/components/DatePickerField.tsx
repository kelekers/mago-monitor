import { useRef } from "react";
import { Calendar } from "lucide-react";

interface DatePickerFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
}

function getDatePartsId(isoDate: string): {
  day: string;
  month: string;
  year: string;
} {
  const [y, m, d] = isoDate.split("-").map(Number);
  if (!y || !m || !d) {
    return { day: isoDate, month: "", year: "" };
  }
  const dt = new Date(Date.UTC(y, m - 1, d));
  const month = new Intl.DateTimeFormat("id-ID", {
    month: "long",
    timeZone: "UTC",
  }).format(dt);
  return {
    day: String(d),
    month,
    year: String(y),
  };
}

/**
 * Displays date in full Indonesian format with generous spacing ("20  Desember  2026")
 * while keeping the native calendar picker when tapped.
 */
export function DatePickerField({
  id,
  label,
  value,
  onChange,
  required = true,
}: DatePickerFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const parts = getDatePartsId(value);

  const handleOpenPicker = () => {
    const el = inputRef.current;
    if (!el) return;
    if (typeof el.showPicker === "function") {
      try {
        el.showPicker();
        return;
      } catch {
        // Fallback to focus/click below
      }
    }
    el.focus();
    el.click();
  };

  return (
    <div className="space-y-1.5">
      <label
        htmlFor={id}
        className="block text-sm font-bold text-[#2F473A]"
      >
        {label}
      </label>

      <div className="relative">
        <button
          type="button"
          onClick={handleOpenPicker}
          className="w-full min-h-[54px] px-4 rounded-[16px] bg-[#F7FAF7] border border-[#C9DDD0] text-base font-bold text-[#102419] flex items-center justify-between gap-2 hover:border-[#6EB88B] hover:bg-[#F2F8F4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#186F3D]/35 focus-visible:border-[#186F3D] transition cursor-pointer"
        >
          <span className="inline-flex items-baseline gap-2.5 tracking-wide">
            <span className="tabular-nums">{parts.day}</span>
            {parts.month && <span>{parts.month}</span>}
            {parts.year && <span className="tabular-nums">{parts.year}</span>}
          </span>
          <span className="w-8 h-8 rounded-full bg-[#E5F4EA] text-[#186F3D] inline-flex items-center justify-center shrink-0">
            <Calendar className="w-4 h-4" aria-hidden="true" />
          </span>
        </button>

        <input
          ref={inputRef}
          id={id}
          type="date"
          required={required}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          tabIndex={-1}
          aria-hidden="true"
          className="sr-only"
        />
      </div>
    </div>
  );
}

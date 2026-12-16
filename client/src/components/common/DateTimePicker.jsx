import React, { useMemo } from 'react';
import { Calendar, Clock } from 'lucide-react';

const pad2 = (n) => String(n).padStart(2, '0');

/**
 * Reusable accessible IST (Asia/Kolkata) Date & Time Picker.
 * Accepts and emits `YYYY-MM-DDTHH:mm` (24h local/IST wall-clock) strings
 * so existing form state and ISO conversions remain consistent.
 */
export const DateTimePicker = ({
  label,
  value = '',
  onChange,
  required = false,
  min = '',
  disabled = false,
  helperText = 'All campus schedules use Indian Standard Time (IST).'
}) => {
  const parsed = useMemo(() => {
    if (!value || !String(value).includes('T')) {
      return { datePart: '', hour12: '09', minute: '00', period: 'AM' };
    }
    const [datePart, timePart = '09:00'] = String(value).split('T');
    const [hStr = '09', mStr = '00'] = timePart.split(':');
    const h24 = parseInt(hStr, 10);
    const safeH24 = Number.isNaN(h24) ? 9 : Math.max(0, Math.min(23, h24));
    const period = safeH24 >= 12 ? 'PM' : 'AM';
    const h12Num = safeH24 % 12 === 0 ? 12 : safeH24 % 12;
    const mNum = parseInt(mStr, 10);
    const safeM = Number.isNaN(mNum) ? 0 : Math.max(0, Math.min(59, mNum));
    return {
      datePart,
      hour12: pad2(h12Num),
      minute: pad2(safeM),
      period
    };
  }, [value]);

  const emitChange = (nextDate, nextHour12, nextMinute, nextPeriod) => {
    if (!nextDate) {
      onChange?.('');
      return;
    }
    let h24 = parseInt(nextHour12, 10) % 12;
    if (nextPeriod === 'PM') h24 += 12;
    onChange?.(`${nextDate}T${pad2(h24)}:${nextMinute}`);
  };

  const minDate = min && String(min).includes('T') ? String(min).split('T')[0] : min || undefined;

  const previewText = useMemo(() => {
    if (!parsed.datePart) return null;
    const [y, m, d] = parsed.datePart.split('-').map(Number);
    if (!y || !m || !d) return null;
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${d} ${months[m - 1] || ''} ${y}, ${parsed.hour12}:${parsed.minute} ${parsed.period} IST`;
  }, [parsed]);

  return (
    <div className="space-y-1.5">
      {label && (
        <label className="block text-xs font-semibold text-slate-700">
          {label} {required && <span className="text-academic-error">*</span>}
        </label>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
        <div className="sm:col-span-6 relative">
          <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="date"
            required={required}
            min={minDate}
            disabled={disabled}
            value={parsed.datePart}
            onChange={(e) => emitChange(e.target.value, parsed.hour12, parsed.minute, parsed.period)}
            aria-label={`${label || 'Date'} date`}
            className="w-full pl-8 pr-2.5 py-2 rounded-lg border border-slate-300 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-academic-blue disabled:bg-slate-100"
          />
        </div>
        <div className="sm:col-span-6 grid grid-cols-3 gap-1.5">
          <div className="relative">
            <Clock className="w-3 h-3 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none hidden sm:block" />
            <select
              disabled={disabled}
              value={parsed.hour12}
              onChange={(e) => emitChange(parsed.datePart, e.target.value, parsed.minute, parsed.period)}
              aria-label={`${label || 'Time'} hour`}
              className="w-full sm:pl-6 px-2 py-2 rounded-lg border border-slate-300 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-academic-blue disabled:bg-slate-100"
            >
              {Array.from({ length: 12 }, (_, idx) => pad2(idx + 1)).map((h) => (
                <option key={h} value={h}>{h}</option>
              ))}
            </select>
          </div>
          <select
            disabled={disabled}
            value={parsed.minute}
            onChange={(e) => emitChange(parsed.datePart, parsed.hour12, e.target.value, parsed.period)}
            aria-label={`${label || 'Time'} minute`}
            className="w-full px-2 py-2 rounded-lg border border-slate-300 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-academic-blue disabled:bg-slate-100"
          >
            {Array.from({ length: 60 }, (_, idx) => pad2(idx)).map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
          <select
            disabled={disabled}
            value={parsed.period}
            onChange={(e) => emitChange(parsed.datePart, parsed.hour12, parsed.minute, e.target.value)}
            aria-label={`${label || 'Time'} AM/PM`}
            className="w-full px-2 py-2 rounded-lg border border-slate-300 text-xs font-semibold bg-white focus:outline-none focus:ring-2 focus:ring-academic-blue disabled:bg-slate-100"
          >
            <option value="AM">AM</option>
            <option value="PM">PM</option>
          </select>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-slate-500">
        <span>{helperText}</span>
        {previewText && <span className="font-semibold text-academic-navy">{previewText}</span>}
      </div>
    </div>
  );
};

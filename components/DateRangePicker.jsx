'use client';

import { useEffect, useRef, useState } from 'react';
import { DayPicker } from 'react-day-picker';
import 'react-day-picker/style.css';
import { Calendar, X } from 'lucide-react';

function parseDate(str) {
  if (!str) return undefined;
  const [y, m, d] = str.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function formatDate(date) {
  if (!date) return '';
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatLabel(str) {
  if (!str) return null;
  return parseDate(str).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

// A single combined range calendar, replacing the From/To input pairs that
// used to be copy-pasted across every report page.
export default function DateRangePicker({ from, to, onChange, placeholder = 'All dates' }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState({ from: parseDate(from), to: parseDate(to) });
  const rootRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    function onClickOutside(e) {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, [open]);

  const hasRange = Boolean(from || to);
  const label = hasRange ? `${formatLabel(from) || '…'} – ${formatLabel(to) || '…'}` : placeholder;

  function clearAll(e) {
    e.stopPropagation();
    setDraft({ from: undefined, to: undefined });
    onChange('', '');
    setOpen(false);
  }

  function applyAndClose() {
    onChange(formatDate(draft?.from), formatDate(draft?.to));
    setOpen(false);
  }

  function toggleOpen() {
    if (open) {
      setOpen(false);
    } else {
      setDraft({ from: parseDate(from), to: parseDate(to) });
      setOpen(true);
    }
  }

  return (
    <div className="relative" ref={rootRef}>
      <style>{`
        .laundry-range-picker {
          --rdp-accent-color: #6d4698;
          --rdp-accent-background-color: #f3f0f7;
          --rdp-day-width: 36px;
          --rdp-day-height: 36px;
          --rdp-day_button-width: 34px;
          --rdp-day_button-height: 34px;
        }
        .dark .laundry-range-picker {
          --rdp-accent-color: #b39fc9;
          --rdp-accent-background-color: #423753;
          color: #e5e0eb;
        }
      `}</style>
      <button
        type="button"
        onClick={toggleOpen}
        className="flex items-center gap-2 bg-slate-50 dark:bg-ink-700 border border-slate-200 dark:border-ink-600 rounded-xl px-3.5 py-2 text-sm font-medium text-slate-700 dark:text-ink-200 hover:border-brand-300 dark:hover:border-brand-600 transition"
      >
        <Calendar size={15} className="text-brand-500 dark:text-brand-400 shrink-0" />
        <span>{label}</span>
        {hasRange && (
          <X size={15} onClick={clearAll} className="text-slate-400 dark:text-ink-500 hover:text-red-500 transition ml-1" />
        )}
      </button>

      {open && (
        <div className="absolute z-50 top-full left-0 mt-2 bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-700 rounded-2xl shadow-xl p-3">
          <DayPicker
            mode="range"
            selected={draft}
            onSelect={(range) => setDraft(range || { from: undefined, to: undefined })}
            defaultMonth={draft?.from || new Date()}
            className="laundry-range-picker"
          />
          <div className="flex items-center justify-between gap-2 border-t border-slate-100 dark:border-ink-700 pt-2 mt-1 px-1">
            <button type="button" onClick={clearAll} className="text-xs font-medium text-slate-400 dark:text-ink-500 hover:text-red-500 transition">
              Clear
            </button>
            <button type="button" onClick={applyAndClose} className="bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold rounded-lg px-3 py-1.5 transition">
              Apply
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

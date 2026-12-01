import React, { useEffect, useRef, useState } from 'react';
import { ArrowUpDown, Check, ChevronDown, Clock, Gauge, Mic } from 'lucide-react';
import { audioFx } from '../utils/audioFx';

export type RoomSortOption = 'active' | 'latency' | 'newest';

interface SortChoice {
  id: RoomSortOption;
  label: string;
  description: string;
  Icon: React.FC<{ className?: string }>;
}

export const ROOM_SORT_CHOICES: SortChoice[] = [
  {
    id: 'active',
    label: 'Most Active',
    description: 'Ordered by active speaker count',
    Icon: Mic,
  },
  {
    id: 'latency',
    label: 'Lowest Latency',
    description: 'Fastest voice response speed (ms)',
    Icon: Gauge,
  },
  {
    id: 'newest',
    label: 'Newest',
    description: 'Recently launched rooms',
    Icon: Clock,
  },
];

interface RoomSortDropdownProps {
  value: RoomSortOption;
  onChange: (next: RoomSortOption) => void;
}

export const RoomSortDropdown: React.FC<RoomSortDropdownProps> = ({ value, onChange }) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const selected = ROOM_SORT_CHOICES.find((opt) => opt.id === value) ?? ROOM_SORT_CHOICES[0];

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => {
          audioFx.tap();
          setOpen((prev) => !prev);
        }}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Sort party rooms: ${selected.label}`}
        className={`inline-flex items-center justify-between gap-2.5 min-h-[42px] px-3.5 py-2 rounded-xl border text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
          open
            ? 'border-amber-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-amber-500/70'
        }`}
      >
        <span className="inline-flex items-center gap-1.5">
          <ArrowUpDown className="w-3.5 h-3.5 text-amber-500 shrink-0" />
          <span className="text-slate-400 dark:text-slate-500 font-medium">Sort:</span>
          <span className="text-slate-900 dark:text-white">{selected.label}</span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 ${
            open ? 'rotate-180 text-amber-500' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="Sort party rooms"
          className="absolute left-0 sm:left-auto sm:right-0 mt-2 w-64 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl z-30 p-1.5 space-y-0.5"
        >
          {ROOM_SORT_CHOICES.map((option) => {
            const active = option.id === value;
            const Icon = option.Icon;
            return (
              <button
                key={option.id}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => {
                  audioFx.tap();
                  onChange(option.id);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-left transition-colors min-h-[44px] ${
                  active
                    ? 'bg-amber-500/12 text-slate-900 dark:text-white'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      active ? 'text-amber-500' : 'text-slate-400 dark:text-slate-500'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate">{option.label}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {option.description}
                    </div>
                  </div>
                </div>
                {active && <Check className="w-4 h-4 text-amber-500 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

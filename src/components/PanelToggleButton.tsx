import React from 'react';
import {
  PanelTopClose,
  PanelTopOpen,
  PanelLeftClose,
  PanelLeftOpen,
  PanelBottomClose,
  PanelBottomOpen,
  ChevronUp,
  ChevronDown,
} from 'lucide-react';

export type PanelToggleDirection = 'top' | 'left' | 'bottom' | 'vertical';
export type PanelToggleMode = 'collapse' | 'expand';

interface PanelToggleButtonProps {
  direction: PanelToggleDirection;
  mode: PanelToggleMode;
  onClick: () => void;
  label?: string;
  shortcut?: string;
  title: string;
  ariaLabel?: string;
  className?: string;
}

const ICONS: Record<PanelToggleDirection, Record<PanelToggleMode, React.ComponentType<{ className?: string }>>> = {
  top: {
    collapse: PanelTopClose,
    expand: PanelTopOpen,
  },
  left: {
    collapse: PanelLeftClose,
    expand: PanelLeftOpen,
  },
  bottom: {
    collapse: PanelBottomClose,
    expand: PanelBottomOpen,
  },
  vertical: {
    collapse: ChevronUp,
    expand: ChevronDown,
  },
};

export const PanelToggleButton: React.FC<PanelToggleButtonProps> = ({
  direction,
  mode,
  onClick,
  label,
  shortcut,
  title,
  ariaLabel,
  className = '',
}) => {
  const Icon = ICONS[direction][mode];
  const isExpand = mode === 'expand';
  const isIconOnly = !label;

  const surfaceClasses = isExpand
    ? 'bg-white dark:bg-[#222227] border-[#CBC7BC] dark:border-[#34343C] text-[#18181B] dark:text-[#F4F4F5] hover:bg-[#F5F3EE] dark:hover:bg-[#2B2B32] hover:border-[#1E4E79] dark:hover:border-[#60A5FA] shadow-[0_1px_1px_rgba(24,24,27,0.04)]'
    : 'bg-[#FAF9F6] dark:bg-[#1E1E23] border-[#DCD9D0] dark:border-[#2C2C32] text-[#57534E] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#ECEAE3] dark:hover:bg-[#27272D] hover:border-[#C7C3B8] dark:hover:border-[#3F3F46]';

  const iconClasses = isExpand
    ? 'w-3.5 h-3.5 text-[#1E4E79] dark:text-[#60A5FA] shrink-0'
    : 'w-3.5 h-3.5 text-[#78716C] dark:text-[#9CA3AF] group-hover:text-[#18181B] dark:group-hover:text-[#F4F4F5] shrink-0';

  const sizingClasses = isIconOnly ? 'w-7 h-7 p-0' : isExpand ? 'h-7 px-2.5' : 'h-7 px-2';

  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={ariaLabel || label || title}
      className={`group inline-flex items-center justify-center gap-1.5 rounded border text-[11px] font-medium transition-colors cursor-pointer select-none whitespace-nowrap shrink-0 ${sizingClasses} ${surfaceClasses} ${className}`}
    >
      <Icon className={iconClasses} />
      {label && <span>{label}</span>}
      {shortcut && (
        <kbd className="hidden sm:inline px-1 py-px rounded bg-[#F5F3EE] dark:bg-[#141417] border border-[#DCD9D0] dark:border-[#34343C] font-mono text-[9px] text-[#78716C] dark:text-[#9CA3AF]">
          {shortcut}
        </kbd>
      )}
    </button>
  );
};

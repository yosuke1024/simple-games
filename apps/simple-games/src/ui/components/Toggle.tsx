import type { ReactNode } from 'react';

export interface ToggleProps {
  label: string;
  icon?: ReactNode;
  checked: boolean;
  onChange: (value: boolean) => void;
}

/** Accessible switch used in Settings; label + state are TalkBack friendly. */
export function Toggle({ label, icon, checked, onChange }: ToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className="settings-row toggle-row"
      onClick={() => onChange(!checked)}
    >
      <span className="settings-row-label">
        {icon}
        {label}
      </span>
      <span className={`toggle-track ${checked ? 'on' : ''}`} aria-hidden="true">
        <span className="toggle-thumb" />
      </span>
    </button>
  );
}

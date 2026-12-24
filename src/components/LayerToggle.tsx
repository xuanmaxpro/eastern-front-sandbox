import type { ReactNode } from 'react';

interface LayerToggleProps {
  label: string;
  description: string;
  icon: ReactNode;
  checked: boolean;
  onChange: () => void;
}

export function LayerToggle({ label, description, icon, checked, onChange }: LayerToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      title={description}
      aria-checked={checked}
      className={`layer-row ${checked ? 'is-on' : 'is-off'}`}
      onClick={onChange}
    >
      <span className="layer-row__icon" aria-hidden="true">
        {icon}
      </span>
      <span className="layer-row__copy">
        <span className="layer-row__label">
          {label}
        </span>
        <span className="layer-row__desc">{description}</span>
      </span>
      <span className="layer-row__switch" aria-hidden="true">
        <span className="layer-row__switch-knob" />
      </span>
    </button>
  );
}

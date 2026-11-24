// Einheitlicher iOS-artiger Schalter für alle Bool-Optionen.
//
// Eigenentwicklung (keine Portierung): Die App hatte zuvor natives
// `<input type="checkbox">` an mehreren Stellen. Dieser Baustein bündelt
// Aussehen, Tastaturbedienung und ARIA-Semantik (`role="switch"`). Für die
// Sicherheitsfreigabe gibt es zusätzlich eine rote Warnvariante; die
// Bewegungslogik bleibt unverändert hinter IDLE und der expliziten Freigabe.

interface ToggleProps {
  /** Aktueller Zustand. */
  checked: boolean
  /** Neuer Zustand, den die Komponente an die übergeordnete State-Logik meldet. */
  onChange: (checked: boolean) => void
  /** Sichtbarer Text des Schalters. */
  label: string
  /** Optionaler Erklärtext unter dem Label. */
  description?: string
  /** Rote Warnvariante für die Bewegungsfreigabe. */
  danger?: boolean
  /** Zusätzliche Klassen, z. B. `studio-check` oder `test-arm`. */
  className?: string
  disabled?: boolean
}

export function Toggle({
  checked,
  onChange,
  label,
  description,
  danger = false,
  className = '',
  disabled = false,
}: ToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      className={`toggle${danger ? ' toggle--danger' : ''}${className ? ` ${className}` : ''}`}
      onClick={() => onChange(!checked)}
    >
      <span className="toggle__copy">
        <strong>{label}</strong>
        {description && <small>{description}</small>}
      </span>
      <span className="toggle__track" aria-hidden="true">
        <span className="toggle__thumb" />
      </span>
    </button>
  )
}

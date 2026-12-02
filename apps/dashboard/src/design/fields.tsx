import {
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { cls } from "./controls";

export interface FieldWiring {
  id: string;
  "aria-describedby"?: string;
  "aria-invalid"?: true;
}

/**
 * A label, the control, a hint and an error, wired together for screen readers. The control
 * is rendered by `children`, which receives the id and aria attributes to spread on it.
 */
export function Field({
  label,
  hint,
  error,
  optional,
  className,
  children,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: string | undefined;
  /** Adds " (optional)" to the label. */
  optional?: boolean;
  className?: string;
  children: (wiring: FieldWiring) => ReactNode;
}) {
  const id = useId();
  // The input is described by whichever of the hint and the error are showing.
  const notes = { hint: `${id}-hint`, error: `${id}-error` };
  const shown = [hint ? notes.hint : null, error ? notes.error : null].filter((x) => x !== null);
  return (
    <div className={cls("k-field", className)}>
      <label className="k-field__label" htmlFor={id}>
        {label}
        {optional ? <span className="k-field__opt"> (optional)</span> : null}
      </label>
      {children({
        id,
        ...(shown.length > 0 ? { "aria-describedby": shown.join(" ") } : {}),
        ...(error ? { "aria-invalid": true as const } : {}),
      })}
      {hint ? (
        <p className="k-field__hint" id={notes.hint}>
          {hint}
        </p>
      ) : null}
      {error ? (
        <p className="k-field__error" id={notes.error}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function TextInput({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cls("k-input", className)} {...rest} />;
}

export function TextArea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cls("k-textarea", className)} {...rest} />;
}

export function Select({ className, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cls("k-select", className)} {...rest} />;
}

/** A checkbox with a title and an optional explanation. */
export function Check({
  title,
  hint,
  checked,
  onChange,
  disabled,
  name,
}: {
  title: ReactNode;
  hint?: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  name?: string;
}) {
  return (
    <label className="k-check">
      <input
        type="checkbox"
        name={name}
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="k-check__text">
        <span className="k-check__title">{title}</span>
        {hint ? <span className="k-check__hint">{hint}</span> : null}
      </span>
    </label>
  );
}

/** An on/off setting. Reads as a checkbox to assistive technology, looks like a switch. */
export function Switch({
  title,
  hint,
  checked,
  onChange,
  disabled,
}: {
  title: ReactNode;
  hint?: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label className="k-check">
      <span className="k-switch">
        <input
          type="checkbox"
          role="switch"
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
        />
        <span className="k-switch__track" aria-hidden="true" />
      </span>
      <span className="k-check__text">
        <span className="k-check__title">{title}</span>
        {hint ? <span className="k-check__hint">{hint}</span> : null}
      </span>
    </label>
  );
}

export interface ChoiceOption<T extends string> {
  value: T;
  label: ReactNode;
  disabled?: boolean;
}

/** Radio buttons drawn as a segmented control. Keyboard and screen readers get real radios. */
export function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
  disabled,
  hideLabel = true,
}: {
  label: string;
  value: T;
  options: Array<ChoiceOption<T>>;
  onChange: (value: T) => void;
  disabled?: boolean;
  hideLabel?: boolean;
}) {
  const name = useId();
  return (
    <fieldset className="k-choice" role="radiogroup" aria-label={label} disabled={disabled}>
      {hideLabel ? null : <legend className="k-sr">{label}</legend>}
      {options.map((option) => (
        <label key={option.value} className="k-choice__opt">
          <input
            type="radio"
            name={name}
            value={option.value}
            checked={value === option.value}
            disabled={option.disabled}
            onChange={() => onChange(option.value)}
          />
          {option.label}
        </label>
      ))}
    </fieldset>
  );
}

export interface TabItem<T extends string> {
  value: T;
  label: ReactNode;
  count?: number | undefined;
}

export function Tabs<T extends string>({
  label,
  value,
  items,
  onChange,
}: {
  label: string;
  value: T;
  items: Array<TabItem<T>>;
  onChange: (value: T) => void;
}) {
  return (
    <div className="k-tabs" role="tablist" aria-label={label}>
      {items.map((item) => (
        <button
          key={item.value}
          type="button"
          role="tab"
          className="k-tab"
          aria-selected={value === item.value}
          tabIndex={value === item.value ? 0 : -1}
          onClick={() => onChange(item.value)}
          onKeyDown={(e) => {
            if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
            const index = items.findIndex((i) => i.value === value);
            const next =
              items[(index + (e.key === "ArrowRight" ? 1 : -1) + items.length) % items.length];
            if (next) {
              onChange(next.value);
              const tabs =
                e.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
              tabs?.[items.indexOf(next)]?.focus();
            }
          }}
        >
          {item.label}
          {item.count !== undefined ? <span className="k-count">{item.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

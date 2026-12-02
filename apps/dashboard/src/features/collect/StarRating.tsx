import { Star } from "lucide-react";
import { useId, useState } from "react";

/** Five radio buttons drawn as stars. Arrow keys move between them like any radio group. */
export function StarRating({
  legend,
  value,
  onChange,
  required,
  error,
}: {
  legend: string;
  value: number | null;
  onChange: (value: number | null) => void;
  required?: boolean;
  error?: string | undefined;
}) {
  const name = useId();
  const [hover, setHover] = useState<number | null>(null);
  const shown = hover ?? value ?? 0;
  return (
    <fieldset className="stars-input" aria-required={required || undefined}>
      <legend className="stars-input__legend">{legend}</legend>
      <div className="stars-input__row" onMouseLeave={() => setHover(null)}>
        {[1, 2, 3, 4, 5].map((n) => (
          <label
            key={n}
            className="stars-input__star"
            data-on={n <= shown || undefined}
            onMouseEnter={() => setHover(n)}
          >
            <input
              type="radio"
              name={name}
              value={n}
              checked={value === n}
              aria-label={`${n} ${n === 1 ? "star" : "stars"}`}
              onChange={() => onChange(n)}
            />
            <Star aria-hidden="true" />
          </label>
        ))}
        {value && !required ? (
          <button type="button" className="stars-input__clear" onClick={() => onChange(null)}>
            Clear
          </button>
        ) : null}
      </div>
      {error ? (
        <p className="k-field__error" role="alert">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

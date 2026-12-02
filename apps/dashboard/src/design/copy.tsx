import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";
import { Button, cls } from "./controls";
import { useToast } from "./toast";

/** A read-only value people need to paste somewhere else, with a Copy button. */
export function CopyField({
  label,
  value,
  multiline = false,
  className,
}: {
  label: string;
  value: string;
  multiline?: boolean;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  const toast = useToast();

  useEffect(() => {
    if (!copied) return;
    const id = window.setTimeout(() => setCopied(false), 1500);
    return () => window.clearTimeout(id);
  }, [copied]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch {
      toast.error("Couldn't reach the clipboard. Select the text and copy it yourself.");
    }
  };

  return (
    <div className={cls("k-copy", className)}>
      {multiline ? (
        <textarea
          className="k-textarea"
          readOnly
          aria-label={label}
          value={value}
          rows={Math.max(2, value.split("\n").length)}
          onFocus={(e) => e.currentTarget.select()}
        />
      ) : (
        <input
          className="k-input"
          readOnly
          aria-label={label}
          value={value}
          onFocus={(e) => e.currentTarget.select()}
        />
      )}
      <Button onClick={copy} aria-label={`Copy ${label.toLowerCase()}`}>
        {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
        {copied ? "Copied" : "Copy"}
      </Button>
    </div>
  );
}

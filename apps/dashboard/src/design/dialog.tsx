import { X } from "lucide-react";
import { useEffect, useId, useRef, type FormEvent, type ReactNode } from "react";
import { Button } from "./controls";

/**
 * A modal built on the native <dialog>, so focus is trapped and Escape closes it without
 * extra code. Render it only while open; it opens itself on mount.
 */
export function Dialog({
  title,
  description,
  onClose,
  onSubmit,
  footer,
  children,
  wide = false,
}: {
  title: ReactNode;
  description?: ReactNode;
  onClose: () => void;
  /** When set, the body is a form and Enter submits it. */
  onSubmit?: (e: FormEvent<HTMLFormElement>) => void;
  footer?: ReactNode;
  children?: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (typeof dialog.showModal === "function" && !dialog.open) dialog.showModal();
    const onCancel = (e: Event) => {
      e.preventDefault();
      closeRef.current();
    };
    dialog.addEventListener("cancel", onCancel);
    return () => dialog.removeEventListener("cancel", onCancel);
  }, []);

  const content = (
    <>
      <header className="k-dialog__head">
        <div>
          <h2 className="k-dialog__title" id={titleId}>
            {title}
          </h2>
          {description ? <p className="k-panel__desc">{description}</p> : null}
        </div>
        <Button tone="quiet" icon size="sm" aria-label="Close" onClick={onClose}>
          <X aria-hidden="true" />
        </Button>
      </header>
      {children ? <div className="k-dialog__body">{children}</div> : null}
      {footer ? <footer className="k-dialog__foot">{footer}</footer> : null}
    </>
  );

  return (
    <dialog
      ref={ref}
      className="k-dialog"
      aria-labelledby={titleId}
      style={wide ? { width: "min(720px, calc(100vw - 24px))" } : undefined}
    >
      {onSubmit ? (
        <form
          className="k-dialog__form"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit(e);
          }}
        >
          {content}
        </form>
      ) : (
        <div className="k-dialog__form">{content}</div>
      )}
    </dialog>
  );
}

/** "Are you sure?" for actions that can't be undone. */
export function ConfirmDialog({
  title,
  children,
  confirmLabel,
  busy,
  onConfirm,
  onClose,
}: {
  title: ReactNode;
  children: ReactNode;
  confirmLabel: string;
  busy?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog
      title={title}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button tone="danger" busy={busy} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div>{children}</div>
    </Dialog>
  );
}

import { useEffect, useId, useRef, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { MdClose } from "react-icons/md";

interface Props {
  open: boolean;
  onClose: () => void;
  title: string;
  width?: number;
  children: ReactNode;
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * O'ng tomondan chiqadigan panel. Yopiq holatda butunlay yashiriladi (soya ham ko'rinmaydi),
 * Esc bosilganda va fonga bosilganda yopiladi. Telefonda ekran kengligidan oshmaydi: `min(width, 100vw)`.
 * Ochilganda fokus panelga o'tadi, Tab panel ichida aylanadi, yopilganda fokus avvalgi elementga qaytadi.
 * Stillar src/index.css dagi `.rd-*` sinflarida.
 */
export const RightDrawer = ({ open, onClose, title, width = 460, children }: Props) => {
  const titleId = useId();
  const panelRef = useRef<HTMLElement>(null);

  // onClose ko'pincha har renderda yangi funksiya — listener qayta ulanmasligi uchun ref orqali chaqiramiz
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; });

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onCloseRef.current(); };
    document.addEventListener("keydown", onKey);

    const previouslyFocused = document.activeElement as HTMLElement | null;
    const raf = requestAnimationFrame(() => panelRef.current?.focus({ preventScroll: true }));

    return () => {
      document.removeEventListener("keydown", onKey);
      cancelAnimationFrame(raf);
      previouslyFocused?.focus?.({ preventScroll: true });
    };
  }, [open]);

  const trapTab = (e: ReactKeyboardEvent<HTMLElement>) => {
    if (e.key !== "Tab" || !panelRef.current) return;
    const nodes = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
    if (nodes.length === 0) return;
    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    const active = document.activeElement;
    if (e.shiftKey && (active === first || active === panelRef.current)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    }
  };

  return (
    <>
      <div className="rd-backdrop" data-open={open} onClick={onClose} aria-hidden />
      <aside
        ref={panelRef}
        className="rd-panel"
        data-open={open}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-hidden={!open}
        tabIndex={-1}
        onKeyDown={trapTab}
        style={{ "--rd-width": `${width}px` } as CSSProperties}
      >
        <div className="rd-head">
          <h2 id={titleId} className="rd-title">{title}</h2>
          <button type="button" className="rd-close" onClick={onClose} aria-label="Close">
            <MdClose size={22} />
          </button>
        </div>
        <div className="rd-body">{children}</div>
      </aside>
    </>
  );
};

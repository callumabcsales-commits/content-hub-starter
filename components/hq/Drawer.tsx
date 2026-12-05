'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

export type DrawerProps = {
  open: boolean;
  onClose: () => void;
  /** Serif heading at the top of the drawer. */
  title?: ReactNode;
  children: ReactNode;
  /** Accessible name when there is no visible title. */
  label?: string;
};

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

/**
 * The right-side glass drawer for long content (THEME.md rule 5). Rendered in a portal on <body>
 * so no glass parent (backdrop-filter) can trap it. Esc and the Close button close it; focus moves
 * in on open, Tab stays inside, and focus returns to what opened it on close.
 */
export function Drawer({ open, onClose, title, children, label }: DrawerProps) {
  const panel = useRef<HTMLElement>(null);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  // Latest close handler in a ref, so a re-render with a new onClose doesn't re-run the effect
  // (which would steal focus back to Close).
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    panel.current?.querySelector<HTMLElement>('.hq-drawer-x')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeRef.current();
        return;
      }
      if (e.key !== 'Tab' || !panel.current) return;
      const els = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
      if (els.length === 0) return;
      const first = els[0];
      const last = els[els.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      opener?.focus?.();
    };
  }, [open]);

  if (!mounted || !open) return null;
  return createPortal(
    <aside ref={panel} role="dialog" aria-modal="true" aria-label={label ?? (typeof title === 'string' ? title : undefined)} className="hq-glass hq-drawer">
      <button type="button" className="hq-drawer-x" onClick={onClose}>
        Close
      </button>
      {title != null && <h2 className="hq-drawer-title serif">{title}</h2>}
      <div className="hq-drawer-body">{children}</div>
    </aside>,
    document.body,
  );
}

import { useCallback, useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';

const PANEL_GAP = 6;
const VIEWPORT_MARGIN = 8;

/**
 * Fixed-position popover behavior for multi-select listboxes. The panel is
 * rendered in a portal so scrollable modal bodies never clip it or grow an
 * outer scrollbar when the options open.
 */
export function useFloatingListbox({
  open,
  onClose,
  triggerRef,
  rootRef,
}: {
  readonly open: boolean;
  readonly onClose: (returnFocus: boolean) => void;
  readonly triggerRef: RefObject<HTMLElement | null>;
  readonly rootRef: RefObject<HTMLElement | null>;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<CSSProperties | null>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  const updatePosition = useCallback((): void => {
    const trigger = triggerRef.current;
    if (trigger === null) return;
    const rect = trigger.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const width = Math.max(220, Math.min(rect.width, viewportWidth - VIEWPORT_MARGIN * 2));
    const left = Math.max(VIEWPORT_MARGIN, Math.min(rect.left, viewportWidth - width - VIEWPORT_MARGIN));
    const spaceBelow = viewportHeight - rect.bottom - PANEL_GAP - VIEWPORT_MARGIN;
    const spaceAbove = rect.top - PANEL_GAP - VIEWPORT_MARGIN;
    const openUp = spaceBelow < 180 && spaceAbove > spaceBelow;
    const maxHeight = Math.max(120, Math.min(260, openUp ? spaceAbove : spaceBelow));
    setStyle({
      position: 'fixed',
      left,
      width,
      maxHeight,
      zIndex: 1600,
      right: 'auto',
      ...(openUp
        ? { bottom: viewportHeight - rect.top + PANEL_GAP, top: 'auto' }
        : { top: rect.bottom + PANEL_GAP, bottom: 'auto' }),
    });
  }, [triggerRef]);

  useEffect(() => {
    if (!open) {
      setStyle(null);
      return undefined;
    }
    updatePosition();
    const onPointerDown = (event: MouseEvent): void => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (rootRef.current?.contains(target) === true || panelRef.current?.contains(target) === true) return;
      closeRef.current(false);
    };
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      closeRef.current(true);
    };
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, rootRef, updatePosition]);

  return { panelRef, style };
}

import { useCallback, useEffect, useId, useRef, useState, type CSSProperties } from 'react';

/**
 * One row operation in a {@link DropdownMenu}. Hosts declare operations
 * as data, so menu contents can be added, removed, or reordered
 * independently of the menu component (open/closed principle); each
 * item's `onSelect` typically opens that operation's own dialog.
 */
export interface DropdownMenuItem {
  readonly id: string;
  readonly label: string;
  readonly disabled?: boolean;
  readonly danger?: boolean;
  readonly onSelect: () => void;
}

export interface DropdownMenuProps {
  /** Trigger text, also the menu's accessible name. */
  readonly label: string;
  readonly items: readonly DropdownMenuItem[];
  readonly disabled?: boolean;
  /** Extra class appended to the trigger button (host row-action styling). */
  readonly buttonClassName?: string;
}

const MENU_WIDTH = 220;
const MENU_GAP = 4;

/**
 * Compact operations menu: a trigger button opening a fixed-positioned
 * popup menu (fixed so table scroll containers cannot clip it). Closes
 * on selection, outside press, Tab away, or Escape (returning focus to
 * the trigger); ArrowUp/ArrowDown/Home/End move between items. Item
 * lists are host-supplied data — this component owns presentation and
 * focus behavior only.
 */
export function DropdownMenu({ label, items, disabled = false, buttonClassName }: DropdownMenuProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<CSSProperties | null>(null);
  const menuId = useId();

  const close = useCallback((returnFocus: boolean): void => {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  }, []);

  const openMenu = (): void => {
    const trigger = triggerRef.current;
    if (trigger === null) return;
    const rect = trigger.getBoundingClientRect();
    const estimatedHeight = items.length * 34 + 12;
    const left = Math.max(8, Math.min(rect.right - MENU_WIDTH, window.innerWidth - MENU_WIDTH - 8));
    const top = rect.bottom + MENU_GAP + estimatedHeight <= window.innerHeight
      ? rect.bottom + MENU_GAP
      : Math.max(8, rect.top - MENU_GAP - estimatedHeight);
    setPosition({ position: 'fixed', top, left, width: MENU_WIDTH });
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const firstItem = menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]:not(:disabled)');
    firstItem?.focus();
    const onPointerDown = (event: MouseEvent): void => {
      if (rootRef.current !== null && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onFocusIn = (event: FocusEvent): void => {
      if (rootRef.current !== null && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        close(true);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, close]);

  const onMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>): void => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' && event.key !== 'Home' && event.key !== 'End') return;
    event.preventDefault();
    const focusable = [...(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)') ?? [])];
    if (focusable.length === 0) return;
    const currentIndex = focusable.indexOf(document.activeElement as HTMLElement);
    let nextIndex: number;
    if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = focusable.length - 1;
    else if (event.key === 'ArrowDown') nextIndex = currentIndex < 0 ? 0 : (currentIndex + 1) % focusable.length;
    else nextIndex = currentIndex <= 0 ? focusable.length - 1 : currentIndex - 1;
    focusable[nextIndex]?.focus();
  };

  const selectItem = (item: DropdownMenuItem): void => {
    setOpen(false);
    item.onSelect();
  };

  return (
    <div className="ea-dropdown-menu-root" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className={`ea-button ea-dropdown-trigger${buttonClassName === undefined ? '' : ` ${buttonClassName}`}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        disabled={disabled}
        onClick={() => { if (open) close(false); else openMenu(); }}
      >
        <span>{label}</span>
        <span aria-hidden="true" className={`ea-dropdown-chevron${open ? ' is-open' : ''}`}>▾</span>
      </button>
      {open && position !== null ? (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label={label}
          className="ea-dropdown-menu"
          style={position}
          onKeyDown={onMenuKeyDown}
        >
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              role="menuitem"
              className={`ea-dropdown-item${item.danger === true ? ' is-danger' : ''}`}
              disabled={item.disabled === true}
              onClick={() => selectItem(item)}
            >
              {item.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

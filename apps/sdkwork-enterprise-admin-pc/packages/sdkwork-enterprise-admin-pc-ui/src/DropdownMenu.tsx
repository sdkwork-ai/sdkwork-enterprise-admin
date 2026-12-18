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
  /** Decorative leading glyph (aria-hidden), fixed-column aligned across items. */
  readonly icon?: string;
  readonly disabled?: boolean;
  readonly danger?: boolean;
  readonly onSelect: () => void;
}

export interface DropdownMenuProps {
  /** Trigger text, also the menu's accessible name. */
  readonly label: string;
  readonly items: readonly DropdownMenuItem[];
  readonly disabled?: boolean;
  /**
   * Open on hover (pointer enter) and close on leave, in addition to the
   * click toggle. Hover opening does not move focus into the menu, so a
   * pointer sweep across the trigger never steals keyboard focus; click
   * and keyboard opening keep the focus-first-item behavior.
   */
  readonly openOnHover?: boolean;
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
export function DropdownMenu({ label, items, disabled = false, openOnHover = false, buttonClassName }: DropdownMenuProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const hoverOpenRef = useRef(false);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<CSSProperties | null>(null);
  const menuId = useId();

  const close = useCallback((returnFocus: boolean): void => {
    hoverOpenRef.current = false;
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  }, []);

  const openMenu = (viaHover: boolean): void => {
    hoverOpenRef.current = viaHover;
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
    // Hover opening is a pointer preview only: never pull focus into the
    // menu (the pointer user may just be sweeping across the trigger).
    if (hoverOpenRef.current) return;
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
    close(false);
    item.onSelect();
    // Selection returns focus to the trigger; a dialog opened by the item
    // captures the trigger on mount and moves focus inside itself, so its
    // own close restores focus to the trigger instead of the removed item.
    triggerRef.current?.focus();
  };

  const handleMouseEnter = (): void => {
    if (!openOnHover || disabled || open) return;
    openMenu(true);
  };

  const handleMouseLeave = (): void => {
    if (!openOnHover || !hoverOpenRef.current) return;
    // Keep the menu while keyboard focus is inside it; the focusin
    // handler closes it once focus actually leaves.
    if (menuRef.current?.contains(document.activeElement)) return;
    hoverOpenRef.current = false;
    setOpen(false);
  };

  return (
    <div
      className="ea-dropdown-menu-root"
      ref={rootRef}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <button
        ref={triggerRef}
        type="button"
        className={`ea-button ea-dropdown-trigger${buttonClassName === undefined ? '' : ` ${buttonClassName}`}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        disabled={disabled}
        onClick={() => { if (open) close(false); else openMenu(false); }}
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
              {item.icon !== undefined ? <span aria-hidden="true" className="ea-dropdown-item-icon">{item.icon}</span> : null}
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

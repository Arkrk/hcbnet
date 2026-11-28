import * as React from 'react';
import { cn } from '@/lib/utils';

type PopoverSide = 'top' | 'bottom' | 'left' | 'right';
type PopoverAlign = 'start' | 'center' | 'end';

interface PopoverContextValue {
  open: boolean;
  popoverId: string;
  triggerRef: React.RefObject<HTMLElement | null>;
  contentRef: React.RefObject<HTMLDivElement | null>;
  openPopover: () => void;
  closePopover: () => void;
  togglePopover: () => void;
  handleTriggerClick: () => void;
  syncOpenState: (next: boolean) => void;
}

const PopoverContext = React.createContext<PopoverContextValue | null>(null);

let cachedDisplayTransitionSupport: boolean | undefined;

/**
 * ブラウザが `transition-behavior: allow-discrete` による `display` 離散トランジションを
 * 実際にサポートしているかをプローブ要素で検出する（CSS.supports が真でも遷移しない環境への対策）。
 *
 * @returns 離散 `display` トランジションが動作する場合は `true`
 */
function canTransitionDisplay(): boolean {
  if (cachedDisplayTransitionSupport !== undefined) {
    return cachedDisplayTransitionSupport;
  }
  if (
    typeof window === 'undefined' ||
    !window.CSS?.supports?.('transition-behavior', 'allow-discrete') ||
    !document.body
  ) {
    return false;
  }

  const probe = document.createElement('div');
  probe.style.cssText =
    'transition: display 1s allow-discrete !important; display: block; position: fixed; visibility: hidden; pointer-events: none;';
  document.body.appendChild(probe);
  getComputedStyle(probe).display;
  probe.style.display = 'none';
  cachedDisplayTransitionSupport = getComputedStyle(probe).display === 'block';
  probe.remove();
  return cachedDisplayTransitionSupport;
}

/**
 * Top Layer の退出アニメーションに必要な `overlay` および離散 `display` 遷移の両方が
 * ブラウザでネイティブサポートされているかを判定する。
 *
 * @returns ネイティブ Top Layer 退出トランジションに対応している場合は `true`
 */
function supportsTopLayerExit(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(window.CSS?.supports?.('overlay', 'auto')) && canTransitionDisplay();
}

/**
 * 現在の実行環境がネイティブの HTML Popover API（`showPopover` / `hidePopover`）を
 * サポートしているかどうかを判定する。
 *
 * @returns Popover API が利用可能であれば `true`
 */
function supportsNativePopover(): boolean {
  return (
    typeof HTMLElement !== 'undefined' &&
    Object.hasOwn(HTMLElement.prototype, 'popover')
  );
}

/**
 * 複数の React Ref を単一の要素へ安全に割り当てるためのコールバックRefを生成する。
 *
 * @param refs 合成対象の Ref 配列
 * @returns 各 Ref へ要素参照を伝播するコールバック関数
 */
function mergeRefs<T>(
  ...refs: Array<React.Ref<T> | undefined>
): React.RefCallback<T> {
  return (node) => {
    for (const ref of refs) {
      if (!ref) continue;
      if (typeof ref === 'function') {
        ref(node);
      } else {
        (ref as React.RefObject<T | null>).current = node;
      }
    }
  };
}

/**
 * 配下の `PopoverTrigger` / `PopoverContent` から `Popover` コンテキストを取得する内部フック。
 *
 * @returns Popover 状態と操作関数を含むコンテキスト値
 */
export function usePopoverContext(): PopoverContextValue {
  const ctx = React.useContext(PopoverContext);
  if (!ctx) {
    throw new Error('Popover コンポーネント配下で使用してください。');
  }
  return ctx;
}

export interface PopoverProps {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: React.ReactNode;
}

/**
 * 吹き出し風ポップオーバーの状態・開閉制御・ARIA関連付けを管理するルートコンテナ。
 * 制御モード（`open` + `onOpenChange`）と非制御モードの双方に対応する。
 * トリガー押下時のネイティブ light-dismiss とクリックトグルの競合を防ぎ、
 * 開いた状態でトリガーを再クリックした際に確実に閉じるよう制御する。
 *
 * @param props 開閉状態・変更コールバック・子要素を含むプロパティ
 * @returns Popover コンテキストプロバイダー
 */
export function Popover({
  open: controlledOpen,
  defaultOpen = false,
  onOpenChange,
  children,
}: PopoverProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = React.useState(defaultOpen);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : uncontrolledOpen;

  const openRef = React.useRef(open);
  openRef.current = open;

  const popoverId = React.useId();
  const triggerRef = React.useRef<HTMLElement | null>(null);
  const contentRef = React.useRef<HTMLDivElement | null>(null);

  // pointerdown 時点で開いていたかを記録し、light-dismiss 後の click による即再オープンを防ぐ
  const pointerDownOpenRef = React.useRef(false);
  const pointerResetTimerRef = React.useRef<number | null>(null);

  const syncOpenState = React.useCallback(
    (next: boolean) => {
      if (!isControlled) {
        setUncontrolledOpen(next);
      }
      onOpenChange?.(next);
    },
    [isControlled, onOpenChange],
  );

  const restoreFocusIfInside = React.useCallback(() => {
    const content = contentRef.current;
    const active = document.activeElement;
    if (content && active instanceof Node && content.contains(active)) {
      triggerRef.current?.focus({ preventScroll: true });
    }
  }, []);

  const openPopover = React.useCallback(() => {
    const el = contentRef.current;
    if (!el) {
      syncOpenState(true);
      return;
    }

    el.removeAttribute('data-closing');

    if (supportsNativePopover() && typeof el.showPopover === 'function') {
      if (!el.matches(':popover-open')) {
        el.showPopover();
      }
    } else {
      syncOpenState(true);
    }
  }, [syncOpenState]);

  const closePopover = React.useCallback(async () => {
    const el = contentRef.current;
    if (!el) {
      syncOpenState(false);
      return;
    }

    if (supportsNativePopover() && typeof el.hidePopover === 'function') {
      if (!el.matches(':popover-open')) return;

      if (!supportsTopLayerExit()) {
        el.setAttribute('data-closing', '');
        const animations = el.getAnimations({ subtree: true });
        if (animations.length > 0) {
          await Promise.race([
            Promise.allSettled(animations.map((a) => a.finished)),
            new Promise((resolve) => setTimeout(resolve, 400)),
          ]);
        }
        if (!el.hasAttribute('data-closing')) return;
        el.removeAttribute('data-closing');
      }

      if (el.matches(':popover-open')) {
        restoreFocusIfInside();
        el.hidePopover();
      }
      return;
    }

    el.setAttribute('data-closing', '');
    const animations = el.getAnimations({ subtree: true });
    if (animations.length > 0) {
      await Promise.race([
        Promise.allSettled(animations.map((a) => a.finished)),
        new Promise((resolve) => setTimeout(resolve, 400)),
      ]);
    }
    el.removeAttribute('data-closing');
    restoreFocusIfInside();
    syncOpenState(false);
  }, [restoreFocusIfInside, syncOpenState]);

  const togglePopover = React.useCallback(() => {
    const el = contentRef.current;
    const isCurrentlyOpen =
      el && supportsNativePopover()
        ? el.matches(':popover-open') && !el.hasAttribute('data-closing')
        : openRef.current;

    if (isCurrentlyOpen) {
      void closePopover();
    } else {
      openPopover();
    }
  }, [openPopover, closePopover]);

  const handleTriggerClick = React.useCallback(() => {
    if (pointerResetTimerRef.current !== null) {
      window.clearTimeout(pointerResetTimerRef.current);
      pointerResetTimerRef.current = null;
    }

    const el = contentRef.current;
    const isCurrentlyOpen =
      el && supportsNativePopover()
        ? el.matches(':popover-open') && !el.hasAttribute('data-closing')
        : openRef.current;

    if (pointerDownOpenRef.current) {
      pointerDownOpenRef.current = false;
      if (isCurrentlyOpen) {
        void closePopover();
      }
      return;
    }

    if (isCurrentlyOpen) {
      void closePopover();
    } else {
      openPopover();
    }
  }, [openPopover, closePopover]);

  React.useEffect(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;

    const handlePointerDown = () => {
      if (pointerResetTimerRef.current !== null) {
        window.clearTimeout(pointerResetTimerRef.current);
        pointerResetTimerRef.current = null;
      }
      const el = contentRef.current;
      const isCurrentlyOpen =
        el && supportsNativePopover()
          ? el.matches(':popover-open') && !el.hasAttribute('data-closing')
          : openRef.current;
      pointerDownOpenRef.current = Boolean(isCurrentlyOpen);
    };

    const handlePointerEnd = () => {
      if (pointerResetTimerRef.current !== null) {
        window.clearTimeout(pointerResetTimerRef.current);
      }
      pointerResetTimerRef.current = window.setTimeout(() => {
        pointerDownOpenRef.current = false;
        pointerResetTimerRef.current = null;
      }, 120);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Enter' || event.key === ' ') {
        pointerDownOpenRef.current = false;
      }
    };

    trigger.addEventListener('pointerdown', handlePointerDown, {
      capture: true,
    });
    trigger.addEventListener('keydown', handleKeyDown, { capture: true });
    window.addEventListener('pointerup', handlePointerEnd, { capture: true });
    window.addEventListener('pointercancel', handlePointerEnd, {
      capture: true,
    });

    return () => {
      trigger.removeEventListener('pointerdown', handlePointerDown, {
        capture: true,
      });
      trigger.removeEventListener('keydown', handleKeyDown, { capture: true });
      window.removeEventListener('pointerup', handlePointerEnd, {
        capture: true,
      });
      window.removeEventListener('pointercancel', handlePointerEnd, {
        capture: true,
      });
      if (pointerResetTimerRef.current !== null) {
        window.clearTimeout(pointerResetTimerRef.current);
      }
    };
  }, []);

  React.useEffect(() => {
    if (!isControlled) return;
    const el = contentRef.current;
    if (!el || !supportsNativePopover()) return;

    const nativeOpen = el.matches(':popover-open');
    if (controlledOpen && !nativeOpen) {
      el.removeAttribute('data-closing');
      el.showPopover();
    } else if (!controlledOpen && nativeOpen) {
      void closePopover();
    }
  }, [controlledOpen, isControlled, closePopover]);

  const value = React.useMemo<PopoverContextValue>(
    () => ({
      open,
      popoverId,
      triggerRef,
      contentRef,
      openPopover,
      closePopover,
      togglePopover,
      handleTriggerClick,
      syncOpenState,
    }),
    [
      open,
      popoverId,
      openPopover,
      closePopover,
      togglePopover,
      handleTriggerClick,
      syncOpenState,
    ],
  );

  return (
    <PopoverContext.Provider value={value}>{children}</PopoverContext.Provider>
  );
}

export interface PopoverTriggerProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  asChild?: boolean;
  children: React.ReactNode;
}

/**
 * ポップオーバーを開閉するトリガー要素。
 * `asChild` が指定された場合は子要素（例: 自作 `Button`）へ `ref`・クリック動作・キー操作・ARIA属性を合成する。
 *
 * @param props `asChild` 指定および標準ボタン属性
 * @returns トリガー要素
 */
export function PopoverTrigger({
  asChild = false,
  onClick,
  onKeyDown,
  children,
  ...props
}: PopoverTriggerProps) {
  const { open, popoverId, triggerRef, handleTriggerClick } =
    usePopoverContext();

  const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    onClick?.(event);
    if (!event.defaultPrevented) {
      handleTriggerClick();
    }
  };

  if (asChild && React.isValidElement(children)) {
    const child = children as React.ReactElement<Record<string, unknown>>;
    const existingRef = (child as unknown as { ref?: React.Ref<HTMLElement> })
      .ref;
    const childOnClick = child.props.onClick as
      | ((event: React.MouseEvent<HTMLElement>) => void)
      | undefined;
    const childOnKeyDown = child.props.onKeyDown as
      | ((event: React.KeyboardEvent<HTMLElement>) => void)
      | undefined;

    return React.cloneElement(child, {
      ...props,
      ref: mergeRefs(triggerRef, existingRef),
      'aria-expanded': open,
      'aria-controls': popoverId,
      'data-state': open ? 'open' : 'closed',
      onClick: (event: React.MouseEvent<HTMLElement>) => {
        childOnClick?.(event);
        onClick?.(event as React.MouseEvent<HTMLButtonElement>);
        if (!event.defaultPrevented) {
          handleTriggerClick();
        }
      },
      onKeyDown: (event: React.KeyboardEvent<HTMLElement>) => {
        childOnKeyDown?.(event);
        onKeyDown?.(event as React.KeyboardEvent<HTMLButtonElement>);
      },
    });
  }

  return (
    <button
      ref={triggerRef as React.RefObject<HTMLButtonElement | null>}
      type="button"
      aria-expanded={open}
      aria-controls={popoverId}
      data-state={open ? 'open' : 'closed'}
      onClick={handleClick}
      onKeyDown={onKeyDown}
      {...props}
    >
      {children}
    </button>
  );
}

export interface PopoverContentProps extends React.HTMLAttributes<HTMLDivElement> {
  side?: PopoverSide;
  align?: PopoverAlign;
  sideOffset?: number;
  collisionPadding?: number;
  showArrow?: boolean;
  arrowClassName?: string;
}

/**
 * 数値 `value` を `[min, max]` の範囲にクランプする補助関数。
 *
 * @param value 対象数値
 * @param min 下限値
 * @param max 上限値
 * @returns 範囲内に収められた数値
 */
function clamp(value: number, min: number, max: number): number {
  if (min > max) return min;
  return Math.min(Math.max(value, min), max);
}

/**
 * 吹き出し風デザインのポップオーバー本体。
 * Top Layer（Popover API）への昇格、画面端での自動反転配置、トリガー中心を指す矢印位置計算、
 * および `@starting-style` / `allow-discrete` による開閉アニメーションを提供する。
 *
 * @param props 配置方向・寄せ位置・矢印表示・スタイルクラスなどのプロパティ
 * @returns ポップオーバーパネル要素
 */
export function PopoverContent({
  side = 'bottom',
  align = 'center',
  sideOffset = 10,
  collisionPadding = 12,
  showArrow = true,
  className,
  arrowClassName,
  children,
  style,
  ...props
}: PopoverContentProps) {
  const { open, popoverId, triggerRef, contentRef, closePopover, syncOpenState } =
    usePopoverContext();
  const [resolvedSide, setResolvedSide] = React.useState<PopoverSide>(side);

  const updatePosition = React.useCallback(() => {
    const trigger = triggerRef.current;
    const content = contentRef.current;
    if (!trigger || !content) return;

    const vw = document.documentElement.clientWidth || window.innerWidth;
    const vh = document.documentElement.clientHeight || window.innerHeight;

    // 以前のleft値や縮小アニメーションの影響を排した状態で自然幅を計測する
    content.style.left = '0px';
    content.style.top = '0px';
    content.style.maxWidth = `${Math.max(120, vw - collisionPadding * 2)}px`;

    const tRect = trigger.getBoundingClientRect();
    const width = content.offsetWidth;
    const height = content.offsetHeight;
    if (!width || !height) return;

    // 矢印の底辺が角丸の曲線部分と重なって枠線が途切れないよう、実角丸半径 + 矢印半幅以上の余白を確保する
    const cornerRadius =
      parseFloat(getComputedStyle(content).borderTopLeftRadius) || 14;
    const arrowMargin = Math.ceil(cornerRadius + 8);

    let actualSide: PopoverSide = side;
    if (
      side === 'bottom' &&
      tRect.bottom + sideOffset + height > vh - collisionPadding &&
      tRect.top - sideOffset - height >= collisionPadding
    ) {
      actualSide = 'top';
    } else if (
      side === 'top' &&
      tRect.top - sideOffset - height < collisionPadding &&
      tRect.bottom + sideOffset + height <= vh - collisionPadding
    ) {
      actualSide = 'bottom';
    } else if (
      side === 'right' &&
      tRect.right + sideOffset + width > vw - collisionPadding &&
      tRect.left - sideOffset - width >= collisionPadding
    ) {
      actualSide = 'left';
    } else if (
      side === 'left' &&
      tRect.left - sideOffset - width < collisionPadding &&
      tRect.right + sideOffset + width <= vw - collisionPadding
    ) {
      actualSide = 'right';
    }

    let left = 0;
    let top = 0;

    if (actualSide === 'bottom' || actualSide === 'top') {
      top =
        actualSide === 'bottom'
          ? tRect.bottom + sideOffset
          : tRect.top - sideOffset - height;
      top = clamp(top, collisionPadding, vh - height - collisionPadding);

      if (align === 'start') {
        left = tRect.left;
      } else if (align === 'end') {
        left = tRect.right - width;
      } else {
        left = tRect.left + tRect.width / 2 - width / 2;
      }
      left = clamp(left, collisionPadding, vw - width - collisionPadding);

      const triggerCenterX = tRect.left + tRect.width / 2;
      const safeXMargin = Math.min(arrowMargin, width / 2);
      const arrowX = clamp(
        triggerCenterX - left,
        safeXMargin,
        width - safeXMargin,
      );
      const originY = actualSide === 'bottom' ? '0px' : '100%';
      const enterY = actualSide === 'bottom' ? '-5px' : '5px';

      content.style.setProperty('--popover-arrow-x', `${arrowX}px`);
      content.style.setProperty('--popover-origin', `${arrowX}px ${originY}`);
      content.style.setProperty('--popover-enter-x', '0px');
      content.style.setProperty('--popover-enter-y', enterY);
    } else {
      left =
        actualSide === 'right'
          ? tRect.right + sideOffset
          : tRect.left - sideOffset - width;
      left = clamp(left, collisionPadding, vw - width - collisionPadding);

      if (align === 'start') {
        top = tRect.top;
      } else if (align === 'end') {
        top = tRect.bottom - height;
      } else {
        top = tRect.top + tRect.height / 2 - height / 2;
      }
      top = clamp(top, collisionPadding, vh - height - collisionPadding);

      const triggerCenterY = tRect.top + tRect.height / 2;
      const safeYMargin = Math.min(arrowMargin, height / 2);
      const arrowY = clamp(
        triggerCenterY - top,
        safeYMargin,
        height - safeYMargin,
      );
      const originX = actualSide === 'right' ? '0px' : '100%';
      const enterX = actualSide === 'right' ? '-5px' : '5px';

      content.style.setProperty('--popover-arrow-y', `${arrowY}px`);
      content.style.setProperty('--popover-origin', `${originX} ${arrowY}px`);
      content.style.setProperty('--popover-enter-x', enterX);
      content.style.setProperty('--popover-enter-y', '0px');
    }

    content.style.left = `${left}px`;
    content.style.top = `${top}px`;
    setResolvedSide(actualSide);
  }, [align, collisionPadding, contentRef, side, sideOffset, triggerRef]);

  React.useEffect(() => {
    const el = contentRef.current;
    if (!el) return;

    if (supportsNativePopover()) {
      el.setAttribute('popover', 'auto');
    } else {
      el.removeAttribute('popover');
    }

    const handleBeforeToggle = (event: Event) => {
      const toggleEvent = event as ToggleEvent;
      if (toggleEvent.newState === 'open') {
        el.removeAttribute('data-closing');
        requestAnimationFrame(() => updatePosition());
      }
    };

    const handleToggle = (event: Event) => {
      const toggleEvent = event as ToggleEvent;
      const isNowOpen = toggleEvent.newState === 'open';
      syncOpenState(isNowOpen);
      if (isNowOpen) {
        updatePosition();
      } else if (
        document.activeElement instanceof Node &&
        el.contains(document.activeElement)
      ) {
        triggerRef.current?.focus({ preventScroll: true });
      }
    };

    el.addEventListener('beforetoggle', handleBeforeToggle);
    el.addEventListener('toggle', handleToggle);
    return () => {
      el.removeEventListener('beforetoggle', handleBeforeToggle);
      el.removeEventListener('toggle', handleToggle);
    };
  }, [contentRef, syncOpenState, triggerRef, updatePosition]);

  React.useLayoutEffect(() => {
    if (!open) return;
    updatePosition();

    const handleReposition = () => updatePosition();
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, { passive: true });
    return () => {
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition);
    };
  }, [open, updatePosition]);

  React.useEffect(() => {
    if (!open || supportsNativePopover()) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (
        contentRef.current?.contains(target) ||
        triggerRef.current?.contains(target)
      ) {
        return;
      }
      void closePopover();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        void closePopover();
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, closePopover, contentRef, triggerRef]);

  const arrowPositionStyle: React.CSSProperties =
    resolvedSide === 'bottom' || resolvedSide === 'top'
      ? { left: 'var(--popover-arrow-x, 50%)' }
      : { top: 'var(--popover-arrow-y, 50%)' };

  return (
    <div
      ref={contentRef}
      id={popoverId}
      data-slot="popover-content"
      data-ui-popover=""
      data-open={open ? 'true' : 'false'}
      data-side={resolvedSide}
      style={style}
      className={cn(
        'z-50 rounded-xl border border-border bg-popover text-popover-foreground shadow-popover outline-none',
        className,
      )}
      {...props}
    >
      {showArrow && (
        <span
          aria-hidden="true"
          data-side={resolvedSide}
          style={arrowPositionStyle}
          className={cn(
            'pointer-events-none absolute z-0 size-2.5 bg-popover border-border',
            'data-[side=bottom]:-top-[5.5px] data-[side=bottom]:-translate-x-1/2 data-[side=bottom]:rotate-45 data-[side=bottom]:border-t data-[side=bottom]:border-l',
            'data-[side=top]:-bottom-[5.5px] data-[side=top]:-translate-x-1/2 data-[side=top]:rotate-45 data-[side=top]:border-r data-[side=top]:border-b',
            'data-[side=right]:-left-[5.5px] data-[side=right]:-translate-y-1/2 data-[side=right]:rotate-45 data-[side=right]:border-b data-[side=right]:border-l',
            'data-[side=left]:-right-[5.5px] data-[side=left]:-translate-y-1/2 data-[side=left]:rotate-45 data-[side=left]:border-t data-[side=left]:border-r',
            arrowClassName,
          )}
        />
      )}
      <div className="relative z-10 rounded-[inherit] bg-popover">
        {children}
      </div>
    </div>
  );
}

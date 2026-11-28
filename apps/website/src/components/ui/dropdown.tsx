import * as React from 'react';
import type { IconProps, IconWeight } from 'reicon-react';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
  usePopoverContext,
  type PopoverContentProps,
  type PopoverTriggerProps,
} from '@/components/ui/popover';
import { cn } from '@/lib/utils';

export type DropdownMode = 'toggle' | 'menu';
export type DropdownItemVariant = 'default' | 'destructive';
export type DropdownIcon =
  | React.ComponentType<IconProps>
  | React.ReactElement<IconProps>;

interface DropdownContextValue {
  mode: DropdownMode;
  columns: number;
  value?: string;
  onValueChange?: (value: string) => void;
  closeOnSelect: boolean;
  iconSize: number;
  label?: string;
}

const DropdownContext = React.createContext<DropdownContextValue | null>(null);

/**
 * 配下のサブコンポーネントから `Dropdown` のモード・列数・選択状態コンテキストを取得する内部フック。
 *
 * @returns Dropdown の設定および選択状態を含むコンテキスト値
 */
export function useDropdownContext(): DropdownContextValue {
  const ctx = React.useContext(DropdownContext);
  if (!ctx) {
    throw new Error('Dropdown コンポーネント配下で使用してください。');
  }
  return ctx;
}

export interface DropdownProps {
  mode?: DropdownMode;
  columns?: number;
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  closeOnSelect?: boolean;
  iconSize?: number;
  'aria-label'?: string;
  children: React.ReactNode;
}

/**
 * トグル型（ラジオグループ風の選択グリッド）とメニュー型（通常のアクション一覧・グリッドメニュー）を
 * 単一APIに統合した再利用可能なドロップダウンコンポーネント。
 * `mode` で振る舞いと見た目を切り替え、`columns` で1行あたりの項目数（超過時は自動で次行へ折り返し）を指定できる。
 *
 * @param props モード・列数・選択値・開閉制御・子要素などのプロパティ
 * @returns ドロップダウンのルートコンテナ
 */
export function Dropdown({
  mode = 'menu',
  columns,
  value: controlledValue,
  defaultValue,
  onValueChange,
  open,
  defaultOpen,
  onOpenChange,
  closeOnSelect = true,
  iconSize,
  'aria-label': ariaLabel,
  children,
}: DropdownProps) {
  const [uncontrolledValue, setUncontrolledValue] = React.useState<
    string | undefined
  >(defaultValue);
  const isValueControlled = controlledValue !== undefined;
  const resolvedValue = isValueControlled ? controlledValue : uncontrolledValue;

  const resolvedColumns = Math.max(
    1,
    Math.floor(columns ?? (mode === 'toggle' ? 3 : 1)),
  );
  const resolvedIconSize = iconSize ?? (mode === 'toggle' ? 22 : 16);

  const handleValueChange = React.useCallback(
    (next: string) => {
      if (!isValueControlled) {
        setUncontrolledValue(next);
      }
      onValueChange?.(next);
    },
    [isValueControlled, onValueChange],
  );

  const contextValue = React.useMemo<DropdownContextValue>(
    () => ({
      mode,
      columns: resolvedColumns,
      value: resolvedValue,
      onValueChange: handleValueChange,
      closeOnSelect,
      iconSize: resolvedIconSize,
      label: ariaLabel,
    }),
    [
      mode,
      resolvedColumns,
      resolvedValue,
      handleValueChange,
      closeOnSelect,
      resolvedIconSize,
      ariaLabel,
    ],
  );

  return (
    <DropdownContext.Provider value={contextValue}>
      <Popover open={open} defaultOpen={defaultOpen} onOpenChange={onOpenChange}>
        {children}
      </Popover>
    </DropdownContext.Provider>
  );
}

export type DropdownTriggerProps = PopoverTriggerProps;

/**
 * ドロップダウンを開閉するトリガーボタン。
 * `mode === 'menu'` の場合のみ `aria-haspopup="menu"` を付与し、
 * `ArrowDown` キー押下時にはドロップダウンを開いて先頭または選択中アイテムへフォーカスを移す。
 *
 * @param props `PopoverTrigger` 互換プロパティ
 * @returns ドロップダウントリガー要素
 */
export function DropdownTrigger({
  onKeyDown,
  ...props
}: DropdownTriggerProps) {
  const { mode } = useDropdownContext();
  const { open, contentRef, openPopover } = usePopoverContext();

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    onKeyDown?.(event);
    if (event.defaultPrevented) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!open) {
        openPopover();
      }
      requestAnimationFrame(() => {
        const container = contentRef.current;
        if (!container) return;
        const preferred =
          (container.querySelector(
            '[data-slot="dropdown-item"][aria-checked="true"]:not([disabled])',
          ) as HTMLElement | null) ??
          (container.querySelector(
            '[data-slot="dropdown-item"]:not([disabled])',
          ) as HTMLElement | null);
        preferred?.focus();
      });
    }
  };

  return (
    <PopoverTrigger
      aria-haspopup={mode === 'menu' ? 'menu' : undefined}
      onKeyDown={handleKeyDown}
      {...props}
    />
  );
}

export interface DropdownContentProps extends PopoverContentProps {
  columns?: number;
}

/**
 * ドロップダウン内部のグリッド本体。
 * `columns` で指定された1行あたりの列数に基づき、項目が超過した場合は自動で複数行に展開する。
 * 矢印キー・`Home` / `End` によるフォーカス移動と、`DropdownItem` へのグリッド位置情報付与を行う。
 *
 * @param props 配置設定・列数上書き・子要素などのプロパティ
 * @returns ドロップダウンパネル要素
 */
export function DropdownContent({
  columns: columnsOverride,
  className,
  children,
  onKeyDown,
  ...props
}: DropdownContentProps) {
  const { mode, columns: rootColumns, label } = useDropdownContext();
  const { closePopover } = usePopoverContext();
  const gridRef = React.useRef<HTMLDivElement | null>(null);

  const columns = Math.max(1, Math.floor(columnsOverride ?? rootColumns));

  // Direct DropdownItem 子要素の総数を数え、各セルへインデックス情報を渡して外枠角丸を自動計算する
  const childArray = React.Children.toArray(children);
  const itemTotal = childArray.reduce<number>((acc, child) => {
    if (
      React.isValidElement(child) &&
      (child.type as { displayName?: string }).displayName === 'DropdownItem'
    ) {
      return acc + 1;
    }
    return acc;
  }, 0);

  let runningIndex = 0;
  const enhancedChildren = childArray.map((child) => {
    if (
      React.isValidElement(child) &&
      (child.type as { displayName?: string }).displayName === 'DropdownItem'
    ) {
      const currentIndex = runningIndex++;
      return React.cloneElement(
        child as React.ReactElement<{
          _gridIndex?: number;
          _gridTotal?: number;
          _columns?: number;
        }>,
        {
          _gridIndex: currentIndex,
          _gridTotal: itemTotal,
          _columns: columns,
        },
      );
    }
    return child;
  });

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(event);
    if (event.defaultPrevented) return;

    const container = gridRef.current;
    if (!container) return;

    if (event.key === 'Tab') {
      void closePopover();
      return;
    }

    const keys = [
      'ArrowRight',
      'ArrowLeft',
      'ArrowDown',
      'ArrowUp',
      'Home',
      'End',
    ];
    if (!keys.includes(event.key)) return;

    const items = Array.from(
      container.querySelectorAll<HTMLElement>(
        '[data-slot="dropdown-item"]:not([disabled]):not([aria-disabled="true"])',
      ),
    );
    if (items.length === 0) return;

    const currentIndex = items.indexOf(document.activeElement as HTMLElement);
    if (currentIndex === -1) return;

    event.preventDefault();

    const totalRows = Math.ceil(items.length / columns);
    let nextIndex = currentIndex;

    if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = items.length - 1;
    } else if (event.key === 'ArrowRight') {
      nextIndex = (currentIndex + 1) % items.length;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (currentIndex - 1 + items.length) % items.length;
    } else if (event.key === 'ArrowDown') {
      if (totalRows <= 1 || columns === 1) {
        nextIndex = (currentIndex + 1) % items.length;
      } else {
        const candidate = currentIndex + columns;
        nextIndex = candidate < items.length ? candidate : currentIndex % columns;
      }
    } else if (event.key === 'ArrowUp') {
      if (totalRows <= 1 || columns === 1) {
        nextIndex = (currentIndex - 1 + items.length) % items.length;
      } else {
        const candidate = currentIndex - columns;
        if (candidate >= 0) {
          nextIndex = candidate;
        } else {
          const col = currentIndex % columns;
          const lastInCol = (totalRows - 1) * columns + col;
          nextIndex =
            lastInCol < items.length
              ? lastInCol
              : Math.max(0, lastInCol - columns);
        }
      }
    }

    items[nextIndex]?.focus();
  };

  const gridStyle = {
    gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
    '--dropdown-cell-min':
      mode === 'toggle'
        ? `min(78px, calc((100vw - 3rem) / ${columns}))`
        : `min(76px, calc((100vw - 3rem) / ${columns}))`,
  } as React.CSSProperties;

  return (
    <PopoverContent className={className} {...props}>
      <div
        ref={gridRef}
        role={mode === 'toggle' ? 'radiogroup' : 'menu'}
        aria-label={label}
        data-slot="dropdown-content"
        data-mode={mode}
        onKeyDown={handleKeyDown}
        style={gridStyle}
        className={cn(
          'grid p-1',
          mode === 'toggle'
            ? 'gap-0.5 [--dropdown-tile-radius:calc(var(--radius-xl)-4px)]'
            : columns > 1
              ? 'gap-1'
              : 'min-w-[168px] gap-0.5',
        )}
      >
        {enhancedChildren}
      </div>
    </PopoverContent>
  );
}

/**
 * 項目に渡された Reicon アイコンコンポーネントまたは要素へ、
 * 選択状態に応じた `weight`（選択中は `'Filled'`、非選択時は `'Outline'`）とサイズを注入して描画する。
 *
 * @param icon Reicon コンポーネントまたは JSX 要素
 * @param size アイコンサイズ（px）
 * @param weight 描画ウェイト（`'Filled'` または `'Outline'`）
 * @returns 描画されたアイコン要素または `null`
 */
function renderDropdownIcon(
  icon: DropdownIcon | undefined,
  size: number,
  weight: IconWeight,
): React.ReactNode {
  if (!icon) return null;

  if (React.isValidElement(icon)) {
    return React.cloneElement(icon, {
      size: icon.props.size ?? size,
      weight,
    });
  }

  const IconComponent = icon;
  return <IconComponent size={size} weight={weight} />;
}

/**
 * グリッド内のセル位置（行・列）と総数から、ポップオーバー外枠に沿う4隅の角丸クラスを算出する。
 *
 * @param index 0始まりのセルインデックス
 * @param total セル総数
 * @param columns 1行あたりの列数
 * @returns 外枠に接する角のみを丸める Tailwind CSS クラス文字列
 */
function getGridCornerRadiusClass(
  index: number | undefined,
  total: number | undefined,
  columns: number,
): string {
  if (index === undefined || total === undefined || total <= 0) {
    return 'rounded-[var(--dropdown-tile-radius)]';
  }

  const row = Math.floor(index / columns);
  const col = index % columns;
  const totalRows = Math.ceil(total / columns);

  const isTopLeft = row === 0 && col === 0;
  const isTopRight = row === 0 && (col === columns - 1 || index === total - 1);
  const isBottomLeft = row === totalRows - 1 && col === 0;
  const isBottomRight = index === total - 1;

  return cn(
    'rounded-none',
    isTopLeft && 'rounded-tl-[var(--dropdown-tile-radius)]',
    isTopRight && 'rounded-tr-[var(--dropdown-tile-radius)]',
    isBottomLeft && 'rounded-bl-[var(--dropdown-tile-radius)]',
    isBottomRight && 'rounded-br-[var(--dropdown-tile-radius)]',
  );
}

export interface DropdownItemProps {
  value?: string;
  selected?: boolean;
  icon?: DropdownIcon;
  iconSize?: number;
  variant?: DropdownItemVariant;
  shortcut?: React.ReactNode;
  href?: string;
  disabled?: boolean;
  onSelect?: (event: React.MouseEvent<HTMLElement>) => void;
  className?: string;
  children: React.ReactNode;
  /** 内部計算用: `DropdownContent` から自動注入される */
  _gridIndex?: number;
  /** 内部計算用: `DropdownContent` から自動注入される */
  _gridTotal?: number;
  /** 内部計算用: `DropdownContent` から自動注入される */
  _columns?: number;
}

/**
 * ドロップダウン内の個別項目。
 * `toggle` モードでは選択中アイコンを `weight="Filled"` で描画し、
 * 列数と行数に応じた角丸・選択色・`role="radio"` を自動適用する。
 * `menu` モードでは `role="menuitem"` のアクションボタンまたはリンクとして振る舞う。
 *
 * @param props 値・選択状態・アイコン・バリアント・選択時コールバック等
 * @returns ボタンまたはリンク要素
 */
export function DropdownItem({
  value,
  selected: selectedOverride,
  icon,
  iconSize: iconSizeOverride,
  variant = 'default',
  shortcut,
  href,
  disabled = false,
  onSelect,
  className,
  children,
  _gridIndex,
  _gridTotal,
  _columns,
}: DropdownItemProps) {
  const {
    mode,
    columns: contextColumns,
    value: rootValue,
    onValueChange,
    closeOnSelect,
    iconSize: contextIconSize,
  } = useDropdownContext();
  const { closePopover } = usePopoverContext();

  const columns = _columns ?? contextColumns;
  const isSelected =
    selectedOverride ??
    (mode === 'toggle' && value !== undefined && rootValue === value);

  const iconWeight: IconWeight = isSelected ? 'Filled' : 'Outline';
  const resolvedIconSize = iconSizeOverride ?? contextIconSize;

  const handleClick = (event: React.MouseEvent<HTMLElement>) => {
    if (disabled) {
      event.preventDefault();
      return;
    }

    onSelect?.(event);
    if (event.defaultPrevented) return;

    if (mode === 'toggle' && value !== undefined) {
      onValueChange?.(value);
    }

    if (closeOnSelect) {
      void closePopover();
    }
  };

  const sharedClassName = cn(
    'select-none transition-colors duration-150',
    'focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring',
    'motion-safe:transition-[color,background-color,transform] motion-safe:active:not-disabled:scale-[0.98]',
    disabled ? 'pointer-events-none cursor-not-allowed' : 'cursor-pointer',
    mode === 'toggle'
      ? [
          'flex min-w-[var(--dropdown-cell-min,78px)] flex-col items-center justify-center gap-1.5 px-2 sm:px-3 py-3 text-xs font-semibold',
          getGridCornerRadiusClass(_gridIndex, _gridTotal, columns),
          disabled
            ? 'bg-disabled text-disabled-foreground'
            : isSelected
              ? 'bg-primary text-primary-foreground hover:bg-primary-hover active:bg-primary-active'
              : 'bg-secondary text-secondary-foreground hover:bg-secondary-hover active:bg-secondary-active',
        ]
      : [
          columns > 1
            ? 'flex min-w-[var(--dropdown-cell-min,76px)] flex-col items-center justify-center gap-1.5 rounded-lg px-2 sm:px-3 py-2.5 text-xs font-medium'
            : 'flex w-full items-center justify-start gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm font-medium',
          disabled
            ? 'bg-transparent text-disabled-foreground'
            : variant === 'destructive'
              ? 'bg-transparent text-destructive hover:bg-destructive/10 active:bg-destructive/20'
              : isSelected
                ? 'bg-accent text-accent-foreground hover:bg-accent-hover active:bg-accent-active'
                : 'bg-transparent text-popover-foreground hover:bg-accent-hover hover:text-accent-foreground active:bg-accent-active',
        ],
    className,
  );

  const innerContent = (
    <>
      {renderDropdownIcon(icon, resolvedIconSize, iconWeight)}
      <span className="leading-none">{children}</span>
      {shortcut && mode === 'menu' && columns === 1 && (
        <span
          aria-hidden="true"
          className="ml-auto text-xs text-muted-foreground"
        >
          {shortcut}
        </span>
      )}
    </>
  );

  if (href && mode === 'menu' && !disabled) {
    return (
      <a
        href={href}
        role="menuitem"
        data-slot="dropdown-item"
        data-selected={isSelected ? 'true' : 'false'}
        onClick={handleClick}
        className={sharedClassName}
      >
        {innerContent}
      </a>
    );
  }

  return (
    <button
      type="button"
      role={mode === 'toggle' ? 'radio' : 'menuitem'}
      aria-checked={mode === 'toggle' ? isSelected : undefined}
      disabled={disabled}
      data-slot="dropdown-item"
      data-selected={isSelected ? 'true' : 'false'}
      onClick={handleClick}
      className={sharedClassName}
    >
      {innerContent}
    </button>
  );
}

DropdownItem.displayName = 'DropdownItem';

export type DropdownSeparatorProps = React.HTMLAttributes<HTMLHRElement>;

/**
 * ドロップダウンメニュー項目間の区切り線。複数列レイアウト時も行全体を横断する。
 *
 * @param props 標準 `<hr>` 属性
 * @returns 区切り線要素
 */
export function DropdownSeparator({
  className,
  ...props
}: DropdownSeparatorProps) {
  return (
    <hr
      role="separator"
      data-slot="dropdown-separator"
      className={cn(
        'col-span-full my-1 border-0 border-t border-border',
        className,
      )}
      {...props}
    />
  );
}

export type DropdownLabelProps = React.HTMLAttributes<HTMLDivElement>;

/**
 * ドロップダウンメニュー内のグループ見出しラベル。複数列レイアウト時も行全体を横断する。
 *
 * @param props 標準 `<div>` 属性およびラベルテキスト
 * @returns グループ見出し要素
 */
export function DropdownLabel({
  className,
  ...props
}: DropdownLabelProps) {
  return (
    <div
      data-slot="dropdown-label"
      className={cn(
        'col-span-full px-2.5 py-1.5 text-xs font-semibold text-muted-foreground',
        className,
      )}
      {...props}
    />
  );
}

import * as React from 'react';
import {
  AddressCard,
  ChevronDown,
  CodeSquare,
  Devices,
  Feed,
  MedalStar,
  Menu,
  Notebook,
  type IconProps,
} from 'reicon-react';
import { cn } from '@/lib/utils';

interface FloatingNavItem {
  href: string;
  label: string;
  icon: React.ComponentType<IconProps>;
}

const FLOATING_NAV_ITEMS: readonly FloatingNavItem[] = [
  { href: '/blog', label: 'Blog', icon: Feed },
  { href: '/diary', label: 'Diary', icon: Notebook },
  { href: '/works', label: 'Works', icon: CodeSquare },
  { href: '/girls', label: 'Girls', icon: MedalStar },
  { href: '/gadgets', label: 'Gadgets', icon: Devices },
  { href: '/about', label: 'About', icon: AddressCard },
] as const;

export interface FloatingNavProps {
  currentPath?: string;
}

/**
 * 現在のページパスとナビゲーション項目のリンク先が一致するかを判定する。
 * 詳細ページ（例: `/blog/article-slug`）でも該当カテゴリをアクティブとみなす。
 *
 * @param currentPath 現在のURLパス
 * @param href ナビゲーション項目の遷移先パス
 * @returns 現在のページに該当する場合は `true`
 */
function isCurrentNavItem(currentPath: string, href: string): boolean {
  const normalizedCurrent = currentPath.replace(/\/+$/, '') || '/';
  const normalizedHref = href.replace(/\/+$/, '') || '/';
  return (
    normalizedCurrent === normalizedHref ||
    normalizedCurrent.startsWith(`${normalizedHref}/`)
  );
}

/**
 * 3列×2行のナビゲーションタイルに対して、外枠の左上・右上角丸クラスを返す。
 * 下部の角丸は全幅の閉じるボタンバーが担当するため、2行目は角丸なしとする。
 *
 * @param index 0始まりの項目インデックス
 * @returns 角丸用 Tailwind CSS クラス文字列
 */
function getTileCornerClass(index: number): string {
  if (index === 0) return 'rounded-tl-[14px] rounded-tr-none rounded-b-none';
  if (index === 2) return 'rounded-tr-[14px] rounded-tl-none rounded-b-none';
  return 'rounded-none';
}

/**
 * ページ下部中央にフローティング表示するナビゲーションメニュー。
 * 閉じた状態のピル型「MENU」ボタンをクリックすると、単一シェルがスプリングイージングで
 * 3列×2行のタイルグリッド＋下部の閉じるバーへと滑らかにモーフィング展開する。
 *
 * @param props 現在のURLパス（アクティブ項目のハイライト判定に使用）
 * @returns フローティングナビゲーションのJSX要素
 */
export function FloatingNav({ currentPath = '' }: FloatingNavProps) {
  const [open, setOpen] = React.useState(false);
  const [panelHeight, setPanelHeight] = React.useState<number>(250);

  const panelId = React.useId();
  const triggerRef = React.useRef<HTMLButtonElement | null>(null);
  const panelRef = React.useRef<HTMLDivElement | null>(null);
  const wasOpenRef = React.useRef(false);

  const openMenu = React.useCallback(() => {
    setOpen(true);
  }, []);

  const closeMenu = React.useCallback(() => {
    setOpen(false);
  }, []);

  // パネル内の実測高さにシェル上下ボーダー分（2px）を加算し、1pxの欠けもなく展開高さを一致させる
  React.useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;

    const measure = () => {
      const nextHeight = Math.ceil(panel.offsetHeight) + 2;
      if (nextHeight > 2) {
        setPanelHeight(nextHeight);
      }
    };

    measure();

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }

    const observer = new ResizeObserver(() => measure());
    observer.observe(panel);
    return () => observer.disconnect();
  }, []);

  // 開閉に応じたキーボード Escape 受付とフォーカス移動・復元
  React.useEffect(() => {
    if (open) {
      wasOpenRef.current = true;
      panelRef.current?.focus({ preventScroll: true });

      const handleKeyDown = (event: KeyboardEvent) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          closeMenu();
        }
      };

      document.addEventListener('keydown', handleKeyDown);
      return () => {
        document.removeEventListener('keydown', handleKeyDown);
      };
    }

    if (wasOpenRef.current) {
      wasOpenRef.current = false;
      triggerRef.current?.focus({ preventScroll: true });
    }
  }, [open, closeMenu]);

  const shellStyle = {
    '--nav-closed-w': '120px',
    '--nav-closed-h': '44px',
    '--nav-open-w': 'min(336px, calc(100dvw - 24px))',
    '--nav-open-h': `${panelHeight}px`,
  } as React.CSSProperties;

  return (
    <nav aria-label="フローティングナビゲーション">
      {/* 展開時の外側タップ受け止め用バックドロップ */}
      <div
        aria-hidden="true"
        data-floating-nav-backdrop=""
        data-open={open ? 'true' : 'false'}
        onClick={closeMenu}
        className="fixed inset-0 z-40 bg-black/15 backdrop-blur-[1.5px] dark:bg-black/45"
      />

      {/* 下部中央固定の単一モーフィング・シェル */}
      <div
        data-floating-nav-shell=""
        data-open={open ? 'true' : 'false'}
        style={shellStyle}
        className={cn(
          'fixed bottom-[max(2rem,env(safe-area-inset-bottom))] left-1/2 z-50 -translate-x-1/2 overflow-hidden border shadow-popover',
          open
            ? 'border-border bg-popover text-popover-foreground'
            : 'border-transparent bg-primary text-primary-foreground hover:bg-primary-hover',
        )}
      >
        {/* 閉じた状態: ピル型 MENU トリガーボタン */}
        <button
          ref={triggerRef}
          type="button"
          data-floating-nav-trigger=""
          aria-expanded={open}
          aria-controls={panelId}
          aria-hidden={open}
          tabIndex={open ? -1 : 0}
          inert={open}
          onClick={openMenu}
          className={cn(
            'absolute inset-0 flex h-full w-full cursor-pointer items-center justify-center gap-2 select-none',
            'text-sm font-medium',
            'focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-ring',
            'motion-safe:active:scale-[0.98]',
          )}
        >
          <span>Menu</span>
          <Menu size={18} aria-hidden="true" />
        </button>

        {/* 開いた状態: 3列×2行タイルグリッド + 下部フル幅クローズバー */}
        <div
          ref={panelRef}
          id={panelId}
          tabIndex={-1}
          data-floating-nav-panel=""
          aria-hidden={!open}
          inert={!open}
          style={{ width: 'calc(var(--nav-open-w) - 2px)' }}
          className="absolute bottom-0 left-1/2 p-1.5 outline-none"
        >
          <ul className="grid grid-cols-3 gap-0.5">
            {FLOATING_NAV_ITEMS.map((item, index) => {
              const Icon = item.icon;
              const isCurrent = isCurrentNavItem(currentPath, item.href);

              return (
                <li key={item.href} className="contents">
                  <a
                    href={item.href}
                    aria-current={isCurrent ? 'page' : undefined}
                    onClick={closeMenu}
                    className={cn(
                      'flex flex-col items-center justify-center gap-2 px-2 py-4 select-none transition-colors duration-150',
                      'text-[14px] font-medium',
                      'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
                      'motion-safe:transition-[color,background-color,transform] motion-safe:active:scale-[0.98]',
                      getTileCornerClass(index),
                      isCurrent
                        ? 'bg-primary text-primary-foreground hover:bg-primary-hover active:bg-primary-active'
                        : 'bg-secondary text-secondary-foreground hover:bg-secondary-hover active:bg-secondary-active',
                    )}
                  >
                    <Icon
                      size={28}
                      weight={isCurrent ? 'Filled' : 'Outline'}
                      aria-hidden="true"
                    />
                    <span className="leading-none">{item.label}</span>
                  </a>
                </li>
              );
            })}

            <li className="col-span-3">
              <button
                type="button"
                aria-label="メニューを閉じる"
                onClick={closeMenu}
                className={cn(
                  'flex h-11 w-full cursor-pointer items-center justify-center select-none transition-colors duration-150',
                  'rounded-t-none rounded-b-[14px]',
                  'bg-secondary text-secondary-foreground hover:bg-secondary-hover active:bg-secondary-active',
                  'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
                  'motion-safe:transition-[color,background-color,transform] motion-safe:active:scale-[0.98]',
                )}
              >
                <ChevronDown size={20} aria-hidden="true" />
              </button>
            </li>
          </ul>
        </div>
      </div>
    </nav>
  );
}

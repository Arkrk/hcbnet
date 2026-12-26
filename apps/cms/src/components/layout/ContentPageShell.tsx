'use client';

import type { ReactNode } from 'react';
import { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import * as TabsPrimitive from '@radix-ui/react-tabs';
import {
  AnimatePresence,
  LayoutGroup,
  motion,
  useReducedMotion,
  type Transition,
  type Variants,
} from 'motion/react';
import { Search, Xmark } from 'reicon-react';
import { AnimatedCounter } from '@/components/arc/animated-counter/animated-counter';
import { Button } from '@/components/arc/button/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/arc/dropdown-menu/dropdown-menu';
import { motionTokens } from '@/components/arc/lib/motion-tokens';
import { CmsPageHeader, cmsPageHeaderStyles } from './CmsPageHeader';
import styles from './ContentPageShell.module.css';

export interface ContentTabItem {
  value: string;
  label: string;
  count?: number;
  /** このタブが選択中の状態で再クリックされたときに開くドロップダウンメニューの項目 */
  activeMenuContent?: ReactNode;
}

export interface ContentTabsBarProps {
  /** タブ項目一覧 */
  tabs: ContentTabItem[];
  /** 現在選択中のタブ値 */
  activeTab: string;
  /** タブ切替時のコールバック */
  onTabChange: (nextTab: string) => void;
  /** タブリストのアクセシブル名 */
  ariaLabel?: string;
  /** タブバー右端に配置する操作スロット（任意） */
  trailing?: ReactNode;
  /** 外枠コンテナの追加クラス名（任意） */
  className?: string;
}

export interface ContentPrimaryAction {
  /** デスクトップ表示ラベルおよびモバイルのアクセシブル名 */
  label: string;
  /** ボタン左端（モバイル時は単独表示）の Reicon アイコン */
  icon: ReactNode;
  /** 遷移リンク型ボタンの移動先 URL（`onClick` と排他） */
  href?: string;
  /** クリックアクション型ボタンのハンドラ */
  onClick?: () => void;
}

export interface ContentPageShellProps {
  /** ページタイトル（1画面1つの `h1` として共通トップバーに描画） */
  title: string;
  /** 検索キーワード値 */
  searchValue: string;
  /** 検索キーワード変更ハンドラ */
  onSearchChange: (nextValue: string) => void;
  /** 検索欄のプレースホルダー */
  searchPlaceholder?: string;
  /** 検索欄のアクセシブル名（ラベル非表示のため `aria-label` に設定） */
  searchAriaLabel?: string;
  /** 検索と作成ボタンの間に配置する補助アイコンアクション（任意） */
  secondaryAction?: ReactNode;
  /** 右上に配置する主要作成ボタン（デスクトップはラベル付き・モバイルはアイコンのみ） */
  primaryAction?: ContentPrimaryAction;
  /** カテゴリやステータス等のタブ一覧 */
  tabs: ContentTabItem[];
  /** 現在選択中のタブ値 */
  activeTab: string;
  /** タブ切替時のコールバック */
  onTabChange: (nextTab: string) => void;
  /** タブリストのアクセシブル名 */
  tabsAriaLabel?: string;
  /** 末尾タブのすぐ右隣に配置する補助操作スロット（例: カテゴリ追加 `+` ボタン） */
  tabsAppend?: ReactNode;
  /** タブバー右端に配置する絞り込みボタン等のスロット（任意） */
  tabsTrailing?: ReactNode;
  /** 本文先頭のエラーバナー等 */
  alert?: ReactNode;
  /** スクロール領域の外（ページフレーム内下部等）に重ねて表示するフローティング UI スロット */
  floatingOverlay?: ReactNode;
  /** タブパネル内の本文（一覧や空状態） */
  children: ReactNode;
}

const still: Transition = { duration: 0 };
const blur = (px: number) => `blur(${px}px)`;

const panelSlide: Variants = {
  enter: (direction: number) => ({ opacity: 0, x: direction * 12 }),
  center: {
    opacity: 1,
    x: 0,
    transition: {
      x: motionTokens.spring.smooth,
      opacity: {
        duration: motionTokens.duration.standard,
        ease: [...motionTokens.ease.enter],
      },
    },
  },
  exit: (direction: number) => ({
    opacity: 0,
    x: direction * -8,
    transition: {
      duration: motionTokens.duration.instant,
      ease: [...motionTokens.ease.standard],
    },
  }),
};

const panelFade: Variants = {
  enter: { opacity: 0, x: 0 },
  center: {
    opacity: 1,
    x: 0,
    transition: { duration: motionTokens.duration.instant },
  },
  exit: {
    opacity: 0,
    x: 0,
    transition: { duration: motionTokens.duration.instant },
  },
};

/**
 * 行の追加・削除時にリストの隙間を滑らかに開閉するモーション設定を生成する。
 *
 * @param reduce `prefers-reduced-motion` が有効かどうか
 * @returns Motion の初期・表示・退場・遷移プロパティ
 */
export function createListRowMotion(reduce: boolean) {
  return reduce
    ? {
        initial: { opacity: 0 },
        animate: { opacity: 1 },
        exit: { opacity: 0 },
        transition: { duration: motionTokens.duration.instant },
      }
    : {
        initial: { opacity: 0, height: 0 },
        animate: { opacity: 1, height: 'auto' },
        exit: { opacity: 0, height: 0 },
        transition: {
          height: motionTokens.spring.smooth,
          opacity: {
            duration: motionTokens.duration.standard,
            ease: [...motionTokens.ease.standard],
          },
        },
      };
}

/**
 * コンテンツ一覧ページと同一スタイル・件数ロール・下線インジケーターを持つ単独タブバーコンポーネント。
 * メディア選択ダイアログ等、ページシェル外でも同一のプレフィックス切替タブを再利用するために使用する。
 *
 * @param props タブ定義・現在値・変更ハンドラ・右端スロット
 * @returns タブバー JSX 要素
 */
export function ContentTabsBar({
  tabs,
  activeTab,
  onTabChange,
  ariaLabel = '絞り込みタブ',
  trailing,
  className,
}: ContentTabsBarProps) {
  const uid = useId();
  const reduce = useReducedMotion() ?? false;
  const tabListRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const list = tabListRef.current;
    const tab = list?.querySelector<HTMLElement>(
      '[role="tab"][data-state="active"]',
    );
    if (!list || !tab) {
      return;
    }
    const start = tab.offsetLeft - 12;
    const end = tab.offsetLeft + tab.offsetWidth + 12 - list.clientWidth;
    const behavior: ScrollBehavior = reduce ? 'auto' : 'smooth';
    if (list.scrollLeft > start) {
      list.scrollTo({ left: start, behavior });
    } else if (list.scrollLeft < end) {
      list.scrollTo({ left: end, behavior });
    }
  }, [activeTab, reduce]);

  return (
    <TabsPrimitive.Root
      value={activeTab}
      onValueChange={onTabChange}
      className={className}
    >
      <div className={styles.tabsInner}>
        <LayoutGroup id={uid}>
          <TabsPrimitive.List asChild aria-label={ariaLabel}>
            <motion.div
              ref={tabListRef}
              layoutScroll
              className={styles.tabs}
            >
              {tabs.map((tab) => (
                <TabsPrimitive.Trigger
                  key={tab.value}
                  value={tab.value}
                  className={styles.tab}
                >
                  <span className={styles.tabLabel}>{tab.label}</span>
                  {typeof tab.count === 'number' ? (
                    <span className={styles.count}>
                      <AnimatedCounter value={tab.count} />
                    </span>
                  ) : null}
                  {activeTab === tab.value ? (
                    <motion.span
                      className={styles.indicator}
                      layoutId="indicator"
                      layoutDependency={activeTab}
                      transition={reduce ? still : motionTokens.spring.morph}
                      aria-hidden="true"
                    />
                  ) : null}
                </TabsPrimitive.Trigger>
              ))}
            </motion.div>
          </TabsPrimitive.List>
        </LayoutGroup>
        {trailing ? (
          <div className={styles.tabsTrailing}>{trailing}</div>
        ) : null}
      </div>
    </TabsPrimitive.Root>
  );
}

/**
 * 各コンテンツ一覧ページ（Blog / Diary / Works / Gadgets / Girls / Media）向けの統合シェル。
 * 記事エディタと共通のスリムトップヘッダーバー（`CmsPageHeader`）、
 * デスクトップ検索入力／モバイル検索アイコントグル＋作成ボタン、
 * 件数ロール付きカテゴリ・分類タブ（右端の絞り込みアクションスロット付き）、および内部スクロールの一覧領域を提供する。
 *
 * @param props タイトル・検索状態・主要アクション・タブ定義・本文スロット
 * @returns コンテンツ一覧ページシェル JSX 要素
 */
export function ContentPageShell({
  title,
  searchValue,
  onSearchChange,
  searchPlaceholder = 'キーワードで検索...',
  searchAriaLabel = `${title} を検索`,
  secondaryAction,
  primaryAction,
  tabs,
  activeTab,
  onTabChange,
  tabsAriaLabel = `${title} の絞り込みタブ`,
  tabsAppend,
  tabsTrailing,
  alert,
  floatingOverlay,
  children,
}: ContentPageShellProps) {
  const uid = useId();
  const reduce = useReducedMotion() ?? false;
  const tabListRef = useRef<HTMLDivElement>(null);
  const desktopSearchInputRef = useRef<HTMLInputElement>(null);
  const mobileSearchInputRef = useRef<HTMLInputElement>(null);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [direction, setDirection] = useState(1);
  const [openMenuTab, setOpenMenuTab] = useState<string | null>(null);
  const tabPointerStateRef = useRef<{
    tabValue: string;
    wasActive: boolean;
    wasMenuOpen: boolean;
  } | null>(null);

  const isMobileSearchVisible = mobileSearchOpen || searchValue.length > 0;

  // 横スクロール時に選択中のタブが可視領域へ入るように自動追従
  useEffect(() => {
    const list = tabListRef.current;
    const tab = list?.querySelector<HTMLElement>(
      '[role="tab"][data-state="active"]',
    );
    if (!list || !tab) {
      return;
    }
    const start = tab.offsetLeft - 12;
    const end = tab.offsetLeft + tab.offsetWidth + 12 - list.clientWidth;
    const behavior: ScrollBehavior = reduce ? 'auto' : 'smooth';
    if (list.scrollLeft > start) {
      list.scrollTo({ left: start, behavior });
    } else if (list.scrollLeft < end) {
      list.scrollTo({ left: end, behavior });
    }
  }, [activeTab, reduce]);

  // モバイル検索バーを展開した直後に入力欄へフォーカスする
  useEffect(() => {
    if (!mobileSearchOpen) {
      return;
    }
    const frame = window.requestAnimationFrame(() => {
      mobileSearchInputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [mobileSearchOpen]);

  /**
   * タブ変更時に移動方向を算出してから親コールバックへ通知する。
   *
   * @param nextTab 選択されたタブ値
   */
  function handleTabChange(nextTab: string) {
    setOpenMenuTab(null);
    if (nextTab === activeTab) {
      return;
    }
    const fromIndex = tabs.findIndex((item) => item.value === activeTab);
    const toIndex = tabs.findIndex((item) => item.value === nextTab);
    if (fromIndex >= 0 && toIndex >= 0) {
      setDirection(toIndex > fromIndex ? 1 : -1);
    }
    onTabChange(nextTab);
  }

  /**
   * 選択中タブの再クリック（またはキーボード押下）時にカテゴリ操作メニューを開閉する。
   *
   * @param event クリックイベント
   * @param tab クリックされたタブ項目
   */
  function handleTabClick(
    event: React.MouseEvent<HTMLButtonElement>,
    tab: ContentTabItem,
  ) {
    if (!tab.activeMenuContent || activeTab !== tab.value) {
      tabPointerStateRef.current = null;
      return;
    }

    // キーボード操作（Enter / Space）
    if (event.detail === 0) {
      setOpenMenuTab((prev) => (prev === tab.value ? null : tab.value));
      return;
    }

    // ポインター操作: 押下前からアクティブかつメニュー未展開のときだけ開く
    const pointerState = tabPointerStateRef.current;
    tabPointerStateRef.current = null;
    if (
      pointerState &&
      pointerState.tabValue === tab.value &&
      pointerState.wasActive &&
      !pointerState.wasMenuOpen
    ) {
      setOpenMenuTab(tab.value);
    }
  }

  /**
   * モバイルヘッダーの検索アイコン押下で検索バーを開閉する。
   * 閉じる際は検索語もクリアして元の全件表示に戻す。
   */
  function handleToggleMobileSearch() {
    if (isMobileSearchVisible) {
      setMobileSearchOpen(false);
      if (searchValue) {
        onSearchChange('');
      }
    } else {
      setMobileSearchOpen(true);
    }
  }

  /**
   * 検索文字列をクリアして現在の検索入力欄へフォーカスを戻す。
   *
   * @param target フォーカス対象（`'desktop'` または `'mobile'`）
   */
  function handleClearSearch(target: 'desktop' | 'mobile') {
    onSearchChange('');
    if (target === 'desktop') {
      desktopSearchInputRef.current?.focus();
    } else {
      mobileSearchInputRef.current?.focus();
    }
  }

  /**
   * 検索入力シェル（デスクトップヘッダー内およびモバイル展開行で共用）を描画する。
   *
   * @param variant 配置場所（`'desktop'` または `'mobile'`）
   * @returns 検索入力シェル JSX 要素
   */
  function renderSearchField(variant: 'desktop' | 'mobile') {
    const inputRef =
      variant === 'desktop' ? desktopSearchInputRef : mobileSearchInputRef;

    return (
      <div
        className={styles.searchShell}
        data-filled={searchValue ? 'true' : undefined}
        data-variant={variant}
      >
        <Search size={15} aria-hidden="true" />
        <input
          ref={inputRef}
          type="search"
          value={searchValue}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder={searchPlaceholder}
          aria-label={searchAriaLabel}
          className={styles.searchInput}
        />
        <span className={styles.clearSlot}>
          <AnimatePresence initial={false}>
            {searchValue ? (
              <motion.button
                key={`clear-${variant}`}
                type="button"
                className={styles.clearButton}
                aria-label="検索をクリア"
                onClick={() => handleClearSearch(variant)}
                initial={
                  reduce
                    ? { opacity: 0 }
                    : {
                        opacity: 0,
                        scale: 0.8,
                        filter: blur(motionTokens.blur.subtle),
                      }
                }
                animate={{ opacity: 1, scale: 1, filter: blur(0) }}
                exit={
                  reduce
                    ? { opacity: 0, transition: still }
                    : {
                        opacity: 0,
                        scale: 0.8,
                        filter: blur(motionTokens.blur.subtle),
                        transition: {
                          duration: motionTokens.duration.instant,
                          ease: [...motionTokens.ease.standard],
                        },
                      }
                }
                transition={
                  reduce
                    ? { duration: motionTokens.duration.instant }
                    : {
                        ...motionTokens.spring.snappy,
                        opacity: {
                          duration: motionTokens.duration.fast,
                        },
                      }
                }
              >
                <Xmark size={14} aria-hidden="true" />
              </motion.button>
            ) : null}
          </AnimatePresence>
        </span>
      </div>
    );
  }

  /**
   * 作成アクションボタンを描画する（デスクトップはラベル付き、モバイルはアイコンのみ正方形）。
   *
   * @returns 作成ボタン要素、未指定時は `null`
   */
  function renderPrimaryAction() {
    if (!primaryAction) {
      return null;
    }

    const button = (
      <Button
        type="button"
        variant="primary"
        size="sm"
        className={cmsPageHeaderStyles.responsiveIconButton}
        aria-label={primaryAction.label}
        onClick={primaryAction.onClick}
      >
        <span className="inline-flex items-center gap-1.5">
          {primaryAction.icon}
          <span className={cmsPageHeaderStyles.actionLabel}>
            {primaryAction.label}
          </span>
        </span>
      </Button>
    );

    if (primaryAction.href) {
      return (
        <Link href={primaryAction.href} className="no-underline">
          {button}
        </Link>
      );
    }

    return button;
  }

  return (
    <TabsPrimitive.Root
      asChild
      value={activeTab}
      onValueChange={handleTabChange}
    >
      <section className={styles.frame} aria-labelledby={`${uid}-title`}>
        {/* 全ページ共通のスリムトップヘッダーバー */}
        <CmsPageHeader
          title={title}
          titleId={`${uid}-title`}
          actions={
            <>
              {/* デスクトップ用インライン検索ボックス */}
              <div className={styles.desktopSearchWrap}>
                {renderSearchField('desktop')}
              </div>

              {/* モバイル用アイコン検索トグルボタン */}
              <div className={styles.mobileSearchToggleWrap}>
                <Button
                  type="button"
                  variant={isMobileSearchVisible ? 'secondary' : 'ghost'}
                  size="icon-sm"
                  aria-label={
                    isMobileSearchVisible ? '検索を閉じる' : searchAriaLabel
                  }
                  aria-expanded={isMobileSearchVisible}
                  onClick={handleToggleMobileSearch}
                >
                  <Search size={16} aria-hidden="true" />
                </Button>
              </div>

              {secondaryAction}
              {renderPrimaryAction()}
            </>
          }
          subRow={
            isMobileSearchVisible ? (
              <div className={styles.mobileSearchRow}>
                {renderSearchField('mobile')}
              </div>
            ) : null
          }
        />

        {/* カテゴリ／クール／フォルダ切替タブバー */}
        <div className={styles.tabsBar}>
          <div className={styles.tabsInner}>
            <LayoutGroup id={uid}>
              <motion.div
                ref={tabListRef}
                layoutScroll
                className={styles.tabs}
              >
                <TabsPrimitive.List
                  aria-label={tabsAriaLabel}
                  className={styles.tabsList}
                >
                  {tabs.map((tab) => {
                    const isActive = activeTab === tab.value;
                    const hasActiveMenu =
                      isActive && Boolean(tab.activeMenuContent);
                    const isMenuOpen =
                      hasActiveMenu && openMenuTab === tab.value;

                    return (
                      <div key={tab.value} className={styles.tabWrap}>
                        <TabsPrimitive.Trigger
                          value={tab.value}
                          className={styles.tab}
                          aria-haspopup={hasActiveMenu ? 'menu' : undefined}
                          aria-expanded={hasActiveMenu ? isMenuOpen : undefined}
                          title={
                            hasActiveMenu
                              ? 'もう一度クリックしてカテゴリを操作'
                              : undefined
                          }
                          onPointerDown={() => {
                            tabPointerStateRef.current = {
                              tabValue: tab.value,
                              wasActive: activeTab === tab.value,
                              wasMenuOpen: openMenuTab === tab.value,
                            };
                          }}
                          onClick={(event) => handleTabClick(event, tab)}
                        >
                          <span className={styles.tabLabel}>{tab.label}</span>
                          {typeof tab.count === 'number' ? (
                            <span className={styles.count}>
                              <AnimatedCounter value={tab.count} />
                            </span>
                          ) : null}
                          {isActive ? (
                            <motion.span
                              className={styles.indicator}
                              layoutId="indicator"
                              layoutDependency={activeTab}
                              transition={
                                reduce ? still : motionTokens.spring.morph
                              }
                              aria-hidden="true"
                            />
                          ) : null}
                        </TabsPrimitive.Trigger>

                        {hasActiveMenu ? (
                          <DropdownMenu
                            open={isMenuOpen}
                            onOpenChange={(nextOpen) => {
                              setOpenMenuTab(nextOpen ? tab.value : null);
                            }}
                          >
                            <DropdownMenuTrigger asChild>
                              <span
                                className={styles.tabMenuAnchor}
                                tabIndex={-1}
                                aria-hidden="true"
                              />
                            </DropdownMenuTrigger>
                            <DropdownMenuContent sideOffset={6} align="start">
                              {tab.activeMenuContent}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        ) : null}
                      </div>
                    );
                  })}
                </TabsPrimitive.List>

                {tabsAppend ? (
                  <div className={styles.tabsAppend}>{tabsAppend}</div>
                ) : null}
              </motion.div>
            </LayoutGroup>
            {tabsTrailing ? (
              <div className={styles.tabsTrailing}>{tabsTrailing}</div>
            ) : null}
          </div>
        </div>

        {/* 内部スクロール一覧本文 */}
        <div className={styles.bodyScroll}>
          <div className={styles.bodyContainer}>
            {alert}
            <AnimatePresence initial={false} mode="popLayout" custom={direction}>
              <TabsPrimitive.Content
                key={activeTab}
                value={activeTab}
                forceMount
                asChild
              >
                <motion.div
                  className={styles.panel}
                  custom={direction}
                  variants={reduce ? panelFade : panelSlide}
                  initial="enter"
                  animate="center"
                  exit="exit"
                >
                  {children}
                </motion.div>
              </TabsPrimitive.Content>
            </AnimatePresence>
          </div>
        </div>

        {/* ページ下部等のフローティングオーバーレイスロット */}
        {floatingOverlay}
      </section>
    </TabsPrimitive.Root>
  );
}

export { styles as contentPageShellStyles };

'use client';

import type { MouseEvent, ReactNode } from 'react';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { AppSidebar } from './AppSidebar';
import { CmsMobileMenuProvider } from './CmsMobileMenuContext';
import { CommandMenu } from './CommandMenu';
import styles from './CmsShell.module.css';

export interface CmsShellProps {
  username: string;
  email?: string;
  avatarUrl?: string;
  children: ReactNode;
}

type MobileDrawerState = 'closed' | 'opening' | 'open' | 'closing';

/**
 * 認証済み CMS 全ページを包むレスポンシブ管理シェル。
 * デスクトップでは左端固定の展開／最小化サイドバーと背景反転した角丸ページシートを表示し、
 * モバイルでは各ページ共通トップヘッダーのハンバーガーから開く scroll-snap 準拠の
 * 左スライドサイドバーを提供する。
 *
 * @param props ログインユーザー情報とページ本文
 * @returns CMS 共通シェル JSX 要素
 */
export function CmsShell({
  username,
  email,
  avatarUrl,
  children,
}: CmsShellProps) {
  const pathname = usePathname();
  const drawerId = useId();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);

  const drawerRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const pageFrameRef = useRef<HTMLDivElement>(null);
  const openButtonRef = useRef<HTMLButtonElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const drawerStateRef = useRef<MobileDrawerState>('closed');
  const restoreFocusRef = useRef(true);
  const closeFallbackTimerRef = useRef<number | null>(null);

  /**
   * ページヘッダー側のモバイルメニュー起動ボタン DOM 要素をフォーカス復帰先として登録する。
   *
   * @param node モバイルメニュー起動ボタン要素（アンマウント時は `null`）
   */
  const registerOpenButton = useCallback((node: HTMLButtonElement | null) => {
    openButtonRef.current = node;
  }, []);

  /**
   * スワイプ退場またはプログラム閉鎖の完了後にモバイルサイドバーを閉じ、
   * ページ本体の `inert` 解除と必要に応じたフォーカス復帰を行う。
   */
  const finalizeMobileClose = useCallback(() => {
    if (closeFallbackTimerRef.current !== null) {
      window.clearTimeout(closeFallbackTimerRef.current);
      closeFallbackTimerRef.current = null;
    }

    if (drawerStateRef.current === 'closed') {
      return;
    }

    drawerStateRef.current = 'closed';
    setMobileMenuOpen(false);

    if (
      drawerRef.current &&
      typeof CSS !== 'undefined' &&
      !CSS.supports('animation-timeline: scroll()')
    ) {
      drawerRef.current.style.setProperty('--drawer-backdrop', '0');
    }

    if (pageFrameRef.current) {
      pageFrameRef.current.inert = false;
    }

    if (restoreFocusRef.current) {
      window.requestAnimationFrame(() => {
        openButtonRef.current?.focus();
      });
    }
  }, []);

  /**
   * モバイルサイドバーを初期閉位置から左端へスライドインさせて開く。
   * `scroll-initial-target` 非対応ブラウザでは 2 フレーム待ってから開位置へスクロールする。
   */
  const openMobileDrawer = useCallback(() => {
    const scroller = scrollerRef.current;
    const sheet = sheetRef.current;
    if (
      !scroller ||
      !sheet ||
      drawerStateRef.current === 'opening' ||
      drawerStateRef.current === 'open'
    ) {
      return;
    }

    if (closeFallbackTimerRef.current !== null) {
      window.clearTimeout(closeFallbackTimerRef.current);
      closeFallbackTimerRef.current = null;
    }

    drawerStateRef.current = 'opening';
    restoreFocusRef.current = true;
    setMobileMenuOpen(true);

    const supportsInitialTarget =
      typeof CSS !== 'undefined' &&
      CSS.supports('scroll-initial-target', 'nearest');

    if (!supportsInitialTarget || scroller.scrollLeft < sheet.offsetWidth - 1) {
      scroller.scrollTo({ left: scroller.offsetWidth, behavior: 'instant' });
    }

    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        if (drawerStateRef.current !== 'opening') {
          return;
        }
        closeButtonRef.current?.focus({ preventScroll: true });
        scroller.scrollTo({ left: 0, behavior: 'auto' });
      });
    });
  }, []);

  /**
   * モバイルサイドバーを閉位置へスライドアウトさせて閉じる。
   *
   * @param options フォーカス復帰有無・即時クローズ指定
   */
  const closeMobileDrawer = useCallback(
    (options?: { restoreFocus?: boolean; immediate?: boolean }) => {
      if (drawerStateRef.current === 'closed') {
        return;
      }

      restoreFocusRef.current = options?.restoreFocus ?? true;
      const scroller = scrollerRef.current;
      const isDesktop =
        typeof window !== 'undefined' &&
        window.matchMedia('(min-width: 1024px)').matches;

      if (options?.immediate || !scroller || isDesktop) {
        if (scroller) {
          scroller.scrollTo({ left: scroller.offsetWidth, behavior: 'instant' });
        }
        finalizeMobileClose();
        return;
      }

      drawerStateRef.current = 'closing';
      scroller.scrollTo({ left: scroller.offsetWidth, behavior: 'auto' });

      if (closeFallbackTimerRef.current !== null) {
        window.clearTimeout(closeFallbackTimerRef.current);
      }
      closeFallbackTimerRef.current = window.setTimeout(() => {
        if (drawerStateRef.current === 'closing') {
          finalizeMobileClose();
        }
      }, 450);
    },
    [finalizeMobileClose],
  );

  // モバイルサイドバーの初期閉位置設定・IntersectionObserver 監視・スクロール連動フェードフォールバック
  useEffect(() => {
    const drawer = drawerRef.current;
    const scroller = scrollerRef.current;
    const sheet = sheetRef.current;
    if (!drawer || !scroller || !sheet) {
      return;
    }

    if (drawerStateRef.current === 'closed') {
      scroller.scrollTo({ left: scroller.offsetWidth, behavior: 'instant' });
    }

    const visibleThreshold = Math.min(
      0.01,
      1 / Math.max(window.innerWidth, 320),
    );

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries.at(-1);
        if (!entry) {
          return;
        }

        if (entry.intersectionRatio >= 0.99) {
          if (drawerStateRef.current === 'opening') {
            drawerStateRef.current = 'open';
          }
          return;
        }

        if (
          entry.intersectionRatio < visibleThreshold &&
          (drawerStateRef.current === 'open' ||
            drawerStateRef.current === 'closing')
        ) {
          finalizeMobileClose();
        }
      },
      { root: drawer, threshold: [visibleThreshold, 0.99] },
    );
    observer.observe(sheet);

    const supportsScrollTimeline =
      typeof CSS !== 'undefined' && CSS.supports('animation-timeline: scroll()');

    /**
     * `animation-timeline: scroll()` 非対応ブラウザ向けにバックドロップ透過率を同期する。
     */
    function handleScrollerScroll() {
      if (!drawer || !scroller || !sheet) {
        return;
      }
      const width = sheet.offsetWidth;
      const ratio =
        width > 0
          ? Math.max(0, Math.min(1, 1 - scroller.scrollLeft / width))
          : 0;
      drawer.style.setProperty('--drawer-backdrop', String(ratio));
    }

    if (!supportsScrollTimeline) {
      scroller.addEventListener('scroll', handleScrollerScroll, {
        passive: true,
      });
    }

    const desktopQuery = window.matchMedia('(min-width: 1024px)');

    /**
     * ビューポートがデスクトップ幅へ広がった際にモバイルサイドバーのモーダル状態を解除する。
     *
     * @param event メディアクエリ変化イベント
     */
    function handleDesktopChange(event: MediaQueryListEvent) {
      if (event.matches && drawerStateRef.current !== 'closed') {
        closeMobileDrawer({ restoreFocus: false, immediate: true });
      }
    }

    desktopQuery.addEventListener('change', handleDesktopChange);

    return () => {
      observer.disconnect();
      if (!supportsScrollTimeline) {
        scroller.removeEventListener('scroll', handleScrollerScroll);
      }
      desktopQuery.removeEventListener('change', handleDesktopChange);
      if (closeFallbackTimerRef.current !== null) {
        window.clearTimeout(closeFallbackTimerRef.current);
        closeFallbackTimerRef.current = null;
      }
    };
  }, [closeMobileDrawer, finalizeMobileClose]);

  // モバイルサイドバー展開中の Escape キー押下でスライドアウト終了する
  useEffect(() => {
    if (!mobileMenuOpen) {
      return;
    }

    /**
     * Escape キー押下時にポップオーバーやユーザーメニューが開いていなければモバイルサイドバーを閉じる。
     *
     * @param event キーボードイベント
     */
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented || commandOpen) {
        return;
      }
      // Arc UserMenu（[role="menu"]）や Radix ポップオーバーが開いている場合はそちらのクローズを優先する
      if (
        document.querySelector(
          '[role="menu"], [data-radix-popper-content-wrapper]',
        )
      ) {
        return;
      }
      event.preventDefault();
      closeMobileDrawer({ restoreFocus: true });
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [closeMobileDrawer, commandOpen, mobileMenuOpen]);

  // ページ遷移が完了したタイミングで開いたままのモバイルサイドバーを確実に閉じる
  useEffect(() => {
    if (drawerStateRef.current !== 'closed') {
      closeMobileDrawer({ restoreFocus: false, immediate: true });
    }
  }, [pathname, closeMobileDrawer]);

  /**
   * モバイルサイドバー外側のバックドロップ領域タップでサイドバーを閉じる。
   *
   * @param event クリックイベント
   */
  function handleMobileDrawerClick(event: MouseEvent<HTMLDivElement>) {
    if (
      sheetRef.current &&
      event.target instanceof Node &&
      !sheetRef.current.contains(event.target)
    ) {
      closeMobileDrawer({ restoreFocus: true });
    }
  }

  /**
   * モバイルサイドバー内の検索ボタンからコマンドパレットを開く。
   */
  function handleOpenCommandFromMobile() {
    closeMobileDrawer({ restoreFocus: false, immediate: true });
    setCommandOpen(true);
  }

  const mobileMenuContextValue = useMemo(
    () => ({
      openMobileMenu: openMobileDrawer,
      mobileMenuOpen,
      drawerId,
      registerOpenButton,
    }),
    [openMobileDrawer, mobileMenuOpen, drawerId, registerOpenButton],
  );

  return (
    <div className={styles.shell}>
      {/* デスクトップ左端固定サイドバー（アイコンのみ最小化に対応） */}
      <aside
        className={styles.desktopSidebar}
        data-collapsed={sidebarCollapsed ? 'true' : 'false'}
        aria-label="サイドバーナビゲーション"
      >
        <AppSidebar
          username={username}
          email={email}
          avatarUrl={avatarUrl}
          collapsed={sidebarCollapsed}
          mode="desktop"
          onToggleCollapse={() => setSidebarCollapsed((current) => !current)}
          onOpenCommand={() => setCommandOpen(true)}
        />
      </aside>

      {/* メインページ領域（デスクトップは背景反転した角丸シート） */}
      <div
        ref={pageFrameRef}
        className={styles.pageFrame}
        inert={mobileMenuOpen || undefined}
      >
        <div className={styles.pageSheet}>
          <CmsMobileMenuProvider value={mobileMenuContextValue}>
            <main className={styles.pageMain}>{children}</main>
          </CmsMobileMenuProvider>
        </div>
      </div>

      {/* モバイル用左スライドサイドバー（Arc Drawer 非使用・scroll-snap 準拠） */}
      <div
        ref={drawerRef}
        id={drawerId}
        role="dialog"
        aria-label="管理画面メニュー"
        aria-modal={mobileMenuOpen ? 'true' : undefined}
        aria-hidden={!mobileMenuOpen || undefined}
        data-open={mobileMenuOpen ? 'true' : 'false'}
        className={styles.mobileDrawer}
        onClick={handleMobileDrawerClick}
      >
        <div className={styles.mobileBackdrop} aria-hidden="true" />
        <div ref={scrollerRef} className={styles.mobileScroller}>
          <div ref={sheetRef} className={styles.mobileSheet}>
            <AppSidebar
              username={username}
              email={email}
              avatarUrl={avatarUrl}
              mode="mobile"
              closeButtonRef={closeButtonRef}
              onCloseMobile={() => closeMobileDrawer({ restoreFocus: true })}
              onOpenCommand={handleOpenCommandFromMobile}
              onNavigate={() => closeMobileDrawer({ restoreFocus: false })}
            />
          </div>
        </div>
      </div>

      <CommandMenu open={commandOpen} onOpenChange={setCommandOpen} />
    </div>
  );
}

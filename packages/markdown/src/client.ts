/**
 * 指定されたカルーセル要素に対して、横スクロール可能な連続画像ストリップの
 * 左右スクロールボタン制御・端到達時の活性切替＆フォーカス退避・状態通知を初期化する。
 *
 * @param carousel `.md-carousel` 要素
 * @returns イベントリスナーおよび監視を解除するクリーンアップ関数
 */
function setupSingleCarousel(carousel: HTMLElement): () => void {
  const foundTrack = carousel.querySelector<HTMLElement>('.md-carousel-track');
  if (!foundTrack) {
    return () => {};
  }
  const track: HTMLElement = foundTrack;

  const slides = Array.from(
    track.querySelectorAll<HTMLElement>(':scope > .md-carousel-slide'),
  );
  const total = slides.length;
  if (total <= 1) {
    return () => {};
  }

  const prevBtn = carousel.querySelector<HTMLButtonElement>(
    '.md-carousel-btn[data-direction="previous"]',
  );
  const nextBtn = carousel.querySelector<HTMLButtonElement>(
    '.md-carousel-btn[data-direction="next"]',
  );
  const statusRegion = carousel.querySelector<HTMLElement>('[role="status"]');
  const slideImages = Array.from(
    track.querySelectorAll<HTMLImageElement>('img'),
  );

  const supportsScrollEnd = 'onscrollend' in window;
  const reducedMotionQuery = window.matchMedia(
    '(prefers-reduced-motion: reduce)',
  );

  let rafScrollId: number | null = null;
  let settleTimerId: number | null = null;
  let lastAnnouncedRange = '';

  /**
   * 現在のモーション設定に応じたスクロール挙動を返す。
   *
   * @returns `prefers-reduced-motion: reduce` 時は `'auto'`、通常時は `'smooth'`
   */
  function getScrollBehavior(): ScrollBehavior {
    return reducedMotionQuery.matches ? 'auto' : 'smooth';
  }

  /**
   * 現在のトラック表示領域内に見えているスライドの開始・終了インデックス（0始まり）を算出する。
   *
   * @returns `[firstIndex, lastIndex]` のタプル（該当なしの場合は `null`）
   */
  function getVisibleSlideRange(): [number, number] | null {
    const trackRect = track.getBoundingClientRect();
    if (trackRect.width <= 0) {
      return null;
    }

    let firstVisible = -1;
    let lastVisible = -1;

    for (let i = 0; i < slides.length; i += 1) {
      const slide = slides[i];
      if (!slide) continue;
      const rect = slide.getBoundingClientRect();
      const overlap =
        Math.min(rect.right, trackRect.right) -
        Math.max(rect.left, trackRect.left);
      const minThreshold = Math.min(24, rect.width * 0.25);
      if (overlap > minThreshold) {
        if (firstVisible === -1) {
          firstVisible = i;
        }
        lastVisible = i;
      }
    }

    if (firstVisible === -1 || lastVisible === -1) {
      return null;
    }
    return [firstVisible, lastVisible];
  }

  /**
   * 現在のスクロール位置とオーバーフロー量から左右スクロールボタンの活性状態を同期し、
   * フォーカス中だったボタンが無効化された場合は反対側のボタンへフォーカスを移す。
   */
  function syncButtons() {
    if (!prevBtn || !nextBtn) {
      return;
    }
    const maxScrollLeft = Math.max(0, track.scrollWidth - track.clientWidth);
    const hasOverflow = maxScrollLeft > 2;
    const disablePrev = !hasOverflow || track.scrollLeft <= 2;
    const disableNext = !hasOverflow || track.scrollLeft >= maxScrollLeft - 2;

    const prevWasFocused = document.activeElement === prevBtn;
    const nextWasFocused = document.activeElement === nextBtn;

    prevBtn.disabled = disablePrev;
    nextBtn.disabled = disableNext;

    if (disablePrev && prevWasFocused && !disableNext) {
      nextBtn.focus();
    } else if (disableNext && nextWasFocused && !disablePrev) {
      prevBtn.focus();
    }
  }

  /**
   * スクロール停止確定時にボタン状態および polite status リージョンの読み上げ内容を同期する。
   *
   * @param announce 表示範囲が変化した場合にライブリージョンへ通知するか
   */
  function handleSettle(announce: boolean) {
    syncButtons();
    const range = getVisibleSlideRange();
    if (!range) {
      return;
    }
    const [first, last] = range;
    const rangeKey = `${first}-${last}`;
    if (announce && rangeKey !== lastAnnouncedRange && statusRegion) {
      statusRegion.textContent =
        first === last
          ? `${first + 1} / ${total} 枚目を表示中`
          : `${first + 1}〜${last + 1} / ${total} 枚目を表示中`;
    }
    lastAnnouncedRange = rangeKey;
  }

  /**
   * 指定方向へトラック表示幅の約 78% 分を水平スクロールする。
   *
   * @param direction `'previous'`（左）または `'next'`（右）
   */
  function scrollByDirection(direction: 'previous' | 'next') {
    const step = Math.max(160, Math.round(track.clientWidth * 0.78));
    const delta = direction === 'next' ? step : -step;
    track.scrollBy({ left: delta, behavior: getScrollBehavior() });
  }

  /**
   * トラックのスクロール中に1フレームあたり最大1回だけボタン状態を同期する。
   */
  function onTrackScroll() {
    if (rafScrollId === null) {
      rafScrollId = window.requestAnimationFrame(() => {
        rafScrollId = null;
        syncButtons();
      });
    }

    if (!supportsScrollEnd) {
      if (settleTimerId !== null) {
        window.clearTimeout(settleTimerId);
      }
      settleTimerId = window.setTimeout(() => {
        settleTimerId = null;
        handleSettle(true);
      }, 140);
    }
  }

  /**
   * `scrollend` イベント発火時のスクロール確定ハンドラ。
   */
  function onTrackScrollEnd() {
    handleSettle(true);
  }

  /**
   * 左スクロールボタンのクリックハンドラ。
   */
  function onPrevClick() {
    scrollByDirection('previous');
  }

  /**
   * 右スクロールボタンのクリックハンドラ。
   */
  function onNextClick() {
    scrollByDirection('next');
  }

  /**
   * 遅延読み込み画像のサイズ確定時にボタンのオーバーフロー判定を再計算する。
   */
  function onImageLoad() {
    syncButtons();
  }

  track.addEventListener('scroll', onTrackScroll, { passive: true });
  if (supportsScrollEnd) {
    track.addEventListener('scrollend', onTrackScrollEnd);
  }
  prevBtn?.addEventListener('click', onPrevClick);
  nextBtn?.addEventListener('click', onNextClick);
  for (const img of slideImages) {
    img.addEventListener('load', onImageLoad);
  }

  let resizeObserver: ResizeObserver | null = null;
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => {
      syncButtons();
    });
    resizeObserver.observe(track);
  }

  // 初期表示時のボタン状態および現在範囲を無音で同期する
  handleSettle(false);

  return () => {
    track.removeEventListener('scroll', onTrackScroll);
    if (supportsScrollEnd) {
      track.removeEventListener('scrollend', onTrackScrollEnd);
    }
    prevBtn?.removeEventListener('click', onPrevClick);
    nextBtn?.removeEventListener('click', onNextClick);
    for (const img of slideImages) {
      img.removeEventListener('load', onImageLoad);
    }
    resizeObserver?.disconnect();
    if (rafScrollId !== null) {
      window.cancelAnimationFrame(rafScrollId);
    }
    if (settleTimerId !== null) {
      window.clearTimeout(settleTimerId);
    }
  };
}

/**
 * 指定ルート配下に存在するすべての Markdown カルーセル（`.md-carousel`）を初期化する。
 * 公開ブログサイトおよび CMS ライブプレビューの双方から共通利用できる。
 *
 * @param root 探索対象のルートノード（省略時は `document`）
 * @returns 初期化されたすべてのカルーセルを解除するクリーンアップ関数
 */
export function initMarkdownCarousels(root: ParentNode = document): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }

  const carousels = Array.from(root.querySelectorAll<HTMLElement>('.md-carousel'));
  if (carousels.length === 0) {
    return () => {};
  }

  const cleanups = carousels.map((carousel) => setupSingleCarousel(carousel));
  return () => {
    for (const cleanup of cleanups) {
      cleanup();
    }
  };
}

/**
 * 単一のスポイラー要素（インライン `.md-spoiler` またはブロック `.md-spoiler-block`）へ
 * クリックおよびキーボード（Enter の `keydown` / Space の `keyup`）による解除操作を付与する。
 * 解除後はテキスト選択や内包リンクのクリックを妨げないようボタン属性・`inert`・リスナーを解除する。
 *
 * @param element 対象のスポイラー要素
 * @returns イベントリスナーを解除するクリーンアップ関数
 */
function setupSingleSpoiler(element: HTMLElement): () => void {
  if (
    element.dataset.revealed === 'true' ||
    element.classList.contains('is-revealed')
  ) {
    element.querySelector('.md-spoiler-content')?.removeAttribute('inert');
    return () => {};
  }

  let cleaned = false;

  /**
   * 登録済みイベントリスナーを解除する。
   */
  function detachListeners() {
    if (cleaned) {
      return;
    }
    cleaned = true;
    element.removeEventListener('click', onClick);
    element.removeEventListener('keydown', onKeyDown);
    element.removeEventListener('keyup', onKeyUp);
  }

  /**
   * スポイラーのぼかしを解除し、通常コンテンツとして閲覧・選択できる状態へ遷移させる。
   */
  function reveal() {
    if (element.dataset.revealed === 'true') {
      return;
    }
    const hadFocus = document.activeElement === element;

    element.dataset.revealed = 'true';
    element.classList.add('is-revealed');
    element.querySelector('.md-spoiler-content')?.removeAttribute('inert');
    element.removeAttribute('role');
    element.removeAttribute('aria-expanded');
    element.removeAttribute('aria-label');
    element.removeAttribute('title');

    // キーボード操作で解除した場合はフォーカス位置を維持しつつ今後の Tab 順からは外す
    if (hadFocus) {
      element.setAttribute('tabindex', '-1');
    } else {
      element.removeAttribute('tabindex');
    }

    detachListeners();
  }

  /**
   * ポインタークリック時にスポイラーを解除する。
   *
   * @param event マウスイベント
   */
  function onClick(event: MouseEvent) {
    if (element.dataset.revealed === 'true') {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    reveal();
  }

  /**
   * Enter キー押下で即時解除し、Space キー押下時はページスクロールのみ抑止する。
   *
   * @param event キーボードイベント
   */
  function onKeyDown(event: KeyboardEvent) {
    if (element.dataset.revealed === 'true') {
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      event.stopPropagation();
      reveal();
    } else if (event.key === ' ') {
      event.preventDefault();
    }
  }

  /**
   * ネイティブ `<button>` と同様に Space キー解放時にスポイラーを解除する。
   *
   * @param event キーボードイベント
   */
  function onKeyUp(event: KeyboardEvent) {
    if (element.dataset.revealed === 'true') {
      return;
    }
    if (event.key === ' ') {
      event.preventDefault();
      event.stopPropagation();
      reveal();
    }
  }

  element.addEventListener('click', onClick);
  element.addEventListener('keydown', onKeyDown);
  element.addEventListener('keyup', onKeyUp);

  return detachListeners;
}

/**
 * 指定ルート配下に存在するすべての Markdown スポイラー（インラインおよびブロック）を初期化する。
 * 公開ブログサイトおよび CMS ライブプレビューの双方から共通利用できる。
 *
 * @param root 探索対象のルートノード（省略時は `document`）
 * @returns 初期化されたすべてのスポイラーを解除するクリーンアップ関数
 */
export function initMarkdownSpoilers(root: ParentNode = document): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }

  const spoilers = Array.from(
    root.querySelectorAll<HTMLElement>(
      '[data-spoiler="inline"], [data-spoiler="block"]',
    ),
  );
  if (spoilers.length === 0) {
    return () => {};
  }

  const cleanups = spoilers.map((spoiler) => setupSingleSpoiler(spoiler));
  return () => {
    for (const cleanup of cleanups) {
      cleanup();
    }
  };
}

/**
 * 指定ルート配下の Markdown インタラクション（カルーセル・スポイラー）をまとめて初期化する。
 *
 * @param root 探索対象のルートノード（省略時は `document`）
 * @returns すべてのインタラクションを解除するクリーンアップ関数
 */
export function initMarkdownInteractions(
  root: ParentNode = document,
): () => void {
  const cleanupCarousels = initMarkdownCarousels(root);
  const cleanupSpoilers = initMarkdownSpoilers(root);
  return () => {
    cleanupCarousels();
    cleanupSpoilers();
  };
}

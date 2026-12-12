'use client';

import type { CSSProperties } from 'react';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { NodeViewWrapper, type NodeViewProps } from '@tiptap/react';
import {
  ChevronLeft,
  ChevronRight,
  GalleryAdd,
  More2,
  Xmark,
} from 'reicon-react';
import { Button } from '@/components/arc/button/button';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
import { MediaPickerDialog } from '@/components/features/media/MediaPickerDialog';
import { uploadMediaFile } from '@/lib/media/folders';
import {
  normalizeGalleryColumns,
  reorderGalleryImages,
  type GalleryColumns,
  type GalleryImageItem,
  type GalleryLayout,
} from './gallery-types';
import styles from './GalleryNodeView.module.css';

/**
 * ギャラリー NodeView が現在の記事種別に対応する R2 アップロード先フォルダを
 * 参照するための React Context。
 */
export const GalleryMediaFolderContext = createContext<string>('blog');

interface ActiveDragState {
  pointerId: number;
  fromIndex: number;
  insertIndex: number;
  axis: 'grid' | 'horizontal';
  handleEl: HTMLElement;
}

/**
 * ドラッグイベントがローカルファイルを含んでいるかを判定する。
 *
 * @param dataTransfer DataTransfer オブジェクト
 * @returns ファイルを含む場合は `true`
 */
function hasDraggedFiles(dataTransfer: DataTransfer | null): boolean {
  if (!dataTransfer) {
    return false;
  }
  return Array.from(dataTransfer.types).includes('Files');
}

/**
 * ファイル名から拡張子を除いた代替テキスト候補を生成する。
 *
 * @param fileName 元のファイル名
 * @returns 代替テキスト文字列
 */
function deriveAltFromFileName(fileName: string): string {
  return fileName.replace(/\.[^.]+$/, '').trim();
}

/**
 * 配列要素のリストから、現在のポインター座標に対応する挿入インデックス（`0..count`）を計算する。
 * 水平1軸（カルーセル連続ストリップ）および 2D 折り返し（正方形モザイクグリッド）の両方に対応する。
 *
 * @param itemElements 各アイテムの DOM 要素配列
 * @param clientX ポインター X 座標
 * @param clientY ポインター Y 座標
 * @param axis `'horizontal'` または `'grid'`
 * @returns 挿入先インデックス（`0..itemElements.length`）
 */
function computeDropInsertIndex(
  itemElements: Array<HTMLElement | null>,
  clientX: number,
  clientY: number,
  axis: 'grid' | 'horizontal',
): number {
  const entries = itemElements
    .map((el, index) => (el ? { index, rect: el.getBoundingClientRect() } : null))
    .filter((entry): entry is { index: number; rect: DOMRect } => entry !== null);

  if (entries.length === 0) {
    return 0;
  }

  if (axis === 'horizontal') {
    for (const entry of entries) {
      const midX = entry.rect.left + entry.rect.width / 2;
      if (clientX < midX) {
        return entry.index;
      }
    }
    return entries.length;
  }

  // グリッド（2D 折り返し）ではポインター Y が最も近い行を特定し、その行内の X 中点で挿入先を決定する
  let bestRowDist = Number.POSITIVE_INFINITY;
  let bestRowCenterY = entries[0]!.rect.top + entries[0]!.rect.height / 2;

  for (const entry of entries) {
    const centerY = entry.rect.top + entry.rect.height / 2;
    const dist =
      clientY >= entry.rect.top && clientY <= entry.rect.bottom
        ? 0
        : Math.abs(clientY - centerY);
    if (dist < bestRowDist) {
      bestRowDist = dist;
      bestRowCenterY = centerY;
    }
  }

  const rowEntries = entries.filter((entry) => {
    const centerY = entry.rect.top + entry.rect.height / 2;
    return Math.abs(centerY - bestRowCenterY) <= Math.max(entry.rect.height * 0.6, 20);
  });

  if (rowEntries.length === 0) {
    return entries.length;
  }

  for (const entry of rowEntries) {
    const midX = entry.rect.left + entry.rect.width / 2;
    if (clientX < midX) {
      return entry.index;
    }
  }

  const lastInRow = rowEntries[rowEntries.length - 1];
  return lastInRow ? lastInRow.index + 1 : entries.length;
}

/**
 * Tiptap 3 リッチエディタ上で「グリッドギャラリー」「カルーセルギャラリー」本体を
 * 外枠・ヘッダーなしでそのまま描画する React NodeView。
 * ブロック選択時は `ring-offset` で選択状態を示し、形式切替・列数変更・画像追加・削除の
 * ブロック固有設定は `FloatingSelectionToolbar` から操作する。
 *
 * @param props Tiptap NodeView プロパティ
 * @returns ギャラリーブロック NodeView JSX 要素
 */
export function GalleryNodeView({
  node,
  selected,
  updateAttributes,
}: NodeViewProps) {
  const { toast, update, dismiss } = useToastStack();
  const mediaFolder = useContext(GalleryMediaFolderContext);

  const layout: GalleryLayout =
    node.attrs.layout === 'carousel' ? 'carousel' : 'grid';
  const columns: GalleryColumns = normalizeGalleryColumns(node.attrs.columns);
  const images: GalleryImageItem[] = Array.isArray(node.attrs.images)
    ? (node.attrs.images as GalleryImageItem[]).filter(
        (item) => item && typeof item.src === 'string' && item.src.length > 0,
      )
    : [];

  const [pickerOpen, setPickerOpen] = useState(false);
  const [fileDropActive, setFileDropActive] = useState(false);
  const [dragVisual, setDragVisual] = useState<{
    fromIndex: number;
    insertIndex: number;
  } | null>(null);
  const [scrollEdges, setScrollEdges] = useState<{
    canPrev: boolean;
    canNext: boolean;
  }>({ canPrev: false, canNext: false });
  const [liveAnnouncement, setLiveAnnouncement] = useState('');

  const dragRef = useRef<ActiveDragState | null>(null);
  const lastPointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const autoScrollRafRef = useRef<number | null>(null);
  const itemRefs = useRef<Array<HTMLLIElement | null>>([]);
  const handleRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const carouselTrackRef = useRef<HTMLUListElement | null>(null);
  const prevBtnRef = useRef<HTMLButtonElement | null>(null);
  const nextBtnRef = useRef<HTMLButtonElement | null>(null);
  const fileDragDepthRef = useRef(0);
  const announcementTimerRef = useRef<number | null>(null);

  /**
   * 視覚的に隠された polite ライブリージョンへ操作結果を遅延アナウンスする。
   *
   * @param message 読み上げメッセージ
   */
  const announce = useCallback((message: string) => {
    setLiveAnnouncement('');
    if (announcementTimerRef.current !== null) {
      window.clearTimeout(announcementTimerRef.current);
    }
    announcementTimerRef.current = window.setTimeout(() => {
      setLiveAnnouncement(message);
      announcementTimerRef.current = null;
    }, 60);
  }, []);

  /**
   * カルーセルトラックのスクロール位置から左右スクロールボタンの有効状態を同期し、
   * フォーカス中のボタンが無効化された場合は反対側のボタンへフォーカスを退避させる。
   */
  const syncCarouselEdges = useCallback(() => {
    const track = carouselTrackRef.current;
    if (!track) {
      return;
    }
    const maxScrollLeft = Math.max(0, track.scrollWidth - track.clientWidth);
    const hasOverflow = maxScrollLeft > 2;
    const canPrev = hasOverflow && track.scrollLeft > 2;
    const canNext = hasOverflow && track.scrollLeft < maxScrollLeft - 2;

    const prevWasFocused =
      prevBtnRef.current !== null && document.activeElement === prevBtnRef.current;
    const nextWasFocused =
      nextBtnRef.current !== null && document.activeElement === nextBtnRef.current;

    if (!canPrev && prevWasFocused && canNext) {
      nextBtnRef.current?.focus();
    } else if (!canNext && nextWasFocused && canPrev) {
      prevBtnRef.current?.focus();
    }

    setScrollEdges((prev) =>
      prev.canPrev === canPrev && prev.canNext === canNext
        ? prev
        : { canPrev, canNext },
    );
  }, []);

  /**
   * 進行中の水平オートスクロールループを停止する。
   */
  const stopAutoScroll = useCallback(() => {
    if (autoScrollRafRef.current !== null) {
      window.cancelAnimationFrame(autoScrollRafRef.current);
      autoScrollRafRef.current = null;
    }
  }, []);

  /**
   * 進行中のドラッグ状態を解除する。
   */
  const finishDragCleanup = useCallback(() => {
    const active = dragRef.current;
    if (active) {
      try {
        if (active.handleEl.hasPointerCapture(active.pointerId)) {
          active.handleEl.releasePointerCapture(active.pointerId);
        }
      } catch {
        // すでに解放済みでも無視
      }
      dragRef.current = null;
    }
    stopAutoScroll();
    setDragVisual(null);
  }, [stopAutoScroll]);

  useEffect(() => {
    return () => {
      stopAutoScroll();
      if (announcementTimerRef.current !== null) {
        window.clearTimeout(announcementTimerRef.current);
      }
    };
  }, [stopAutoScroll]);

  // カルーセル表示中はスクロール・リサイズに応じて左右ボタンの活性状態を同期
  useEffect(() => {
    if (layout !== 'carousel' || images.length <= 1) {
      return;
    }
    const track = carouselTrackRef.current;
    if (!track) {
      return;
    }

    let rafId: number | null = null;
    /**
     * トラックのスクロールイベントを rAF 間隔で間引いてボタン状態を更新する。
     */
    function handleTrackScroll() {
      if (rafId !== null) {
        return;
      }
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        syncCarouselEdges();
      });
    }

    track.addEventListener('scroll', handleTrackScroll, { passive: true });
    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        syncCarouselEdges();
      });
      resizeObserver.observe(track);
    }

    const initRafId = window.requestAnimationFrame(() => {
      syncCarouselEdges();
    });

    return () => {
      track.removeEventListener('scroll', handleTrackScroll);
      resizeObserver?.disconnect();
      window.cancelAnimationFrame(initRafId);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [layout, images.length, syncCarouselEdges]);

  // ドラッグ中の Escape キーによるキャンセルを監視
  useEffect(() => {
    if (!dragVisual) {
      return;
    }
    /**
     * ドラッグ中に Escape キーが押されたら並べ替えをキャンセルする。
     *
     * @param event キーボードイベント
     */
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') {
        return;
      }
      event.preventDefault();
      finishDragCleanup();
      announce('画像の並べ替えをキャンセルしました。');
    }
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [dragVisual, finishDragCleanup, announce]);

  /**
   * 現在のポインター座標からドロップ挿入位置を再計算してステートへ反映する。
   *
   * @param clientX ポインター X 座標
   * @param clientY ポインター Y 座標
   */
  const updateDropPositionFromPoint = useCallback(
    (clientX: number, clientY: number) => {
      const active = dragRef.current;
      if (!active) {
        return;
      }
      const nextInsert = computeDropInsertIndex(
        itemRefs.current.slice(0, images.length),
        clientX,
        clientY,
        active.axis,
      );
      if (active.insertIndex !== nextInsert) {
        active.insertIndex = nextInsert;
        setDragVisual({
          fromIndex: active.fromIndex,
          insertIndex: nextInsert,
        });
      }
    },
    [images.length],
  );

  /**
   * カルーセル連続ストリップの水平ドラッグ中、端付近にポインターがある間は滑らかに自動スクロールする。
   */
  const ensureHorizontalAutoScroll = useCallback(() => {
    if (autoScrollRafRef.current !== null) {
      return;
    }
    let lastTime = performance.now();

    const step = (now: number) => {
      const active = dragRef.current;
      const track = carouselTrackRef.current;
      if (!active || active.axis !== 'horizontal' || !track) {
        autoScrollRafRef.current = null;
        return;
      }

      const dt = Math.min(48, Math.max(0, now - lastTime));
      lastTime = now;

      const rect = track.getBoundingClientRect();
      const edgeZone = Math.min(84, rect.width / 3);
      const pointerX = lastPointerRef.current.x;

      let speed = 0;
      if (pointerX < rect.left + edgeZone) {
        const depth = (rect.left + edgeZone - pointerX) / edgeZone;
        speed = -Math.min(1.8, depth) * 0.55 * dt;
      } else if (pointerX > rect.right - edgeZone) {
        const depth = (pointerX - (rect.right - edgeZone)) / edgeZone;
        speed = Math.min(1.8, depth) * 0.55 * dt;
      }

      if (Math.abs(speed) > 0.2) {
        const prevLeft = track.scrollLeft;
        track.scrollLeft += speed;
        if (track.scrollLeft !== prevLeft) {
          updateDropPositionFromPoint(
            lastPointerRef.current.x,
            lastPointerRef.current.y,
          );
          syncCarouselEdges();
        }
      }

      autoScrollRafRef.current = window.requestAnimationFrame(step);
    };

    autoScrollRafRef.current = window.requestAnimationFrame(step);
  }, [syncCarouselEdges, updateDropPositionFromPoint]);

  /**
   * カルーセルトラックを左右ボタンから一定量スクロールする。
   *
   * @param direction `'previous'`（左）または `'next'`（右）
   */
  function scrollCarouselBy(direction: 'previous' | 'next') {
    const track = carouselTrackRef.current;
    if (!track) {
      return;
    }
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const step = Math.max(160, Math.round(track.clientWidth * 0.78));
    track.scrollBy({
      left: direction === 'next' ? step : -step,
      behavior: reduced ? 'auto' : 'smooth',
    });
  }

  /**
   * ドラッグハンドル上のプライマリポインター押下で並べ替えドラッグを開始する。
   *
   * @param event ポインターダウンイベント
   * @param index ドラッグ元の画像インデックス
   * @param axis `'grid'` または `'horizontal'`
   */
  function handleReorderPointerDown(
    event: React.PointerEvent<HTMLButtonElement>,
    index: number,
    axis: 'grid' | 'horizontal',
  ) {
    if (event.button !== 0 || images.length <= 1) {
      return;
    }
    if (dragRef.current && dragRef.current.pointerId !== event.pointerId) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();

    const handleEl = event.currentTarget;
    try {
      handleEl.setPointerCapture(event.pointerId);
    } catch {
      // 非対応環境ではそのまま続行
    }

    lastPointerRef.current = { x: event.clientX, y: event.clientY };
    dragRef.current = {
      pointerId: event.pointerId,
      fromIndex: index,
      insertIndex: index,
      axis,
      handleEl,
    };
    setDragVisual({ fromIndex: index, insertIndex: index });

    if (axis === 'horizontal') {
      ensureHorizontalAutoScroll();
    }
  }

  /**
   * ドラッグ中のポインター移動を追跡して挿入先インジケーターを更新する。
   *
   * @param event ポインタームーブイベント
   */
  function handleReorderPointerMove(
    event: React.PointerEvent<HTMLButtonElement>,
  ) {
    const active = dragRef.current;
    if (!active || active.pointerId !== event.pointerId) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    lastPointerRef.current = { x: event.clientX, y: event.clientY };
    updateDropPositionFromPoint(event.clientX, event.clientY);
  }

  /**
   * ポインター解放時に配列順を確定更新する。
   *
   * @param event ポインターアップイベント
   */
  function handleReorderPointerUp(event: React.PointerEvent<HTMLButtonElement>) {
    const active = dragRef.current;
    if (!active || active.pointerId !== event.pointerId) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();

    const { fromIndex, insertIndex } = active;
    finishDragCleanup();

    const isNoOp = insertIndex === fromIndex || insertIndex === fromIndex + 1;
    if (isNoOp) {
      return;
    }

    const nextImages = reorderGalleryImages(images, fromIndex, insertIndex);
    const destIndex = insertIndex > fromIndex ? insertIndex - 1 : insertIndex;
    updateAttributes({ images: nextImages });
    announce(`画像を ${destIndex + 1} 番目へ移動しました。`);
  }

  /**
   * ポインターキャンセルまたはキャプチャ喪失時にドラッグを安全に中止する。
   *
   * @param event ポインターイベント
   */
  function handleReorderPointerCancel(
    event: React.PointerEvent<HTMLButtonElement>,
  ) {
    const active = dragRef.current;
    if (!active || active.pointerId !== event.pointerId) {
      return;
    }
    finishDragCleanup();
  }

  /**
   * キーボード矢印キーによる画像並べ替えを実行し、移動後もフォーカスを同じ画像のハンドルに維持する。
   *
   * @param event キーダウンイベント
   * @param index 現在フォーカスされている画像のインデックス
   */
  function handleHandleKeyDown(
    event: React.KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    if (images.length <= 1) {
      return;
    }

    let delta = 0;
    if (event.key === 'ArrowLeft') {
      delta = -1;
    } else if (event.key === 'ArrowRight') {
      delta = 1;
    } else if (layout === 'grid' && event.key === 'ArrowUp') {
      delta = -columns;
    } else if (layout === 'grid' && event.key === 'ArrowDown') {
      delta = columns;
    } else {
      return;
    }

    const targetIndex = Math.max(0, Math.min(images.length - 1, index + delta));
    if (targetIndex === index) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();

    const insertIndex = targetIndex > index ? targetIndex + 1 : targetIndex;
    const nextImages = reorderGalleryImages(images, index, insertIndex);
    updateAttributes({ images: nextImages });
    announce(`画像を ${targetIndex + 1} 番目へ移動しました。`);

    window.requestAnimationFrame(() => {
      const nextItem = itemRefs.current[targetIndex];
      const nextHandle = handleRefs.current[targetIndex];
      nextItem?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      nextHandle?.focus({ preventScroll: true });
    });
  }

  /**
   * 指定インデックスの画像をギャラリーから削除する。
   *
   * @param removeIndex 削除対象のインデックス
   */
  function handleRemoveImage(removeIndex: number) {
    const nextImages = images.filter((_, idx) => idx !== removeIndex);
    updateAttributes({ images: nextImages });
    announce(`画像を削除しました（残り ${nextImages.length} 枚）。`);
  }

  /**
   * メディアピッカーから選択された画像を既存ギャラリーの末尾へ追加する。
   *
   * @param added 追加する画像配列
   */
  function handleAppendImages(added: GalleryImageItem[]) {
    if (added.length === 0) {
      return;
    }
    const nextImages = [...images, ...added];
    updateAttributes({ images: nextImages });
    announce(`${added.length} 枚の画像を追加しました。`);
  }

  /**
   * ギャラリー上へ直接ドロップされた画像ファイルを R2 へアップロードして末尾へ追加する。
   *
   * @param files ドロップされた画像ファイル配列
   */
  async function handleUploadDroppedFiles(files: File[]) {
    const toastId = toast({
      type: 'loading',
      title:
        files.length === 1
          ? 'ギャラリー画像をアップロード中...'
          : `${files.length} 件のギャラリー画像をアップロード中...`,
    });
    const uploadedItems: GalleryImageItem[] = [];
    let failedMessage: string | null = null;

    try {
      for (const file of files) {
        try {
          const uploaded = await uploadMediaFile(file, mediaFolder);
          uploadedItems.push({
            src: uploaded.url,
            alt: deriveAltFromFileName(file.name),
          });
        } catch (err) {
          failedMessage =
            err instanceof Error
              ? err.message
              : '画像のアップロードに失敗しました。';
        }
      }

      if (uploadedItems.length > 0) {
        const nextImages = [...images, ...uploadedItems];
        updateAttributes({ images: nextImages });

        if (failedMessage) {
          update(toastId, {
            type: 'warning',
            title: `${uploadedItems.length} 件をギャラリーへ追加しました（一部失敗）`,
            description: failedMessage,
          });
        } else {
          update(toastId, {
            type: 'success',
            title:
              uploadedItems.length === 1
                ? '画像をギャラリーへ追加しました'
                : `${uploadedItems.length} 件の画像をギャラリーへ追加しました`,
          });
        }
        return;
      }

      if (failedMessage) {
        update(toastId, {
          type: 'error',
          title: '画像のアップロードに失敗しました',
          description: failedMessage,
        });
        return;
      }

      dismiss(toastId);
    } catch (err) {
      update(toastId, {
        type: 'error',
        title: '画像のアップロードに失敗しました',
        description:
          err instanceof Error
            ? err.message
            : '画像のアップロード中に予期しないエラーが発生しました。',
      });
    }
  }

  /**
   * 指定アイテムインデックスに対してドロップ挿入エッジ（`'before'` / `'after'` / `undefined`）を返す。
   * 元のスロット自身へのドロップ（no-op）にはインジケーターを出さない。
   *
   * @param index 対象アイテムのインデックス
   * @returns ドロップエッジ文字列または `undefined`
   */
  function getDropEdgeForIndex(index: number): 'before' | 'after' | undefined {
    if (!dragVisual) {
      return undefined;
    }
    const { fromIndex, insertIndex } = dragVisual;
    if (insertIndex === fromIndex || insertIndex === fromIndex + 1) {
      return undefined;
    }
    if (insertIndex === index) {
      return 'before';
    }
    if (insertIndex === images.length && index === images.length - 1) {
      return 'after';
    }
    return undefined;
  }

  const isHighlighted = selected || fileDropActive;

  return (
    <NodeViewWrapper
      className={`${styles.galleryRoot} ${
        isHighlighted
          ? 'ring-2 ring-(--accent) ring-offset-2 ring-offset-(--cms-page-bg)'
          : ''
      }`}
      data-selected={selected ? 'true' : 'false'}
      data-reordering={dragVisual ? 'true' : 'false'}
      data-file-drop={fileDropActive ? 'true' : 'false'}
      data-gallery-node="true"
      contentEditable={false}
      onDragEnter={(event: React.DragEvent<HTMLDivElement>) => {
        if (!hasDraggedFiles(event.dataTransfer)) {
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        fileDragDepthRef.current += 1;
        setFileDropActive(true);
      }}
      onDragOver={(event: React.DragEvent<HTMLDivElement>) => {
        if (!hasDraggedFiles(event.dataTransfer)) {
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        event.dataTransfer.dropEffect = 'copy';
      }}
      onDragLeave={(event: React.DragEvent<HTMLDivElement>) => {
        if (!hasDraggedFiles(event.dataTransfer)) {
          return;
        }
        event.stopPropagation();
        fileDragDepthRef.current = Math.max(0, fileDragDepthRef.current - 1);
        if (fileDragDepthRef.current === 0) {
          setFileDropActive(false);
        }
      }}
      onDrop={(event: React.DragEvent<HTMLDivElement>) => {
        fileDragDepthRef.current = 0;
        setFileDropActive(false);
        if (!hasDraggedFiles(event.dataTransfer)) {
          return;
        }
        const files = Array.from(event.dataTransfer.files ?? []).filter((file) =>
          file.type.startsWith('image/'),
        );
        if (files.length === 0) {
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        void handleUploadDroppedFiles(files);
      }}
    >
      {images.length === 0 ? (
        <div className={styles.emptyBox}>
          <p className={styles.emptyText}>
            画像がありません。画像を追加するか、ここへドロップしてください。
          </p>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setPickerOpen(true)}
          >
            <span className="inline-flex items-center gap-1.5">
              <GalleryAdd size={14} aria-hidden="true" />
              <span>画像を選択</span>
            </span>
          </Button>
        </div>
      ) : layout === 'grid' ? (
        <ul
          data-gallery-list="true"
          className={styles.grid}
          style={{ '--gallery-cols': String(columns) } as CSSProperties}
          aria-label="グリッドギャラリー画像一覧"
        >
          {images.map((image, idx) => (
            <li
              key={`${image.src}-${idx}`}
              ref={(el) => {
                itemRefs.current[idx] = el;
              }}
              data-gallery-item="true"
              className={styles.gridTile}
              data-dragging-source={
                dragVisual?.fromIndex === idx ? 'true' : 'false'
              }
              data-drop-edge={getDropEdgeForIndex(idx)}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                data-gallery-img="true"
                src={image.src}
                alt={image.alt}
                loading="lazy"
                decoding="async"
                draggable={false}
                className={styles.gridImg}
              />

              {images.length > 1 ? (
                <button
                  ref={(el) => {
                    handleRefs.current[idx] = el;
                  }}
                  type="button"
                  className={styles.tileHandle}
                  aria-label={`画像 ${idx + 1} をドラッグまたは矢印キーで並べ替え`}
                  title="ドラッグまたは矢印キーで並べ替え"
                  onPointerDown={(event) =>
                    handleReorderPointerDown(event, idx, 'grid')
                  }
                  onPointerMove={handleReorderPointerMove}
                  onPointerUp={handleReorderPointerUp}
                  onPointerCancel={handleReorderPointerCancel}
                  onLostPointerCapture={handleReorderPointerCancel}
                  onKeyDown={(event) => handleHandleKeyDown(event, idx)}
                >
                  <More2 size={14} aria-hidden="true" />
                </button>
              ) : null}

              <button
                type="button"
                className={styles.tileRemove}
                aria-label={`画像 ${idx + 1} を削除`}
                title="この画像を削除"
                onClick={(event) => {
                  event.stopPropagation();
                  handleRemoveImage(idx);
                }}
              >
                <Xmark size={13} aria-hidden="true" />
              </button>

              <span className={styles.tileOrderBadge} aria-hidden="true">
                {idx + 1}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <div className={styles.carouselStage}>
          {images.length > 1 ? (
            <div className={styles.carouselNav}>
              <button
                ref={prevBtnRef}
                type="button"
                className={styles.carouselNavBtn}
                aria-label="左へスクロール"
                disabled={!scrollEdges.canPrev}
                onClick={(event) => {
                  event.stopPropagation();
                  scrollCarouselBy('previous');
                }}
              >
                <ChevronLeft size={16} aria-hidden="true" />
              </button>
              <button
                ref={nextBtnRef}
                type="button"
                className={styles.carouselNavBtn}
                aria-label="右へスクロール"
                disabled={!scrollEdges.canNext}
                onClick={(event) => {
                  event.stopPropagation();
                  scrollCarouselBy('next');
                }}
              >
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            </div>
          ) : null}

          <ul
            ref={carouselTrackRef}
            data-gallery-list="true"
            className={styles.carouselTrack}
            aria-label="カルーセル画像一覧（横スクロール・並べ替え可能）"
          >
            {images.map((image, idx) => (
              <li
                key={`${image.src}-${idx}`}
                ref={(el) => {
                  itemRefs.current[idx] = el;
                }}
                data-gallery-item="true"
                className={styles.carouselItem}
                data-dragging-source={
                  dragVisual?.fromIndex === idx ? 'true' : 'false'
                }
                data-drop-edge={getDropEdgeForIndex(idx)}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  data-gallery-img="true"
                  src={image.src}
                  alt={image.alt}
                  loading="lazy"
                  decoding="async"
                  draggable={false}
                  className={styles.carouselImg}
                  onLoad={syncCarouselEdges}
                />

                {images.length > 1 ? (
                  <button
                    ref={(el) => {
                      handleRefs.current[idx] = el;
                    }}
                    type="button"
                    className={styles.tileHandle}
                    aria-label={`画像 ${idx + 1} をドラッグまたは矢印キーで並べ替え`}
                    title="ドラッグまたは矢印キーで並べ替え"
                    onPointerDown={(event) =>
                      handleReorderPointerDown(event, idx, 'horizontal')
                    }
                    onPointerMove={handleReorderPointerMove}
                    onPointerUp={handleReorderPointerUp}
                    onPointerCancel={handleReorderPointerCancel}
                    onLostPointerCapture={handleReorderPointerCancel}
                    onKeyDown={(event) => handleHandleKeyDown(event, idx)}
                  >
                    <More2 size={14} aria-hidden="true" />
                  </button>
                ) : null}

                <button
                  type="button"
                  className={styles.tileRemove}
                  aria-label={`画像 ${idx + 1} を削除`}
                  title="この画像を削除"
                  onClick={(event) => {
                    event.stopPropagation();
                    handleRemoveImage(idx);
                  }}
                >
                  <Xmark size={13} aria-hidden="true" />
                </button>

                <span className={styles.tileOrderBadge} aria-hidden="true">
                  {idx + 1}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* 並べ替え・削除結果のスクリーンリーダー向けライブリージョン */}
      <span className={styles.srOnly} role="status" aria-live="polite">
        {liveAnnouncement}
      </span>

      {/* 空状態からの画像追加用メディアピッカーダイアログ */}
      <MediaPickerDialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        folder={mediaFolder}
        title="ギャラリーへ画像を追加"
        multiple
        onSelect={(url, key) => {
          const fallbackAlt = key
            ? deriveAltFromFileName(key.split('/').pop() ?? '')
            : '';
          handleAppendImages([{ src: url, alt: fallbackAlt }]);
        }}
        onSelectMultiple={(selectedItems) => {
          handleAppendImages(
            selectedItems.map((entry) => ({
              src: entry.url,
              alt: deriveAltFromFileName(entry.key.split('/').pop() ?? ''),
            })),
          );
        }}
      />
    </NodeViewWrapper>
  );
}

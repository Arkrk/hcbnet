'use client';

import { memo, useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import type { MediaObject } from '@hcbnet/types';
import { Check, Copy } from 'reicon-react';
import styles from './MediaGrid.module.css';

const LONG_PRESS_DURATION_MS = 450;
const LONG_PRESS_MOVE_THRESHOLD_PX = 8;
/** 初期ビューポート内に収まる先頭タイル数（これ以降のタイルのみ `content-visibility: auto` を適用） */
const ABOVE_FOLD_TILE_COUNT = 18;
/** グリッドサムネイル用のレスポンシブ `sizes` ヒント */
const TILE_IMAGE_SIZES =
  '(max-width: 640px) 46vw, (max-width: 1024px) 24vw, 200px';

export interface MediaGridProps {
  /** グリッド表示するメディアアイテム一覧 */
  items: MediaObject[];
  /** `manage` は複数選択・URL コピー対応の管理用、`pick` はピッカー選択用 */
  mode: 'manage' | 'pick';
  /** `pick` モードで複数選択を許可するか（既定値: `false`） */
  multiple?: boolean;
  /** 現在選択中のオブジェクトキー集合（`manage` および複数選択 `pick` で使用） */
  selectedKeys?: ReadonlySet<string>;
  /** `manage` モードで選択状態をトグルするコールバック */
  onToggleSelect?: (key: string) => void;
  /** `manage` モードで URL コピーを実行するコールバック */
  onCopyUrl?: (item: MediaObject) => Promise<void> | void;
  /** `manage` モードで非選択中にタイルをクリックしたときの詳細表示コールバック */
  onInspect?: (item: MediaObject) => void;
  /** `pick` モードでタイルをクリックしたときの画像選択コールバック */
  onPick?: (item: MediaObject) => void;
  /** グリッドリストのアクセシブル名 */
  ariaLabel?: string;
}

interface MediaGridTileProps {
  item: MediaObject;
  deferred: boolean;
  priorityLoad: boolean;
  mode: 'manage' | 'pick';
  multiple: boolean;
  selected: boolean;
  selectionMode: boolean;
  copied: boolean;
  onToggleSelect?: (key: string) => void;
  onCopyUrl?: (item: MediaObject) => void;
  onInspect?: (item: MediaObject) => void;
  onPick?: (item: MediaObject) => void;
}

/**
 * `next/image` によるサーバーサイド縮小サムネイル最適化を適用すべき URL かを判定する。
 * GIF（アニメーション維持）および非 HTTP(S) URL はそのまま配信する。
 *
 * @param url 画像の公開 URL
 * @returns 最適化をバイパスする場合は `true`
 */
function shouldBypassImageOptimization(url: string): boolean {
  if (!/^https?:\/\//i.test(url)) {
    return true;
  }
  return /\.gif(?:$|[?#])/i.test(url);
}

/**
 * 単一のメディア画像タイルを描画するメモ化内部コンポーネント。
 * `next/image` による縮小 WebP/AVIF サムネイルと 1:1 `object-fit: contain` 表示を組み合わせ、
 * 選択・コピー時に該当タイルのみ再レンダリングされるよう最適化する。
 *
 * @param props タイル表示・選択・コピー・クリック用プロパティ
 * @returns メディアタイル `<li>` 要素
 */
const MediaGridTile = memo(function MediaGridTile({
  item,
  deferred,
  priorityLoad,
  mode,
  multiple,
  selected,
  selectionMode,
  copied,
  onToggleSelect,
  onCopyUrl,
  onInspect,
  onPick,
}: MediaGridTileProps) {
  const fileName = item.key.split('/').pop() ?? item.key;
  const pressTimerRef = useRef<number | null>(null);
  const pressStartRef = useRef<{ x: number; y: number } | null>(null);
  const longPressFiredRef = useRef(false);

  /**
   * 進行中のモバイル長押しタイマーを安全にクリアする。
   */
  function clearLongPressTimer() {
    if (pressTimerRef.current !== null) {
      window.clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
    pressStartRef.current = null;
  }

  useEffect(() => {
    return () => {
      if (pressTimerRef.current !== null) {
        window.clearTimeout(pressTimerRef.current);
      }
    };
  }, []);

  /**
   * タッチ／ペン操作の長押しを検知して選択状態へ切り替える。
   *
   * @param event ポインターダウンイベント
   */
  function handlePointerDown(event: React.PointerEvent<HTMLButtonElement>) {
    if (mode !== 'manage' || !onToggleSelect) {
      return;
    }
    if (event.pointerType !== 'touch' && event.pointerType !== 'pen') {
      return;
    }
    longPressFiredRef.current = false;
    clearLongPressTimer();
    pressStartRef.current = { x: event.clientX, y: event.clientY };
    pressTimerRef.current = window.setTimeout(() => {
      pressTimerRef.current = null;
      longPressFiredRef.current = true;
      onToggleSelect(item.key);
      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.vibrate === 'function'
      ) {
        navigator.vibrate(10);
      }
    }, LONG_PRESS_DURATION_MS);
  }

  /**
   * スクロール等の指移動がしきい値を超えた場合は長押し判定をキャンセルする。
   *
   * @param event ポインタームーブイベント
   */
  function handlePointerMove(event: React.PointerEvent<HTMLButtonElement>) {
    if (!pressStartRef.current || pressTimerRef.current === null) {
      return;
    }
    const dx = Math.abs(event.clientX - pressStartRef.current.x);
    const dy = Math.abs(event.clientY - pressStartRef.current.y);
    if (
      dx > LONG_PRESS_MOVE_THRESHOLD_PX ||
      dy > LONG_PRESS_MOVE_THRESHOLD_PX
    ) {
      clearLongPressTimer();
    }
  }

  /**
   * PC 右クリック時にブラウザ既定メニューを抑止し、対象画像の選択状態を切り替える。
   *
   * @param event コンテキストメニューイベント
   */
  function handleContextMenu(event: React.MouseEvent<HTMLLIElement>) {
    if (mode !== 'manage' || !onToggleSelect) {
      return;
    }
    event.preventDefault();
    if (longPressFiredRef.current) {
      return;
    }
    onToggleSelect(item.key);
  }

  /**
   * タイル本体クリック時の動作をモードと選択状態に応じて振り分ける。
   */
  function handleTileClick() {
    if (longPressFiredRef.current) {
      longPressFiredRef.current = false;
      return;
    }

    if (mode === 'pick') {
      onPick?.(item);
      return;
    }

    if (selectionMode) {
      onToggleSelect?.(item.key);
      return;
    }

    onInspect?.(item);
  }

  return (
    <li
      className={deferred ? `${styles.tile} ${styles.tileDeferred}` : styles.tile}
      data-mode={mode}
      data-selected={selected ? 'true' : 'false'}
      onContextMenu={handleContextMenu}
    >
      <button
        type="button"
        className={styles.tileTrigger}
        title={item.key}
        aria-pressed={mode === 'pick' && multiple ? selected : undefined}
        aria-label={
          mode === 'pick'
            ? multiple
              ? selected
                ? `${fileName} の選択を解除`
                : `${fileName} を選択`
              : `${fileName} を選択`
            : selectionMode
              ? `${fileName} の選択を切り替え`
              : `${fileName} を全画面プレビュー`
        }
        onClick={handleTileClick}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={clearLongPressTimer}
        onPointerCancel={clearLongPressTimer}
      >
        <Image
          src={item.url}
          alt={fileName}
          fill
          sizes={TILE_IMAGE_SIZES}
          quality={72}
          unoptimized={shouldBypassImageOptimization(item.url)}
          loading={priorityLoad ? 'eager' : 'lazy'}
          decoding="async"
          draggable={false}
          className={styles.tileImage}
        />
      </button>

      {mode === 'manage' ? (
        <>
          <button
            type="button"
            className={`${styles.overlayBtn} ${styles.selectBtn}`}
            aria-label={
              selected ? `${fileName} の選択を解除` : `${fileName} を選択`
            }
            aria-pressed={selected}
            onClick={(event) => {
              event.stopPropagation();
              onToggleSelect?.(item.key);
            }}
          >
            <span className={styles.selectCircle}>
              {selected ? <Check size={12} aria-hidden="true" /> : null}
            </span>
          </button>

          <button
            type="button"
            className={`${styles.overlayBtn} ${styles.copyBtn}`}
            data-copied={copied ? 'true' : 'false'}
            aria-label={`${fileName} の URL をコピー`}
            title="URLをコピー"
            onClick={(event) => {
              event.stopPropagation();
              onCopyUrl?.(item);
            }}
          >
            <span className={styles.copyCircle}>
              {copied ? (
                <Check size={13} aria-hidden="true" />
              ) : (
                <Copy size={13} aria-hidden="true" />
              )}
            </span>
          </button>
        </>
      ) : (
        <>
          {multiple ? (
            <span className={styles.pickBadge} aria-hidden="true">
              <span className={styles.selectCircle}>
                {selected ? <Check size={12} aria-hidden="true" /> : null}
              </span>
            </span>
          ) : null}
          <span className={styles.pickCaption} aria-hidden="true">
            {fileName}
          </span>
        </>
      )}
    </li>
  );
});

/**
 * メディア管理画面およびメディア選択ダイアログで共有する 1:1 フォトグリッドコンポーネント。
 * コンテナ幅に応じて 2〜6 列へ自動調整し、`next/image` サムネイル最適化・メモ化・
 * オフスクリーン描画遅延により大量画像でも軽快な操作性を維持する。
 *
 * @param props 表示アイテム一覧・モード・選択／コピー／詳細ハンドラ
 * @returns メディアグリッド JSX 要素
 */
export function MediaGrid({
  items,
  mode,
  multiple = false,
  selectedKeys,
  onToggleSelect,
  onCopyUrl,
  onInspect,
  onPick,
  ariaLabel = 'メディア一覧',
}: MediaGridProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const onCopyUrlRef = useRef(onCopyUrl);

  useEffect(() => {
    onCopyUrlRef.current = onCopyUrl;
  }, [onCopyUrl]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  /**
   * URL コピー処理を実行し、対象タイルのチェックアイコンを短時間点灯させる。
   * 安定した関数参照を保つことでメモ化タイルの不要な再レンダリングを防ぐ。
   *
   * @param item コピー対象のメディアオブジェクト
   */
  const handleCopy = useCallback((item: MediaObject) => {
    const callback = onCopyUrlRef.current;
    if (!callback) {
      return;
    }
    void Promise.resolve(callback(item)).then(() => {
      setCopiedKey(item.key);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedKey(null);
        copyTimerRef.current = null;
      }, 1600);
    });
  }, []);

  const selectionMode = (selectedKeys?.size ?? 0) > 0;

  return (
    <div className={styles.gridWrap}>
      <ul
        className={styles.grid}
        data-selecting={selectionMode ? 'true' : 'false'}
        aria-label={ariaLabel}
      >
        {items.map((item, index) => (
          <MediaGridTile
            key={item.key}
            item={item}
            deferred={index >= ABOVE_FOLD_TILE_COUNT}
            priorityLoad={index < 12}
            mode={mode}
            multiple={multiple}
            selected={Boolean(selectedKeys?.has(item.key))}
            selectionMode={selectionMode}
            copied={copiedKey === item.key}
            onToggleSelect={onToggleSelect}
            onCopyUrl={onCopyUrl ? handleCopy : undefined}
            onInspect={onInspect}
            onPick={onPick}
          />
        ))}
      </ul>
    </div>
  );
}

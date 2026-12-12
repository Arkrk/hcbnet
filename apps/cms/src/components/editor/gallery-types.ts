export type GalleryLayout = 'grid' | 'carousel';

export type GalleryColumns = 2 | 3 | 4;

export interface GalleryImageItem {
  src: string;
  alt: string;
}

export const GALLERY_COLUMN_OPTIONS: GalleryColumns[] = [2, 3, 4];

/**
 * 任意の値をグリッドギャラリーの有効な列数（`2` / `3` / `4`）へ正規化する。
 *
 * @param value 入力された列数（数値・文字列・未定義）
 * @returns 正規化済みの列数（既定値: `3`）
 */
export function normalizeGalleryColumns(value: unknown): GalleryColumns {
  const num =
    typeof value === 'number'
      ? value
      : typeof value === 'string'
        ? Number.parseInt(value, 10)
        : Number.NaN;
  if (num === 2) return 2;
  if (num === 4) return 4;
  return 3;
}

/**
 * ギャラリー画像配列の指定要素を別の挿入位置へ移動した新しい配列を返す。
 *
 * @param items 元の画像配列
 * @param fromIndex 移動元のインデックス
 * @param insertIndex 挿入先のインデックス（移動前の配列基準 `0..items.length`）
 * @returns 並べ替え後の新しい画像配列
 */
export function reorderGalleryImages(
  items: readonly GalleryImageItem[],
  fromIndex: number,
  insertIndex: number,
): GalleryImageItem[] {
  if (
    fromIndex < 0 ||
    fromIndex >= items.length ||
    insertIndex < 0 ||
    insertIndex > items.length
  ) {
    return [...items];
  }
  const targetIndex = insertIndex > fromIndex ? insertIndex - 1 : insertIndex;
  if (targetIndex === fromIndex) {
    return [...items];
  }
  const next = [...items];
  const [moved] = next.splice(fromIndex, 1);
  if (!moved) {
    return [...items];
  }
  next.splice(targetIndex, 0, moved);
  return next;
}

/**
 * ギャラリー設定および画像配列を `:::gallery{cols="N"}` または `:::carousel` の Markdown ブロック文字列へ変換する。
 *
 * @param layout ギャラリーの表示形式（`'grid'` または `'carousel'`）
 * @param images 画像アイテム配列
 * @param columns グリッド形式時の列数（既定値: `3`）
 * @returns Markdown ブロック文字列
 */
export function serializeGalleryMarkdown(
  layout: GalleryLayout,
  images: readonly GalleryImageItem[],
  columns: GalleryColumns = 3,
): string {
  const header =
    layout === 'carousel'
      ? ':::carousel'
      : `:::gallery{cols="${normalizeGalleryColumns(columns)}"}`;
  const lines = images
    .filter((img) => img.src.trim().length > 0)
    .map((img) => {
      const safeAlt = img.alt.replace(/[\r\n]+/g, ' ').replace(/\]/g, '\\]').trim();
      const safeSrc = img.src.trim();
      return `![${safeAlt}](${safeSrc})`;
    });
  if (lines.length === 0) {
    return `${header}\n:::`;
  }
  return `${header}\n${lines.join('\n')}\n:::`;
}

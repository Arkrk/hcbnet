import type { MediaUploadResult, PostType } from '@hcbnet/types';

/** メディアライブラリで扱う標準の保存先プレフィックス一覧 */
export const MEDIA_FOLDERS = [
  'blog',
  'diary',
  'works',
  'girls',
  'gadgets',
  'about',
] as const;

export type MediaFolder = (typeof MEDIA_FOLDERS)[number];

export type MediaFolderTabValue = 'all' | MediaFolder | 'other';

/** 保存先選択 UI（Select 等）で使用する選択肢一覧 */
export const MEDIA_FOLDER_OPTIONS: Array<{ value: MediaFolder; label: string }> = [
  { value: 'blog', label: 'blog（ブログ記事）' },
  { value: 'diary', label: 'diary（日記）' },
  { value: 'works', label: 'works（制作物）' },
  { value: 'girls', label: 'girls（Girls ギャラリー）' },
  { value: 'gadgets', label: 'gadgets（Gadgets ギャラリー）' },
  { value: 'about', label: 'about（About ページ）' },
];

/** メディア一覧・ピッカー上部のプレフィックス切替タブ定義 */
export const MEDIA_FOLDER_TABS: Array<{ value: MediaFolderTabValue; label: string }> = [
  { value: 'all', label: 'すべて' },
  { value: 'blog', label: 'blog' },
  { value: 'diary', label: 'diary' },
  { value: 'works', label: 'works' },
  { value: 'girls', label: 'girls' },
  { value: 'gadgets', label: 'gadgets' },
  { value: 'about', label: 'about' },
  { value: 'other', label: 'その他' },
];

/** クライアント側で許可する画像 MIME タイプ一覧 */
export const CLIENT_ALLOWED_MEDIA_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
] as const;

/** ファイル選択ダイアログ用の accept 属性文字列 */
export const MEDIA_FILE_ACCEPT = CLIENT_ALLOWED_MEDIA_MIME_TYPES.join(',');

/** クライアント側で許容する画像ファイルサイズ上限（10MB） */
export const CLIENT_MAX_MEDIA_FILE_SIZE_BYTES = 10 * 1024 * 1024;

/**
 * 文字列が既知のメディア保存先フォルダ名かどうかを判定する。
 *
 * @param value 判定対象のフォルダ名
 * @returns 標準プレフィックスに含まれる場合は `true`
 */
export function isKnownMediaFolder(value: string): value is MediaFolder {
  return (MEDIA_FOLDERS as readonly string[]).includes(value);
}

/**
 * R2 オブジェクトキーの先頭プレフィックスから所属フォルダタブ値を判定する。
 *
 * @param key Cloudflare R2 のオブジェクトキー
 * @returns 標準プレフィックス名、または該当しない場合は `'other'`
 */
export function resolveMediaFolder(key: string): MediaFolder | 'other' {
  const prefix = key.split('/')[0] ?? '';
  if (isKnownMediaFolder(prefix)) {
    return prefix;
  }
  return 'other';
}

/**
 * 投稿種別（`blog` / `diary` / `work`）に対応する R2 保存先プレフィックスを返す。
 *
 * @param type 投稿種別
 * @returns R2 保存先プレフィックス（`blog` / `diary` / `works`）
 */
export function getPostMediaFolder(type: PostType): 'blog' | 'diary' | 'works' {
  if (type === 'work') {
    return 'works';
  }
  return type;
}

/**
 * クライアントから受け取った画像ファイルを検証し、`/api/media` 経由で Cloudflare R2 へアップロードする。
 *
 * @param file アップロード対象の画像ファイル
 * @param folder 保存先プレフィックス（既定値: `'blog'`）
 * @param options 任意の AbortSignal
 * @returns R2 へ保存されたオブジェクトキーおよび公開配信 URL
 */
export async function uploadMediaFile(
  file: File,
  folder = 'blog',
  options?: { signal?: AbortSignal },
): Promise<MediaUploadResult> {
  if (
    !(CLIENT_ALLOWED_MEDIA_MIME_TYPES as readonly string[]).includes(file.type)
  ) {
    throw new Error(
      `サポートされていない画像形式です（JPEG / PNG / WebP / GIF / AVIF を指定してください）。`,
    );
  }

  if (file.size === 0 || file.size > CLIENT_MAX_MEDIA_FILE_SIZE_BYTES) {
    throw new Error('画像ファイルサイズは 1B 以上 10MB 以下にしてください。');
  }

  const formData = new FormData();
  formData.append('file', file);
  formData.append('folder', folder);

  const response = await fetch('/api/media', {
    method: 'POST',
    body: formData,
    signal: options?.signal,
  });

  const data = (await response.json().catch(() => null)) as
    | (MediaUploadResult & { error?: string })
    | null;

  if (!response.ok || !data?.url) {
    throw new Error(data?.error ?? '画像のアップロードに失敗しました。');
  }

  return data;
}

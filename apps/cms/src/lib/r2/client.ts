import {
  CopyObjectCommand,
  DeleteObjectCommand,
  DeleteObjectsCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import type { MediaListResult, MediaObject, MediaUploadResult } from '@hcbnet/types';

export const ALLOWED_MEDIA_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
] as const;

export const MAX_MEDIA_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10MB

const MIME_TO_EXTENSION: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
};

export interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  publicUrl: string;
}

export interface MovedR2Object {
  fromKey: string;
  key: string;
  url: string;
}

export interface MoveR2ObjectsResult {
  moved: MovedR2Object[];
  skipped: string[];
}

let cachedR2Client: S3Client | null = null;
let cachedEndpoint = '';
let cachedAccessKeyId = '';

/**
 * Cloudflare R2 接続用の環境変数を検証して取得する。
 *
 * @returns 検証済みの R2 接続・公開配信設定
 */
export function getR2Config(): R2Config {
  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  const bucketName = process.env.R2_BUCKET_NAME;
  const publicUrl = process.env.R2_PUBLIC_URL;

  if (!accountId || !accessKeyId || !secretAccessKey || !bucketName || !publicUrl) {
    throw new Error(
      'Cloudflare R2 の環境変数（R2_ACCOUNT_ID / R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY / R2_BUCKET_NAME / R2_PUBLIC_URL）が不足しています。',
    );
  }

  return {
    accountId,
    accessKeyId,
    secretAccessKey,
    bucketName,
    publicUrl: publicUrl.replace(/\/+$/, ''),
  };
}

/**
 * S3 互換 API で Cloudflare R2 にアクセスするための S3Client を取得する。
 *
 * @returns Cloudflare R2 向け S3Client インスタンス
 */
export function getR2Client(): S3Client {
  const { accountId, accessKeyId, secretAccessKey } = getR2Config();
  const endpoint = `https://${accountId}.r2.cloudflarestorage.com`;

  if (
    cachedR2Client &&
    cachedEndpoint === endpoint &&
    cachedAccessKeyId === accessKeyId
  ) {
    return cachedR2Client;
  }

  cachedR2Client = new S3Client({
    region: 'auto',
    endpoint,
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
  });
  cachedEndpoint = endpoint;
  cachedAccessKeyId = accessKeyId;

  return cachedR2Client;
}

/**
 * オブジェクトキーを安全な形式へ検証する（パストラバーサル防止）。
 *
 * @param key R2 バケット内のオブジェクトキー
 * @returns 前後の不要なスラッシュを除去した安全なオブジェクトキー
 */
export function sanitizeR2ObjectKey(key: string): string {
  const normalized = key.trim().replace(/^\/+/, '');
  if (!normalized || normalized.includes('..') || normalized.includes('\\')) {
    throw new Error(`不正なオブジェクトキーです: ${key}`);
  }
  return normalized;
}

/**
 * R2 オブジェクトキーから設定済みカスタムドメインベースの公開配信URLを生成する。
 *
 * @param key R2 バケット内のオブジェクトキー
 * @returns カスタムドメイン配信用の完全URL
 */
export function buildR2PublicUrl(key: string): string {
  const { publicUrl } = getR2Config();
  const safeKey = sanitizeR2ObjectKey(key);
  const encodedPath = safeKey
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
  return `${publicUrl}/${encodedPath}`;
}

/**
 * アップロード元ファイル名と MIME タイプから一意かつ安全な R2 オブジェクトキーを生成する。
 *
 * @param fileName 元のファイル名
 * @param contentType 検証済みの MIME タイプ
 * @param folder 保存先プレフィックス（既定値: `'uploads'`）
 * @returns `folder/YYYY/MM/uuid-name.ext` 形式のオブジェクトキー
 */
export function generateR2ObjectKey(
  fileName: string,
  contentType: string,
  folder = 'uploads',
): string {
  const ext = MIME_TO_EXTENSION[contentType];
  if (!ext) {
    throw new Error(`許可されていない画像形式です: ${contentType}`);
  }

  const baseName = fileName
    .replace(/\.[^.]+$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);

  const now = new Date();
  const year = String(now.getUTCFullYear());
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  const cleanFolder = sanitizeR2ObjectKey(folder).replace(/\/+$/, '');
  const uniqueId = crypto.randomUUID().slice(0, 8);
  const suffix = baseName ? `${uniqueId}-${baseName}` : uniqueId;

  return `${cleanFolder}/${year}/${month}/${suffix}.${ext}`;
}

/**
 * 既存 R2 オブジェクトキーの先頭プレフィックスを指定フォルダへ差し替えた移動先キーを生成する。
 *
 * @param sourceKey 移動元のオブジェクトキー
 * @param targetFolder 移動先の単一フォルダ名
 * @returns 移動後のオブジェクトキー
 */
export function buildMovedR2ObjectKey(
  sourceKey: string,
  targetFolder: string,
): string {
  const safeSourceKey = sanitizeR2ObjectKey(sourceKey);
  const safeFolder = sanitizeR2ObjectKey(targetFolder).replace(/\/+$/, '');
  if (!safeFolder || safeFolder.includes('/')) {
    throw new Error(`不正な移動先フォルダです: ${targetFolder}`);
  }

  const segments = safeSourceKey.split('/');
  if (segments.length > 1) {
    return `${safeFolder}/${segments.slice(1).join('/')}`;
  }
  return `${safeFolder}/${safeSourceKey}`;
}

/**
 * Cloudflare R2 バケット内の画像オブジェクト一覧を取得する。
 *
 * @param options プレフィックス・ページネーションカーソル・最大取得件数
 * @returns カスタムドメインURL付きオブジェクト一覧と次ページ情報
 */
export async function listR2Objects(options?: {
  prefix?: string;
  cursor?: string;
  maxKeys?: number;
}): Promise<MediaListResult> {
  const client = getR2Client();
  const { bucketName } = getR2Config();

  const response = await client.send(
    new ListObjectsV2Command({
      Bucket: bucketName,
      Prefix: options?.prefix,
      ContinuationToken: options?.cursor,
      MaxKeys: options?.maxKeys ?? 50,
    }),
  );

  const items: MediaObject[] = (response.Contents ?? [])
    .filter((obj): obj is NonNullable<typeof obj> & { Key: string } => Boolean(obj.Key))
    .map((obj) => ({
      key: obj.Key,
      url: buildR2PublicUrl(obj.Key),
      size: obj.Size ?? 0,
      lastModified: obj.LastModified ? obj.LastModified.toISOString() : null,
      etag: obj.ETag?.replaceAll('"', ''),
    }))
    .sort((a, b) => {
      if (!a.lastModified && !b.lastModified) return 0;
      if (!a.lastModified) return 1;
      if (!b.lastModified) return -1;
      return b.lastModified.localeCompare(a.lastModified);
    });

  return {
    items,
    nextCursor: response.NextContinuationToken ?? null,
    isTruncated: Boolean(response.IsTruncated),
  };
}

/**
 * 画像ファイルを検証し、Cloudflare R2 バケットへアップロードする。
 *
 * @param params バイナリ本体・MIMEタイプ・元ファイル名・保存先フォルダ
 * @returns 保存されたキーおよびカスタムドメイン公開URLを含む結果
 */
export async function uploadR2Object(params: {
  body: Uint8Array;
  contentType: string;
  fileName: string;
  folder?: string;
}): Promise<MediaUploadResult> {
  const { body, contentType, fileName, folder } = params;

  if (!ALLOWED_MEDIA_MIME_TYPES.includes(contentType as (typeof ALLOWED_MEDIA_MIME_TYPES)[number])) {
    throw new Error(`サポートされていない画像形式です: ${contentType}`);
  }

  if (body.byteLength === 0 || body.byteLength > MAX_MEDIA_FILE_SIZE_BYTES) {
    throw new Error(
      `画像ファイルサイズは 1B 以上 ${MAX_MEDIA_FILE_SIZE_BYTES / (1024 * 1024)}MB 以下にしてください。`,
    );
  }

  const client = getR2Client();
  const { bucketName } = getR2Config();
  const key = generateR2ObjectKey(fileName, contentType, folder);

  await client.send(
    new PutObjectCommand({
      Bucket: bucketName,
      Key: key,
      Body: body,
      ContentType: contentType,
      CacheControl: 'public, max-age=31536000, immutable',
    }),
  );

  return {
    key,
    url: buildR2PublicUrl(key),
    size: body.byteLength,
    contentType,
  };
}

/**
 * Cloudflare R2 バケットから指定キーの画像オブジェクトを削除する。
 *
 * @param key 削除対象のオブジェクトキー
 * @returns 削除処理の完了 Promise
 */
export async function deleteR2Object(key: string): Promise<void> {
  const client = getR2Client();
  const { bucketName } = getR2Config();
  const safeKey = sanitizeR2ObjectKey(key);

  await client.send(
    new DeleteObjectCommand({
      Bucket: bucketName,
      Key: safeKey,
    }),
  );
}

/**
 * Cloudflare R2 バケットから複数キーの画像オブジェクトを一括削除する。
 *
 * @param keys 削除対象のオブジェクトキー配列
 * @returns 削除を実行した安全なキー配列
 */
export async function deleteR2Objects(keys: string[]): Promise<string[]> {
  const uniqueKeys = Array.from(
    new Set(keys.map((key) => sanitizeR2ObjectKey(key))),
  );
  if (uniqueKeys.length === 0) {
    return [];
  }

  const client = getR2Client();
  const { bucketName } = getR2Config();
  const batchSize = 1000;

  for (let offset = 0; offset < uniqueKeys.length; offset += batchSize) {
    const chunk = uniqueKeys.slice(offset, offset + batchSize);
    await client.send(
      new DeleteObjectsCommand({
        Bucket: bucketName,
        Delete: {
          Objects: chunk.map((key) => ({ Key: key })),
          Quiet: true,
        },
      }),
    );
  }

  return uniqueKeys;
}

/**
 * 指定キーの画像オブジェクト群を別プレフィックス（フォルダ）へコピー＆元キー削除で移動する。
 * コピーが成功したオブジェクトのみ元キーを削除し、データ欠損を防ぐ。
 *
 * @param keys 移動対象のオブジェクトキー配列
 * @param targetFolder 移動先のプレフィックス名（例: `'blog'`）
 * @returns 移動完了したキーの対応表およびスキップされたキー配列
 */
export async function moveR2Objects(
  keys: string[],
  targetFolder: string,
): Promise<MoveR2ObjectsResult> {
  const uniqueKeys = Array.from(
    new Set(keys.map((key) => sanitizeR2ObjectKey(key))),
  );
  const client = getR2Client();
  const { bucketName } = getR2Config();

  const moved: MovedR2Object[] = [];
  const skipped: string[] = [];
  const copiedSourceKeys: string[] = [];

  for (const sourceKey of uniqueKeys) {
    const destKey = buildMovedR2ObjectKey(sourceKey, targetFolder);
    if (destKey === sourceKey) {
      skipped.push(sourceKey);
      continue;
    }

    const encodedSource = [bucketName, ...sourceKey.split('/')]
      .map((segment) => encodeURIComponent(segment))
      .join('/');

    await client.send(
      new CopyObjectCommand({
        Bucket: bucketName,
        CopySource: encodedSource,
        Key: destKey,
        MetadataDirective: 'COPY',
      }),
    );

    copiedSourceKeys.push(sourceKey);
    moved.push({
      fromKey: sourceKey,
      key: destKey,
      url: buildR2PublicUrl(destKey),
    });
  }

  if (copiedSourceKeys.length > 0) {
    await deleteR2Objects(copiedSourceKeys);
  }

  return { moved, skipped };
}

import { NextResponse, type NextRequest } from 'next/server';
import { getAuthenticatedAdminUser } from '@/lib/auth/admin';
import { isKnownMediaFolder } from '@/lib/media/folders';
import {
  deleteR2Object,
  deleteR2Objects,
  listR2Objects,
  moveR2Objects,
  uploadR2Object,
} from '@/lib/r2/client';

const MAX_BULK_MEDIA_KEYS = 100;

/**
 * Cloudflare R2 バケット内の画像オブジェクト一覧を取得する GET ハンドラ。
 *
 * @param request クエリパラメータ（`prefix`, `cursor`, `limit`）を含むリクエスト
 * @returns 画像一覧とページネーション情報の JSON レスポンス
 */
export async function GET(request: NextRequest) {
  const user = await getAuthenticatedAdminUser();
  if (!user) {
    return NextResponse.json({ error: '認証が必要です。' }, { status: 401 });
  }

  try {
    const { searchParams } = request.nextUrl;
    const prefix = searchParams.get('prefix') ?? undefined;
    const cursor = searchParams.get('cursor') ?? undefined;
    const rawLimit = Number(searchParams.get('limit') ?? '60');
    const maxKeys = Number.isFinite(rawLimit)
      ? Math.min(Math.max(Math.trunc(rawLimit), 1), 100)
      : 60;

    const result = await listR2Objects({ prefix, cursor, maxKeys });
    return NextResponse.json(result);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'メディア一覧の取得に失敗しました。';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * 画像ファイルを Cloudflare R2 へアップロードする POST ハンドラ。
 * `multipart/form-data` の `file` と任意の `folder` フィールドを受け取る。
 *
 * @param request アップロードファイルを含むリクエスト
 * @returns 保存されたキーおよび公開配信URLを含む JSON レスポンス
 */
export async function POST(request: NextRequest) {
  const user = await getAuthenticatedAdminUser();
  if (!user) {
    return NextResponse.json({ error: '認証が必要です。' }, { status: 401 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get('file');
    const rawFolder = formData.get('folder');

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: 'アップロードする画像ファイルを選択してください。' },
        { status: 400 },
      );
    }

    const folder =
      typeof rawFolder === 'string' && rawFolder.trim()
        ? rawFolder.trim()
        : 'blog';

    const arrayBuffer = await file.arrayBuffer();
    const uploaded = await uploadR2Object({
      body: new Uint8Array(arrayBuffer),
      contentType: file.type,
      fileName: file.name || 'image',
      folder,
    });

    return NextResponse.json(uploaded, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : '画像のアップロードに失敗しました。';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

/**
 * 指定された画像オブジェクト群の保存先プレフィックスを移動する PATCH ハンドラ。
 *
 * @param request JSON ボディ `{ keys: string[], targetFolder: string }` を含むリクエスト
 * @returns 移動完了したキー対応表およびスキップ一覧の JSON レスポンス
 */
export async function PATCH(request: NextRequest) {
  const user = await getAuthenticatedAdminUser();
  if (!user) {
    return NextResponse.json({ error: '認証が必要です。' }, { status: 401 });
  }

  try {
    const body = (await request.json().catch(() => null)) as {
      keys?: unknown;
      targetFolder?: unknown;
    } | null;

    const rawKeys = Array.isArray(body?.keys)
      ? body.keys.filter(
          (value): value is string =>
            typeof value === 'string' && value.trim().length > 0,
        )
      : [];

    if (rawKeys.length === 0) {
      return NextResponse.json(
        { error: '移動するオブジェクトキーを指定してください。' },
        { status: 400 },
      );
    }

    if (rawKeys.length > MAX_BULK_MEDIA_KEYS) {
      return NextResponse.json(
        { error: `一度に移動できる画像は最大 ${MAX_BULK_MEDIA_KEYS} 件です。` },
        { status: 400 },
      );
    }

    const targetFolder =
      typeof body?.targetFolder === 'string' ? body.targetFolder.trim() : '';

    if (!isKnownMediaFolder(targetFolder)) {
      return NextResponse.json(
        { error: '有効な移動先フォルダを選択してください。' },
        { status: 400 },
      );
    }

    const result = await moveR2Objects(rawKeys, targetFolder);
    return NextResponse.json(result);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : '画像の保存先移動に失敗しました。';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

/**
 * 指定された単一または複数のオブジェクトキーの画像を Cloudflare R2 から削除する DELETE ハンドラ。
 *
 * @param request JSON ボディ `{ key: string }` / `{ keys: string[] }` またはクエリ `?key=...` を含むリクエスト
 * @returns 削除完了の JSON レスポンス
 */
export async function DELETE(request: NextRequest) {
  const user = await getAuthenticatedAdminUser();
  if (!user) {
    return NextResponse.json({ error: '認証が必要です。' }, { status: 401 });
  }

  try {
    const queryKey = request.nextUrl.searchParams.get('key') ?? '';
    if (queryKey.trim()) {
      await deleteR2Object(queryKey);
      return NextResponse.json({ deleted: true, key: queryKey, keys: [queryKey] });
    }

    const body = (await request.json().catch(() => null)) as {
      key?: unknown;
      keys?: unknown;
    } | null;

    if (Array.isArray(body?.keys)) {
      const keys = body.keys.filter(
        (value): value is string =>
          typeof value === 'string' && value.trim().length > 0,
      );

      if (keys.length === 0) {
        return NextResponse.json(
          { error: '削除するオブジェクトキーを指定してください。' },
          { status: 400 },
        );
      }

      if (keys.length > MAX_BULK_MEDIA_KEYS) {
        return NextResponse.json(
          { error: `一度に削除できる画像は最大 ${MAX_BULK_MEDIA_KEYS} 件です。` },
          { status: 400 },
        );
      }

      const deletedKeys = await deleteR2Objects(keys);
      return NextResponse.json({ deleted: true, keys: deletedKeys });
    }

    const key = typeof body?.key === 'string' ? body.key : '';
    if (!key.trim()) {
      return NextResponse.json(
        { error: '削除するオブジェクトキーを指定してください。' },
        { status: 400 },
      );
    }

    await deleteR2Object(key);
    return NextResponse.json({ deleted: true, key, keys: [key] });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : '画像の削除に失敗しました。';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

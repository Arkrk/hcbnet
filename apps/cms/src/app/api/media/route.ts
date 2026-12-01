import { NextResponse, type NextRequest } from 'next/server';
import { getAuthenticatedAdminUser } from '@/lib/auth/admin';
import {
  deleteR2Object,
  listR2Objects,
  uploadR2Object,
} from '@/lib/r2/client';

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
    const rawLimit = Number(searchParams.get('limit') ?? '48');
    const maxKeys = Number.isFinite(rawLimit)
      ? Math.min(Math.max(Math.trunc(rawLimit), 1), 100)
      : 48;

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
        : 'uploads';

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
 * 指定されたオブジェクトキーの画像を Cloudflare R2 から削除する DELETE ハンドラ。
 *
 * @param request JSON ボディ `{ key: string }` またはクエリ `?key=...` を含むリクエスト
 * @returns 削除完了の JSON レスポンス
 */
export async function DELETE(request: NextRequest) {
  const user = await getAuthenticatedAdminUser();
  if (!user) {
    return NextResponse.json({ error: '認証が必要です。' }, { status: 401 });
  }

  try {
    let key = request.nextUrl.searchParams.get('key') ?? '';
    if (!key) {
      const body = (await request.json().catch(() => null)) as { key?: unknown } | null;
      if (body && typeof body.key === 'string') {
        key = body.key;
      }
    }

    if (!key.trim()) {
      return NextResponse.json(
        { error: '削除するオブジェクトキーを指定してください。' },
        { status: 400 },
      );
    }

    await deleteR2Object(key);
    return NextResponse.json({ deleted: true, key });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : '画像の削除に失敗しました。';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

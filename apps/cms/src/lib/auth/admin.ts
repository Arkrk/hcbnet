import type { User } from '@supabase/supabase-js';
import { redirect } from 'next/navigation';
import { hasSupabasePublicConfig } from '@/lib/supabase/client';
import { createSupabaseServerClient } from '@/lib/supabase/server';

/**
 * カンマ区切りの環境変数文字列をトリム済みの配列へ分解する。
 *
 * @param rawValue 環境変数の生文字列
 * @param lowercase 小文字へ正規化する場合は `true`
 * @returns 空要素を除いた許可値配列
 */
function parseAllowlist(rawValue: string | undefined, lowercase = false): string[] {
  if (!rawValue) {
    return [];
  }

  return rawValue
    .split(',')
    .map((entry) => {
      const trimmed = entry.trim();
      return lowercase ? trimmed.toLowerCase() : trimmed;
    })
    .filter(Boolean);
}

/**
 * 管理者許可リスト用の環境変数（`CMS_ADMIN_GITHUB_ID` または `CMS_ADMIN_EMAIL`）が
 * 少なくとも1つ設定されているかを判定する。
 *
 * @returns 許可リスト設定が存在する場合は `true`
 */
export function hasAdminAllowlistConfig(): boolean {
  const ids = parseAllowlist(process.env.CMS_ADMIN_GITHUB_ID);
  const emails = parseAllowlist(process.env.CMS_ADMIN_EMAIL, true);
  return ids.length > 0 || emails.length > 0;
}

/**
 * Supabase Auth ユーザーの `identities` から改ざん不可な GitHub User ID（数値文字列）を取得する。
 *
 * @param user Supabase Auth ユーザーオブジェクト
 * @returns GitHub のプロバイダ固有 ID、GitHub 連携が存在しない場合は `null`
 */
export function getGitHubIdentityId(user: User): string | null {
  const githubIdentity = user.identities?.find(
    (identity) => identity.provider === 'github',
  );
  if (!githubIdentity) {
    return null;
  }

  if (githubIdentity.id) {
    return String(githubIdentity.id);
  }

  const providerId = githubIdentity.identity_data?.provider_id;
  if (typeof providerId === 'string' || typeof providerId === 'number') {
    return String(providerId);
  }

  const sub = githubIdentity.identity_data?.sub;
  if (typeof sub === 'string' || typeof sub === 'number') {
    return String(sub);
  }

  return null;
}

/**
 * 画面表示用に GitHub ユーザー名を取得する（認可判定には使用しない）。
 *
 * @param user Supabase Auth ユーザーオブジェクト
 * @returns 表示用の GitHub ユーザー名または `null`
 */
export function getGitHubUsername(user: User): string | null {
  const githubIdentity = user.identities?.find(
    (identity) => identity.provider === 'github',
  );
  const identityUserName = githubIdentity?.identity_data?.user_name;
  if (typeof identityUserName === 'string' && identityUserName) {
    return identityUserName;
  }

  const metaUserName = user.user_metadata?.user_name;
  if (typeof metaUserName === 'string' && metaUserName) {
    return metaUserName;
  }

  return null;
}

/**
 * オープンリダイレクトを防ぐため、ログイン後の遷移先パスを同一オリジンの相対パスへ正規化する。
 *
 * @param nextPath クエリ等から受け取った遷移先パス候補
 * @returns 安全な相対パス（不正な値の場合は `'/'`）
 */
export function sanitizeRedirectPath(nextPath: string | null | undefined): string {
  if (!nextPath) {
    return '/';
  }

  if (
    nextPath.startsWith('/') &&
    !nextPath.startsWith('//') &&
    !nextPath.startsWith('/\\')
  ) {
    return nextPath;
  }

  return '/';
}

/**
 * ユーザーが GitHub OAuth 経由でログインした許可済み CMS 管理者であるかを検証する。
 * 許可リスト未設定時は安全側（フェイルクローズ）として `false` を返す。
 *
 * @param user Supabase Auth から取得した検証済みユーザー
 * @returns 許可された単一管理者であれば `true`
 */
export function isAllowedAdminUser(user: User | null): boolean {
  if (!user) {
    return false;
  }

  const githubId = getGitHubIdentityId(user);
  if (!githubId) {
    return false;
  }

  const allowedGithubIds = parseAllowlist(process.env.CMS_ADMIN_GITHUB_ID);
  const allowedEmails = parseAllowlist(process.env.CMS_ADMIN_EMAIL, true);

  if (allowedGithubIds.length === 0 && allowedEmails.length === 0) {
    return false;
  }

  if (allowedGithubIds.length > 0 && !allowedGithubIds.includes(githubId)) {
    return false;
  }

  if (allowedEmails.length > 0) {
    const email = user.email?.toLowerCase();
    if (!email || !allowedEmails.includes(email)) {
      return false;
    }
  }

  return true;
}

/**
 * サーバー側コンテキスト（Server Components / Route Handlers / Server Actions）で
 * 認証済みかつ許可済み CMS 管理者ユーザーを取得する。
 *
 * @returns 認可された管理者ユーザー、未ログインまたは許可外の場合は `null`
 */
export async function getAuthenticatedAdminUser(): Promise<User | null> {
  if (!hasSupabasePublicConfig()) {
    return null;
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !isAllowedAdminUser(user)) {
    return null;
  }

  return user;
}

/**
 * 管理画面の保護ルート用ガード関数。
 * 未認証または許可対象外のアカウントである場合は `/login` へリダイレクトする。
 *
 * @returns 認証・認可済みの管理者ユーザー
 */
export async function requireAdminUser(): Promise<User> {
  const user = await getAuthenticatedAdminUser();
  if (!user) {
    redirect('/login');
  }
  return user;
}

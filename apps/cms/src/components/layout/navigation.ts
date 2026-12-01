export interface NavItem {
  id: string;
  label: string;
  href: string;
  description: string;
  icon:
    | 'dashboard'
    | 'blog'
    | 'diary'
    | 'works'
    | 'girls'
    | 'gadgets'
    | 'about'
    | 'media';
  group: 'メイン' | 'コンテンツ' | 'ギャラリー・設定';
}

export const CMS_NAV_ITEMS: NavItem[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    href: '/',
    description: '公開状況サマリー・最近の更新・サイト再ビルド',
    icon: 'dashboard',
    group: 'メイン',
  },
  {
    id: 'blog',
    label: 'Blog',
    href: '/blog',
    description: '技術記事・解説記事の作成と管理',
    icon: 'blog',
    group: 'コンテンツ',
  },
  {
    id: 'diary',
    label: 'Diary',
    href: '/diary',
    description: '日々の記録・日記記事の作成と管理',
    icon: 'diary',
    group: 'コンテンツ',
  },
  {
    id: 'works',
    label: 'Works',
    href: '/works',
    description: '制作実績・技術スタック・URL管理',
    icon: 'works',
    group: 'コンテンツ',
  },
  {
    id: 'girls',
    label: 'Girls',
    href: '/girls',
    description: 'アニメクール別キャラクター紹介（最大4人/クール）',
    icon: 'girls',
    group: 'ギャラリー・設定',
  },
  {
    id: 'gadgets',
    label: 'Gadgets',
    href: '/gadgets',
    description: '愛用ガジェット紹介・並び順管理',
    icon: 'gadgets',
    group: 'ギャラリー・設定',
  },
  {
    id: 'about',
    label: 'About',
    href: '/about',
    description: '自己紹介・プロフィール固定ページの編集',
    icon: 'about',
    group: 'ギャラリー・設定',
  },
  {
    id: 'media',
    label: 'Media',
    href: '/media',
    description: 'Cloudflare R2 画像ライブラリとアップロード',
    icon: 'media',
    group: 'ギャラリー・設定',
  },
];

/**
 * 現在のパス名がナビゲーション項目に一致（アクティブ）するかを判定する。
 *
 * @param pathname 現在のルートパス
 * @param href ナビゲーション項目の遷移先パス
 * @returns アクティブであれば `true`
 */
export function isNavItemActive(pathname: string, href: string): boolean {
  if (href === '/') {
    return pathname === '/';
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

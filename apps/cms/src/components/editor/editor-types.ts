export type EditorViewMode = 'rich' | 'markdown' | 'preview';

export const EDITOR_MODE_OPTIONS: Array<{
  value: EditorViewMode;
  label: string;
}> = [
  { value: 'rich', label: 'リッチ' },
  { value: 'markdown', label: 'Markdown' },
  { value: 'preview', label: 'プレビュー' },
];

/**
 * 改行文字を除いた実文字数（サロゲートペアを考慮）をカウントする。
 *
 * @param text 対象テキスト
 * @returns 文字数
 */
export function countEditorCharacters(text: string): number {
  return Array.from(text.replace(/\r?\n/g, '')).length;
}

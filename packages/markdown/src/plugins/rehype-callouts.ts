import type { Element, Root } from 'hast';
import { visit } from 'unist-util-visit';
import type { CalloutType } from '@hcbnet/types';

/**
 * コールアウト種別（`note` / `important` / `warning`）に対応するインラインSVGアイコンのHAST要素を生成する。
 *
 * @param type コールアウトの種類
 * @returns アイコンを表す `<svg>` HAST要素ノード
 */
function makeSvgIcon(type: CalloutType): Element {
  const baseProps = {
    xmlns: 'http://www.w3.org/2000/svg',
    width: '18',
    height: '18',
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: '1.75',
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    ariaHidden: 'true',
  };

  if (type === 'note') {
    return {
      type: 'element',
      tagName: 'svg',
      properties: baseProps,
      children: [
        {
          type: 'element',
          tagName: 'circle',
          properties: { cx: '12', cy: '12', r: '9.5' },
          children: [],
        },
        {
          type: 'element',
          tagName: 'path',
          properties: { d: 'M12 16v-4' },
          children: [],
        },
        {
          type: 'element',
          tagName: 'circle',
          properties: { cx: '12', cy: '8.5', r: '0.75', fill: 'currentColor', stroke: 'none' },
          children: [],
        },
      ],
    };
  }

  if (type === 'important') {
    return {
      type: 'element',
      tagName: 'svg',
      properties: baseProps,
      children: [
        {
          type: 'element',
          tagName: 'path',
          properties: {
            d: 'M12 2.75l2.4 5.2 5.6.75-4.1 3.95 1 5.6L12 15.6l-4.9 2.65 1-5.6L4 8.7l5.6-.75L12 2.75z',
          },
          children: [],
        },
      ],
    };
  }

  return {
    type: 'element',
    tagName: 'svg',
    properties: baseProps,
    children: [
      {
        type: 'element',
        tagName: 'path',
        properties: {
          d: 'M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z',
        },
        children: [],
      },
      {
        type: 'element',
        tagName: 'path',
        properties: { d: 'M12 9v4' },
        children: [],
      },
      {
        type: 'element',
        tagName: 'circle',
        properties: { cx: '12', cy: '16.5', r: '0.75', fill: 'currentColor', stroke: 'none' },
        children: [],
      },
    ],
  };
}

/**
 * コールアウト内のアイコン用プレースホルダー要素（`data-callout-icon`）にSVGアイコンを差し込む rehype プラグインを生成する。
 *
 * @returns HASTツリーを変換するプラグイン関数
 */
export function rehypeCalloutIcons() {
  return (tree: Root) => {
    visit(tree, 'element', (node) => {
      if (node.tagName !== 'span') return;
      const iconType = node.properties?.['dataCalloutIcon'] ?? node.properties?.['data-callout-icon'];
      if (
        iconType === 'note' ||
        iconType === 'important' ||
        iconType === 'warning'
      ) {
        node.children = [makeSvgIcon(iconType)];
      }
    });
  };
}

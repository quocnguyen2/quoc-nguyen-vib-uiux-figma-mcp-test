import { Element, elementsOf } from './catalog';
import { Box, loadScreen, Screen, Viewport } from './figma';
import { Capture } from './site';

export type Category = 'TEXT' | 'STYLE' | 'LAYOUT';
export type Diff = {
  category: Category;
  property: string;
  figma: string;
  web: string;
  /** Khoảng cách tới mốc phía trên, để ảnh đối chứng cắt lấy cả mốc. */
  reach?: { figma: number; web: number };
};

/** Sai số cho phép: 2px với kích thước và khoảng cách, 2/255 mỗi kênh màu. */
const PX = 2;
const CHANNEL = 2;

const CATEGORY: Record<Element['checks'][number], Category> = {
  text: 'TEXT', absent: 'LAYOUT', font: 'STYLE', color: 'STYLE', background: 'STYLE', radius: 'STYLE', line: 'STYLE', image: 'STYLE',
  x: 'LAYOUT', y: 'LAYOUT', w: 'LAYOUT', h: 'LAYOUT',
};
export const covers = (e: Element, categories: Category[]) => e.checks.some((c) => categories.includes(CATEGORY[c]));

export const normalize = (s = '') => s.normalize('NFC').replace(/\s+/g, ' ').trim();
/** Làm tròn trước khi so vì chiều cao glyph phía Figma là ước lượng. */
const beyond = (a: number, b: number) => Math.round(Math.abs(a - b)) > PX;
const px = (n: number) => `${Math.round(n)}px`;
export const LEFT_GAP = 'Khoảng cách tới mép trái';
export const hex = (c?: string) => c && `#${c.match(/\d+/g)!.slice(0, 3).map((v) => Number(v).toString(16).padStart(2, '0')).join('').toUpperCase()}`;

const WEIGHTS: Record<number, string> = { 400: 'thường', 500: 'vừa', 600: 'đậm vừa', 700: 'đậm' };
const weights = (list: number[]) => list.map((w) => (WEIGHTS[w] ? `${w} (${WEIGHTS[w]})` : w)).join(' và ');

function sameColor(a?: string, b?: string) {
  if (!a || !b) return a === b;
  const [x, y] = [a, b].map((c) => c.match(/\d+/g)!.map(Number));
  return x.every((v, i) => Math.abs(v - y[i]) <= CHANNEL);
}

/** Khoảng cách dọc tới mốc phía trên, cùng tên mốc để giải thích khi hai bên khác nhau. */
function offset(e: Element, box: Box, all: Element[], boxes: (key: string) => Box | undefined) {
  if (e.relativeTo) {
    const ref = boxes(e.relativeTo.key);
    if (!ref) return undefined;
    return { value: box.y - (e.relativeTo.edge === 'top' ? ref.y : ref.y + ref.h), anchor: e.relativeTo.key };
  }
  const above = all
    .filter((o) => o.flow && o.key !== e.key)
    .map((o) => ({ key: o.key, box: boxes(o.key) }))
    .filter((o): o is { key: string; box: Box } => !!o.box && o.box.y + o.box.h <= box.y + PX)
    // Hai ô cùng hàng thì lấy ô nằm thẳng phía trên.
    .sort((a, b) => Math.round(b.box.y + b.box.h) - Math.round(a.box.y + a.box.h) || Math.abs(a.box.x - box.x) - Math.abs(b.box.x - box.x))[0];
  return above ? { value: box.y - above.box.y - above.box.h, anchor: above.key } : { value: box.y, anchor: 'đầu trang' };
}

export function compare(screen: Screen, viewport: Viewport, e: Element, categories: Category[], capture: Capture): Diff[] {
  const web = capture.elements[e.key];
  if (e.checks.includes('absent')) {
    return web ? [{ category: 'LAYOUT', property: 'Thừa nội dung', figma: 'không có nội dung này', web: `có: "${normalize(web.text)}"` }] : [];
  }
  const design = loadScreen(screen, viewport);
  const all = elementsOf(screen, viewport);
  const figma = e.design!(design);
  if (!web) return [{ category: categories[0], property: 'Thiếu nội dung', figma: figma.text ? `có: "${normalize(figma.text)}"` : 'có', web: 'không có nội dung này' }];

  const diffs: Diff[] = [];
  let category: Category = categories[0];
  const add = (property: string, a: unknown, b: unknown) => diffs.push({ category, property, figma: String(a ?? 'không có'), web: String(b ?? 'không có') });
  const near = (property: string, a: number, b: number) => { if (beyond(a, b)) add(property, px(a), px(b)); };
  const color = (property: string, a?: string, b?: string) => { if (!sameColor(a, b)) add(property, hex(a), hex(b)); };

  for (const check of e.checks.filter((c) => categories.includes(CATEGORY[c]))) {
    category = CATEGORY[check];
    switch (check) {
      case 'text':
        if (normalize(figma.text) !== normalize(web.text)) add('Nội dung chữ', `"${normalize(figma.text)}"`, `"${normalize(web.text)}"`);
        break;
      case 'font':
        if (figma.fontFamily !== web.fontFamily) add('Font', figma.fontFamily, web.fontFamily);
        if (figma.fontSize !== web.fontSize) add('Cỡ chữ', `${figma.fontSize}px`, `${web.fontSize}px`);
        if (figma.weights!.join() !== web.weights!.join()) add('Độ đậm chữ', weights(figma.weights!), weights(web.weights!));
        // Chữ một dòng thì line-height không nhìn thấy được, vị trí của nó đã có phép đo khoảng cách lo.
        if (figma.lines! > 1 && web.lines! > 1) near('Chiều cao dòng', figma.lineHeight!, web.lineHeight!);
        break;
      case 'color': color('Màu chữ', figma.color, web.color); break;
      case 'background': color('Màu nền', figma.background, web.background); break;
      case 'radius': near('Bo góc', figma.radius!, web.radius!); break;
      case 'line':
        color('Màu đường kẻ', figma.lineColor, web.lineColor);
        if (figma.lineWidth !== web.lineWidth) add('Độ dày đường kẻ', `${figma.lineWidth}px`, `${web.lineWidth}px`);
        break;
      case 'x': near(LEFT_GAP, figma.box.x, web.box.x); break;
      case 'w': near('Chiều rộng', figma.box.w, web.box.w); break;
      case 'h': near('Chiều cao', figma.box.h, web.box.h); break;
      case 'y': {
        const byKey = (key: string) => all.find((o) => o.key === key);
        const f = offset(e, figma.box, all, (k) => byKey(k)?.design?.(design).box);
        const w = offset(e, web.box, all, (k) => capture.elements[k]?.box);
        if (e.kind === 'text' && figma.lines !== web.lines && normalize(figma.text) === normalize(web.text)) add('Số dòng', figma.lines, web.lines);
        if (f && w && beyond(f.value, w.value)) {
          const label = (k: string) => byKey(k)?.name ?? k;
          diffs.push({
            category,
            property: 'Khoảng cách phía trên',
            figma: `cách ${label(f.anchor)} ${px(f.value)}`,
            web: `cách ${label(w.anchor)} ${px(w.value)}`,
            reach: { figma: f.value, web: w.value },
          });
        }
        break;
      }
    }
  }
  return diffs;
}

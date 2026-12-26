import fs from 'node:fs';
import path from 'node:path';

export type Viewport = 'desktop' | 'mobile';
export type Screen = 'form-empty' | 'form-error' | 'form-filled' | 'otp' | 'finish' | 'reject' | 'popup-duplicate' | 'popup-limit';
/** Tên file trong design/. Figma vẽ một popup dùng chung cho cả hai trường hợp. */
export const designOf = (screen: Screen, viewport: Viewport) => `${screen.startsWith('popup-') ? 'popup' : screen}-${viewport}`;
/** Các màn hình nổi trên form, chỉ hiện sau khi bấm Gửi. */
export const MODALS: Screen[] = ['otp', 'popup-duplicate', 'popup-limit'];
export type Box = { x: number; y: number; w: number; h: number };

/** [đoạn chữ, font, kiểu, cỡ, line-height, màu] */
type Segment = [string, string, string, number, string, string | null];
export type FigmaNode = {
  id: string;
  t: string;
  n: string;
  b: [number, number, number, number];
  text?: string;
  s?: Segment[];
  f?: string | null;
  st?: string;
  sw?: number | 'mixed';
  r?: number;
};
export type FigmaScreen = { id: string; w: number; h: number; nodes: FigmaNode[] };

/** Số đo chung cho cả hai phía, để so sánh trực tiếp. */
export type Measured = {
  /** Với chữ: khung ôm sát glyph, không tính phần đệm của line-height. */
  box: Box;
  lines?: number;
  text?: string;
  fontFamily?: string;
  fontSize?: number;
  /** Mọi độ đậm xuất hiện trong đoạn chữ. */
  weights?: number[];
  lineHeight?: number;
  color?: string;
  background?: string;
  radius?: number;
  lineColor?: string;
  lineWidth?: number;
};

const WEIGHTS: Record<string, number> = { Regular: 400, Medium: 500, 'Semi Bold': 600, Bold: 700 };
/** Chiều cao glyph của Inter theo cỡ chữ (ascent + descent). */
const INTER_GLYPH = 1.21;
const cache = new Map<string, FigmaScreen>();

export function loadScreen(screen: Screen, viewport: Viewport): FigmaScreen {
  const key = designOf(screen, viewport);
  if (!cache.has(key)) {
    const file = path.join(__dirname, '..', 'design', 'raw', `${key}.json`);
    // Figma lưu dấu tiếng Việt ở dạng tách rời, web dùng dạng gộp.
    cache.set(key, JSON.parse(fs.readFileSync(file, 'utf8').normalize('NFC')));
  }
  return cache.get(key)!;
}

export const boxOf = (n: FigmaNode): Box => ({ x: n.b[0], y: n.b[1], w: n.b[2], h: n.b[3] });

export function union(boxes: Box[]): Box {
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  return {
    x,
    y,
    w: Math.max(...boxes.map((b) => b.x + b.w)) - x,
    h: Math.max(...boxes.map((b) => b.y + b.h)) - y,
  };
}

export function rgb(color: string | null | undefined): string | undefined {
  const m = color?.match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)/);
  return m ? `rgb(${m[1]}, ${m[2]}, ${m[3]})` : undefined;
}

/** Chữ có thể nằm ở nhiều node liền nhau trong Figma; ghép lại theo thứ tự. */
export function measureText(nodes: FigmaNode[]): Measured {
  const [, family, , size, lh, color] = nodes[0].s![0];
  const styles = nodes.flatMap((n) => n.s!.filter(([part]) => part === '' || part.trim()).map(([, , style]) => WEIGHTS[style]));
  const lineHeight = lh === 'AUTO' ? size * INTER_GLYPH : lh.endsWith('%') ? (parseFloat(lh) / 100) * size : parseFloat(lh);
  const outer = union(nodes.map(boxOf));
  const pad = (lineHeight - size * INTER_GLYPH) / 2;
  return {
    box: { ...outer, y: outer.y + pad, h: outer.h - pad * 2 },
    lines: Math.max(1, Math.round(outer.h / lineHeight)),
    text: nodes.map((n) => n.text).join(' '),
    fontFamily: family,
    fontSize: size,
    weights: [...new Set(styles)].sort(),
    lineHeight,
    color: rgb(color),
  };
}

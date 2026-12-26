import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { Box, designOf, FigmaScreen, loadScreen, MODALS, Screen, Viewport } from './figma';
import { CAPTURE_DIR } from './site';

const IMAGES = path.join(__dirname, '..', 'design', 'images');
const PAD = 24;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** Khung mobile trong Figma bị cắt ở một màn hình, nên ảnh được xuất từng phần rồi ghép. Phần xuất rộng hơn khung 5px mỗi bên. */
const PARTS: Partial<Record<Screen, { file: string; x: number; y: number }[]>> = {
  'form-error': [{ file: 'part-form-error-mobile', x: -5, y: 384 }, { file: 'part-footer-mobile', x: 0, y: 1666 }],
  'form-filled': [{ file: 'part-form-filled-mobile', x: -5, y: 384 }, { file: 'part-footer-mobile', x: 0, y: 1498 }],
  'form-empty': [{ file: 'part-footer-mobile', x: 0, y: 1498 }],
  finish: [{ file: 'part-finish-mobile', x: -5, y: 60 }],
  reject: [{ file: 'part-reject-mobile', x: -5, y: 60 }],
};

/** Vẽ lại màn hình từ số liệu Figma, dùng cho vùng chưa có ảnh xuất. */
function redraw(s: FigmaScreen, height: number): Buffer {
  // Nút "Đăng nhập" chỉ hiện khi rê chuột vào icon menu; ảnh xuất của Figma cũng không có.
  const hidden = (n: FigmaScreen['nodes'][number]) => /6308:24(17|19)$/.test(n.id);
  const shapes = s.nodes.filter((n) => !hidden(n)).map((n) => {
    const [x, y, w, h] = n.b;
    if (n.t === 'TEXT') {
      const [, , style, size, , color] = n.s![0];
      const perLine = Math.max(1, Math.floor(w / (size * 0.52)));
      const lines = n.text!.split(' ').reduce<string[]>((acc, word) => {
        const last = acc[acc.length - 1];
        if (last !== undefined && `${last} ${word}`.length <= perLine) acc[acc.length - 1] = `${last} ${word}`;
        else acc.push(word);
        return acc;
      }, []);
      const step = h / lines.length;
      return lines.map((l, i) => `<text x="${x}" y="${y + step * (i + 0.5) + size * 0.35}" font-family="Inter, Arial" font-size="${size}" font-weight="${style === 'Regular' ? 400 : 600}" fill="${color}">${esc(l)}</text>`).join('');
    }
    if (n.t === 'LINE') return `<line x1="${x}" y1="${y}" x2="${x + w}" y2="${y}" stroke="${n.st}" stroke-width="${n.sw}"/>`;
    const fill = n.n.startsWith('Button / Normal') ? 'rgb(253,184,20)' : n.f === 'IMAGE' ? '#d9d9d9' : n.f?.startsWith('rgba') ? n.f : 'none';
    if (n.t === 'ELLIPSE') {
      const r = (w - Number(n.sw ?? 0)) / 2; // Figma vẽ viền vào phía trong
      return `<circle cx="${x + w / 2}" cy="${y + h / 2}" r="${r}" fill="${fill}" stroke="${n.st ?? 'none'}" stroke-width="${n.sw ?? 0}"/>`;
    }
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${n.r ?? 0}" fill="${fill}" stroke="${n.st ?? 'none'}"/>`;
  });
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${s.w}" height="${height}">${shapes.join('')}</svg>`);
}

const figmaImages = new Map<string, Promise<{ png: Buffer; exported: Box[] }>>();
function figmaImage(screen: Screen, viewport: Viewport) {
  const key = `${screen}-${viewport}`;
  if (!figmaImages.has(key)) figmaImages.set(key, build());
  return figmaImages.get(key)!;

  async function build() {
    const s = loadScreen(screen, viewport);
    if (viewport === 'desktop' || MODALS.includes(screen)) {
      return { png: fs.readFileSync(path.join(IMAGES, `${designOf(screen, viewport)}.png`)), exported: [{ x: 0, y: 0, w: s.w, h: s.h }] };
    }
    const height = Math.ceil(Math.max(...s.nodes.map((n) => n.b[1] + n.b[3])));
    const exported: Box[] = [];
    const layers = [];
    for (const p of PARTS[screen]!) {
      const img = sharp(path.join(IMAGES, `${p.file}.png`));
      const { height: h } = await img.metadata();
      const clipped = Math.min(h!, height - p.y);
      layers.push({ input: await img.extract({ left: -p.x, top: 0, width: s.w, height: clipped }).png().toBuffer(), left: 0, top: p.y });
      exported.push({ x: 0, y: p.y, w: s.w, h: clipped });
    }
    return { png: await sharp(redraw(s, height)).composite(layers).png().toBuffer(), exported };
  }
}

async function crop(png: Buffer, box: Box, pad: number, above = 0, fromLeft = false) {
  const { width, height } = await sharp(png).metadata();
  const left = fromLeft ? 0 : Math.max(0, Math.floor(box.x - pad));
  const top = Math.max(0, Math.floor(box.y - pad - above));
  const right = Math.min(width!, Math.ceil(box.x + box.w + pad));
  const bottom = Math.min(height!, Math.ceil(box.y + box.h + pad));
  if (right <= left || bottom <= top) return undefined;
  const area = { left, top, width: right - left, height: bottom - top };
  return { area, png: await sharp(png).extract(area).png().toBuffer() };
}

/** Khoảng cách cần vẽ thước: `above` là khoảng cách phía trên, `left` là khoảng cách tới mép trái. */
export type Rulers = { above?: { figma: number; web: number }; left?: boolean };

/** Tìm một vùng nhỏ đúng màu nền trên mỗi bên, để ảnh dẫn chứng của màu nền không phải là cả trang. */
export async function flatAreas(screen: Screen, viewport: Viewport, figma?: string, web?: string): Promise<[Box | undefined, Box | undefined]> {
  const find = async (png: Buffer, color?: string) => {
    const [r, g, b] = color?.match(/\d+/g)?.map(Number) ?? [];
    const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const same = (x: number, y: number) => [r, g, b].every((v, c) => Math.abs(data[(y * info.width + x) * 3 + c] - v) <= 2);
    const size = { w: 60, h: 16 };
    for (let y = 0; y + size.h < info.height; y += 4) {
      for (let x = 0; x + size.w < info.width; x += 20) {
        let flat = true;
        for (let dy = 0; flat && dy <= size.h; dy += 4) for (let dx = 0; flat && dx <= size.w; dx += 4) flat = same(x + dx, y + dy);
        if (flat) return { x, y, ...size };
      }
    }
    return undefined;
  };
  return Promise.all([find((await figmaImage(screen, viewport)).png, figma), find(fs.readFileSync(path.join(CAPTURE_DIR, `${screen}-${viewport}.png`)), web)]);
}

/** Ảnh đối chứng: Figma bên trái, web bên phải (phần tử rộng thì Figma ở trên, web ở dưới), phần tử được khoanh đỏ, khoảng cách bị lệch có thước xanh. */
export async function sideBySide(screen: Screen, viewport: Viewport, title: string, figmaBox: Box | undefined, webBox: Box | undefined, rulers: Rulers = {}): Promise<Buffer> {
  const figma = await figmaImage(screen, viewport);
  const web = fs.readFileSync(path.join(CAPTURE_DIR, `${screen}-${viewport}.png`));
  const inExport = figmaBox && figma.exported.some((e) => figmaBox.y >= e.y - 1 && figmaBox.y + figmaBox.h <= e.y + e.h + 1);
  // Phần tử chỉ có ở một bên: bên kia cắt cùng vị trí để thấy chỗ trống.
  const sides = [
    { label: `THIẾT KẾ (FIGMA)${figmaBox ? (inExport ? '' : ' - vẽ lại, chưa có ảnh gốc') : ' - không có nội dung này'}`, png: figma.png, box: figmaBox ?? webBox!, mark: !!figmaBox, above: rulers.above?.figma ?? 0 },
    { label: `WEB${webBox ? '' : ' - không có nội dung này'}`, png: web, box: webBox ?? figmaBox!, mark: !!webBox, above: rulers.above?.web ?? 0 },
  ];
  const HEAD = 56;
  const GAP = 16;
  const tiles = await Promise.all(sides.map(async (s) => {
    const c = await crop(s.png, s.box, PAD, Math.max(0, s.above), rulers.left);
    if (!c) return { ...s, png: undefined, w: 260, h: 60, mx: 0, my: 0 };
    return { ...s, png: c.png, w: c.area.width, h: c.area.height, mx: s.box.x - c.area.left, my: s.box.y - c.area.top };
  }));
  const colW = Math.max(260, ...tiles.map((t) => t.w));
  const stacked = colW > 480;
  const LABEL = 24;
  const width = stacked ? colW + GAP * 2 : colW * 2 + GAP * 3;
  const left = (i: number) => (stacked ? GAP : GAP + i * (colW + GAP));
  const top = (i: number) => (stacked && i ? HEAD + tiles[0].h + GAP + LABEL : HEAD);
  const height = Math.max(...tiles.map((t, i) => top(i) + t.h)) + GAP;
  const text = tiles.map((t, i) => `<text x="${left(i)}" y="${top(i) - 10}" font-family="Arial" font-size="13" font-weight="700" fill="${i ? '#b91c1c' : '#166534'}">${esc(t.label)}</text>`).join('');
  const marks = tiles.map((t, i) => (t.mark && t.png ? `<rect x="${left(i) + t.mx - 2}" y="${top(i) + t.my - 2}" width="${t.box.w + 4}" height="${t.box.h + 4}" fill="none" stroke="#e11d48" stroke-width="2"/>` : '')).join('');
  const ruler = (x1: number, y1: number, x2: number, y2: number, label: string, tx: number, ty: number) =>
    `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="#fff" stroke-width="5"/><path d="M${x1} ${y1}L${x2} ${y2}" stroke="#2563eb" stroke-width="2"/><text x="${tx}" y="${ty}" font-family="Arial" font-size="13" font-weight="700" fill="#2563eb" stroke="#fff" stroke-width="4" paint-order="stroke">${label}</text>`;
  const measures = tiles.map((t, i) => {
    if (!t.mark || !t.png) return '';
    const x = left(i) + t.mx, y = top(i) + t.my;
    return (rulers.left ? ruler(left(i), y + t.box.h / 2, x, y + t.box.h / 2, `${Math.round(t.box.x)}px`, left(i) + 4, y + t.box.h / 2 - 6) : '')
      + (t.above >= 1 ? ruler(x + 12, y - t.above, x + 12, y, `${Math.round(t.above)}px`, x + 20, y - t.above / 2 + 5) : '');
  }).join('');
  const overlay = (body: string) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${body}</svg>`);
  return sharp({ create: { width, height, channels: 3, background: '#ffffff' } })
    .composite([
      { input: overlay(`<text x="${GAP}" y="22" font-family="Arial" font-size="14" fill="#111">${esc(title)}</text>${text}`), left: 0, top: 0 },
      ...tiles.flatMap((t, i) => (t.png ? [{ input: t.png, left: left(i), top: top(i) }] : [])),
      { input: overlay(marks + measures), left: 0, top: 0 },
    ])
    .png()
    .toBuffer();
}

type Picture = { w: number; h: number; pixels: Buffer };
/** Cắt bỏ nền quanh hình để so đúng phần hình, không phụ thuộc hình nằm lệch trong khung. */
async function picture(png: Buffer, box: Box): Promise<Picture> {
  const region = (await crop(png, box, 0))!.png;
  const { data, info } = await sharp(region).trim({ threshold: 40 }).png().toBuffer({ resolveWithObject: true }).catch(() => sharp(region).png().toBuffer({ resolveWithObject: true }));
  return { w: info.width, h: info.height, pixels: await sharp(data).resize(32, 32, { fit: 'fill' }).removeAlpha().raw().toBuffer() };
}

/** So hai hình. `distance` là độ lệch của vùng khác nhau nhiều nhất, từ 0 (giống) đến 1. Lấy vùng tệ nhất vì nền banner giống nhau che mất phần hình khác. */
export async function comparePictures(screen: Screen, viewport: Viewport, figmaBox: Box, webBox: Box): Promise<{ figma: Picture; web: Picture; distance: number }> {
  const figma = await picture((await figmaImage(screen, viewport)).png, figmaBox);
  const web = await picture(fs.readFileSync(path.join(CAPTURE_DIR, `${screen}-${viewport}.png`)), webBox);
  const tiles = new Array<number>(64).fill(0);
  figma.pixels.forEach((v, i) => {
    const pixel = Math.floor(i / 3);
    tiles[Math.floor(pixel / 32 / 4) * 8 + Math.floor((pixel % 32) / 4)] += Math.abs(v - web.pixels[i]) / 255 / 48;
  });
  return { figma, web, distance: Math.max(...tiles) };
}

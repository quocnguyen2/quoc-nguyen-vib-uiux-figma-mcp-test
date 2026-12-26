import { boxOf, FigmaNode, FigmaScreen, measureText, Measured, rgb, Viewport } from '../figma';

export type Check = 'text' | 'font' | 'color' | 'x' | 'y' | 'w' | 'h' | 'background' | 'radius' | 'line' | 'image' | 'absent';

export type Element = {
  key: string;
  name: string;
  /** Các phần tử cùng `part` được kiểm tra chung trong một test. Không có thì phần tử đứng riêng một test. */
  part?: { id: string; name: string };
  /** CSS selector trên web. */
  css: string;
  /** Text: đo theo dòng chữ. Box: đo theo khung. */
  kind: 'text' | 'box';
  checks: Check[];
  /** Lấy số đo từ Figma. Không có khi `checks` là `absent`. */
  design?: (s: FigmaScreen) => Measured;
  /**
   * Mốc tính khoảng cách dọc. Mặc định là phần tử `flow` gần nhất phía trên, tính riêng cho từng bên,
   * nên một chỗ lệch không kéo theo mọi phần tử bên dưới cùng rớt.
   */
  relativeTo?: { key: string; edge: 'top' | 'bottom' };
  flow?: boolean;
  /** Chỉ lấy chữ của chính phần tử, bỏ các khối con. */
  ownText?: boolean;
  viewports?: Viewport[];
  note?: string;
};

export const TEXT: Check[] = ['text', 'font', 'color', 'x', 'y'];

export const part = (id: string, name: string, elements: Element[]): Element[] => elements.map((e) => ({ ...e, part: { id, name } }));

// ---- Tìm node trong Figma ----

export function must<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new Error(`Không tìm thấy trong Figma: ${what}`);
  return value;
}
export const texts = (s: FigmaScreen) => s.nodes.filter((n) => n.t === 'TEXT');
export const textNode = (s: FigmaScreen, re: RegExp) => must(texts(s).find((n) => re.test(n.text!)), String(re));
export const text = (...res: RegExp[]) => (s: FigmaScreen) => measureText(res.map((re) => textNode(s, re)));

export const boxMeasure = (n: FigmaNode): Measured => ({
  box: boxOf(n),
  background: rgb(n.f),
  radius: n.r ?? 0,
  lineColor: rgb(n.st),
  lineWidth: n.sw as number,
});
export const node = (test: (n: FigmaNode) => boolean, what: string, nth = 0) => (s: FigmaScreen) =>
  boxMeasure(must(s.nodes.filter(test)[nth], what));

/** Tìm theo đúng tên node, dùng cho OTP và popup. */
export const named = (name: string) => node((n) => n.n === name, name);
export const measureNamed = (...names: string[]) => (s: FigmaScreen) => measureText(names.map((name) => must(texts(s).find((n) => n.n === name), name)));

/** Nút chính có hai lớp màu chồng nhau, bản xuất chỉ giữ lớp trắng ở dưới. Lớp nhìn thấy là vàng #FDB814. */
export const submitButton = (s: FigmaScreen): Measured => ({ ...node((n) => n.n.startsWith('Button / Normal'), 'nút chính')(s), background: 'rgb(253, 184, 20)' });

// ---- Phần tử dùng chung ----

export const page: Element = {
  key: 'page',
  name: 'Nền trang',
  css: '#layoutContainers',
  kind: 'box',
  checks: ['background'],
  design: (s) => boxMeasure(s.nodes[0]),
};
const header: Element = {
  key: 'header',
  name: 'Thanh header',
  css: 'section.vib-v2-section-header_new_form',
  kind: 'box',
  checks: ['x', 'w', 'h', 'background'],
  // Trên mobile, màu nền nằm ở lớp elements.effect chứ không ở instance Header.
  design: node((n) => n.n === 'elements.effect', 'header'),
  flow: true,
};
const logo: Element = {
  key: 'logo', name: 'Logo VIB', css: '.box_logo_vib', kind: 'box', checks: ['image'], viewports: ['desktop'],
  // Khung logo trong Figma là hình vuông, phần hình chỉ chiếm nửa chiều cao ở giữa.
  design: (s) => {
    const { x, y, w, h } = boxOf(must(s.nodes.find((n) => n.n === 'VIB Logo / Brand'), 'logo'));
    return { box: { x, y: y + h / 4, w, h: h / 2 } };
  },
};
const breadcrumbs: Element[] = [
  { key: 'crumb-1', name: 'Đường dẫn đầu trang, cấp 1', css: '.vib-v2-main-nav-form-header a', design: text(/^Vay bất động sản$/) },
  { key: 'crumb-2', name: 'Đường dẫn đầu trang, cấp 2', css: '.vib-v2-main-nav-form-header li:last-child', design: text(/^Đăng ký vay bất động sản$/) },
].map((e) => ({ ...e, kind: 'text', checks: TEXT, viewports: ['desktop'], relativeTo: { key: 'header', edge: 'top' } }) as Element);

export const headerPart = part('header', 'Header', [header, logo, ...breadcrumbs]);

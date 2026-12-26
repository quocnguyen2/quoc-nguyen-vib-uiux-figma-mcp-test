import { boxOf, FigmaScreen, measureText, rgb, Viewport } from '../figma';
import { boxMeasure, Element, headerPart, must, node, page, part, TEXT, text, textNode, texts } from './shared';

/** Phần ảnh nhìn thấy của thẻ, đo trên ảnh xuất từ Figma vì node ảnh gốc bị khung cắt bớt. */
const PHOTO = { desktop: 200, mobile: 300 };
export const RANDOM_CARD = 'Web đổi thẻ gợi ý sau mỗi lần tải trang.';

const cardsFor = (viewport: Viewport): Element[] => [0, 1, 2].flatMap((i): Element[] => {
  const css = `.vib-v2-sugges-box >> nth=${i} >> .box-content`;
  const n = i + 1;
  const photo = PHOTO[viewport];
  const heading = /^(Có thể bạn quan tâm|Gợi ý cho bạn)$/;
  const offer = (s: FigmaScreen) => must(texts(s).filter((t) => t.s![0][3] === 20 && t.b[1] > textNode(s, heading).b[1] + 30)[i], `tiêu đề thẻ ${n}`);
  const card = (s: FigmaScreen) => {
    const m = boxMeasure(must(s.nodes.filter((c) => c.t === 'FRAME' && /^(Container|Recommendation Item|Suggestion text container)$/.test(c.n) && c.b[2] < 340 && c.b[1] > 500)[i], `thẻ ${n}`));
    // Trên mobile, Figma chỉ có khung cho phần chữ; phần ảnh nằm ngay phía trên.
    return viewport === 'mobile' ? { ...m, box: { ...m.box, y: m.box.y - photo, h: m.box.h + photo } } : m;
  };
  const stacked = viewport === 'mobile' && i > 0;
  return part(`card-${n}`, `Thẻ gợi ý ${n}`, [
    {
      key: `card-${n}`, name: `Thẻ gợi ý ${n}`, css, kind: 'box', checks: ['x', 'y', 'w', 'background'], design: card,
      relativeTo: stacked ? { key: `card-${i}`, edge: 'bottom' } : { key: 'suggest-title', edge: 'bottom' },
    },
    { key: `card-${n}-photo`, name: `Ảnh thẻ gợi ý ${n}`, css: `${css} >> .image`, kind: 'box', checks: ['h'], design: (s) => ({ box: { ...card(s).box, h: photo } }) },
    {
      key: `card-${n}-title`, name: `Tiêu đề thẻ gợi ý ${n}`, css: `${css} >> h5 p`, kind: 'text', checks: ['text', 'font', 'color', 'x', 'y'], note: RANDOM_CARD,
      relativeTo: { key: `card-${n}-photo`, edge: 'bottom' }, design: (s) => measureText([offer(s)]),
    },
    {
      key: `card-${n}-desc`, name: `Mô tả thẻ gợi ý ${n}`, css: `${css} >> .description > p`, kind: 'text', checks: ['text', 'font', 'color', 'x', 'y'], note: RANDOM_CARD,
      relativeTo: { key: `card-${n}-title`, edge: 'bottom' },
      design: (s) => {
        const o = offer(s);
        return measureText([must(texts(s).find((t) => t !== o && Math.abs(t.b[0] - o.b[0]) < 2 && t.b[1] > o.b[1]), `mô tả thẻ ${n}`)]);
      },
    },
  ]);
}).map((e) => ({ ...e, viewports: [viewport] }));
const cards = [...cardsFor('desktop'), ...cardsFor('mobile')];

export const result = (kind: 'finish' | 'reject'): Element[] => [
  ...part('background', 'Nền trang và khung nội dung', [page, {
    key: 'card', name: 'Khung thông báo', css: '.finish-digi', kind: 'box', checks: ['x', 'y', 'w', 'background'],
    design: node((n) => n.t === 'FRAME' && n.f === 'rgba(255,255,255,1)' && /^(Container|Notification Container|Thank You Section)$/.test(n.n), 'khung thông báo'),
  }]),
  ...headerPart,
  { key: 'icon', name: 'Biểu tượng trạng thái', css: '.vib-v2-form-box-thank-icon img', kind: 'box', checks: ['x', 'y', 'w', 'h', 'image'], design: node((n) => n.n === 'Status', 'Status'), flow: true },
  { key: 'title', name: 'Tiêu đề thông báo', css: '#title-finish', kind: 'text', checks: TEXT, design: text(kind === 'finish' ? /^Cảm ơn bạn/ : /^Đăng ký không thành công/), flow: true },
  {
    key: 'message', name: 'Nội dung chính', css: '.finish-digi .row .col-12 > div:not(#title-finish):not(.content)', kind: 'text', checks: TEXT, ownText: true, flow: true,
    design: text(kind === 'finish' ? /^Vui lòng theo dõi/ : /^Rất tiếc/),
  },
  ...(kind === 'finish'
    ? [{ key: 'message-2', name: 'Dòng nhắc kiểm tra email', css: '.finish-digi :text("Kiểm tra email")', kind: 'text', checks: TEXT, design: text(/^Kiểm tra email/), viewports: ['desktop'], flow: true, note: 'Cần design xác nhận: Figma desktop có dòng này, Figma mobile thì không.' } as Element]
    : [{ key: 'message-2', name: 'Gợi ý sản phẩm khác', css: '.finish-digi .mt-10', kind: 'text', checks: TEXT, design: text(/^Bạn có thể đăng ký/), flow: true } as Element]),
  {
    key: 'divider', name: 'Đường kẻ ngăn', css: '.finish-digi .line', kind: 'box', checks: ['x', 'y', 'w', 'line'], flow: true,
    design: (s) => {
      const l = must(s.nodes.find((n) => n.t === 'LINE'), 'đường kẻ');
      return { box: boxOf(l), lineColor: rgb(l.st), lineWidth: l.sw as number };
    },
  },
  { key: 'support', name: 'Thông tin hỗ trợ', css: '.finish-digi p', kind: 'text', checks: TEXT, design: text(/^Nếu cần hỗ trợ/), flow: true, note: 'Cần design xác nhận: Figma desktop và mobile dùng hai câu khác nhau.' },
  { key: 'suggest-title', name: 'Tiêu đề phần gợi ý', css: '.vib-v2-title-list h3', kind: 'text', checks: TEXT, design: text(/^(Có thể bạn quan tâm|Gợi ý cho bạn)$/), flow: true, note: 'Cần design xác nhận: Figma desktop ghi "Có thể bạn quan tâm", Figma mobile ghi "Gợi ý cho bạn".' },
  ...cards,
  ...part('footer', 'Chân trang', [{ key: 'footer', name: 'Bản quyền', css: '.vib-v2-footer-new-form', kind: 'text', checks: TEXT, design: text(/Bản quyền/), relativeTo: { key: 'card-3', edge: 'bottom' }, note: 'Cần design xác nhận: Figma desktop và mobile dùng câu và màu khác nhau.' }]),
];

import { FigmaScreen, Measured, measureText, rgb } from '../figma';
import { boxMeasure, Element, must, node, page, headerPart, part, TEXT, text, textNode, texts } from './shared';

export type Field = { id: string; name: string; label: RegExp; group: string; labelCss: string; control: string; valueCss: string; required: RegExp | null; ordered?: boolean };
const select = (id: string, name: string, label: RegExp, required: RegExp | null): Field => ({
  id, name, label, required,
  group: `.form_group:has(> #${id})`,
  labelCss: '> .select_tit',
  // Web ẩn <select> và vẽ nút thay thế; ô chi nhánh lúc còn khoá thì hiện thẳng <select>.
  control: `.form_group:has(> #${id}) button.dropdown-toggle, #${id}:not(.bs-select-hidden)`,
  valueCss: 'button .filter-option',
});
const input = (id: string, name: string, attr: string, label: RegExp, required: RegExp): Field => ({
  id, name, label, required,
  group: `.floating-label:has(> input[name=${attr}])`,
  labelCss: '> label',
  control: `input[name=${attr}]`,
  valueCss: '> input',
});

const FIELD_HEIGHT = 50;
/** Ô nhập trong Figma cao 50px, đáy là đường kẻ (LINE) nằm ngay dưới nhãn. */
const field = (label: RegExp) => (s: FigmaScreen): Measured => {
  const l = textNode(s, label);
  const line = must(
    s.nodes.filter((n) => n.t === 'LINE' && Math.abs(n.b[0] - l.b[0]) < 2 && n.b[1] > l.b[1]).sort((a, b) => a.b[1] - b.b[1])[0],
    `đường kẻ dưới ${label}`,
  );
  return {
    box: { x: line.b[0], y: line.b[1] - FIELD_HEIGHT, w: line.b[2], h: FIELD_HEIGHT },
    lineColor: rgb(line.st),
    lineWidth: line.sw as number,
  };
};
/** Chữ giá trị đã điền: node chữ nằm giữa nhãn và đường kẻ. */
const fieldValue = (label: RegExp) => (s: FigmaScreen): Measured => {
  const l = textNode(s, label);
  const f = field(label)(s).box;
  const v = texts(s).find((n) => n !== l && Math.abs(n.b[0] - l.b[0]) < 2 && n.b[1] > l.b[1] && n.b[1] < f.y + f.h);
  return measureText([must(v, `giá trị của ${label}`)]);
};

export const FIELDS: Field[] = [
  { ...select('loanAmount', 'Số tiền cần vay', /^Số tiền cần vay$/, /^Vui lòng chọn số tiền/), ordered: true },
  { ...select('loanPurpose', 'Mục đích vay', /^Mục đích vay$/, /^Vui lòng chọn mục đích/), ordered: true },
  select('collateral', 'Tài sản thế chấp', /^Tài sản thế chấp$/, /^Vui lòng chọn tài sản/),
  select('income', 'Tổng thu nhập hàng tháng', /^Tổng thu nhập hàng tháng$/, /^Vui lòng chọn tổng thu nhập/),
  input('fullName', 'Họ và tên', 'fullName', /^Họ và tên$/, /^Vui lòng nhập họ/),
  input('phone', 'Số ĐTDĐ', 'phoneNumber', /^Số ĐTD[DĐ]$/, /^Vui lòng nhập số/),
  input('email', 'Email', 'email', /^Email$/, /^Vui lòng nhập email/),
  select('permanentAddressCity', 'Tỉnh/TP sinh sống', /^Tỉnh\/(TP|Thành nơi) sinh sống$/, /^Vui lòng chọn Tỉnh/),
  select('branch', 'Chi nhánh tư vấn', /^Chi nhánh tư vấn$/, null),
];

/** Chỗ chính Figma không thống nhất giữa các màn hình, nên lỗi có thể nằm ở design. */
const LABEL_NOTES: Record<string, string> = {
  phone: 'Cần design xác nhận: Figma mobile ghi "ĐTDD", Figma desktop ghi "ĐTDĐ".',
  permanentAddressCity: 'Cần design xác nhận: Figma ghi "Tỉnh/TP" lúc trống và "Tỉnh/Thành nơi" lúc đã điền.',
};

const fieldLabel = (f: Field): Element => ({
  key: `${f.id}-label`,
  name: `Nhãn "${f.name}"`,
  css: `${f.group} ${f.labelCss}`,
  kind: 'text',
  checks: ['text', 'font', 'color', 'y'],
  design: text(f.label),
  relativeTo: { key: f.id, edge: 'top' },
  note: LABEL_NOTES[f.id],
});
const fieldBox = (f: Field): Element => ({
  key: f.id,
  name: `Ô "${f.name}"`,
  css: f.control,
  kind: 'box',
  // Hai ô đầu bị đảo chỗ trên web; việc đó do test thứ tự trường báo, không báo lại ở từng ô.
  checks: f.ordered ? ['w', 'h', 'line'] : ['x', 'y', 'w', 'h', 'line'],
  design: field(f.label),
  flow: true,
});

const RATE_NOTE = 'Cần VIB xác nhận lãi suất hiện hành. Nếu web đúng thì cập nhật thiết kế.';

const banner: Element[] = [
  {
    key: 'banner', name: 'Ảnh banner', css: '#banner-form .content-banner-top-form', kind: 'box', flow: true,
    checks: ['x', 'y', 'w', 'h', 'image'], viewports: ['desktop'],
    design: node((n) => n.n === 'LazCard_D1', 'banner'),
  },
  {
    key: 'banner', name: 'Ảnh banner', css: '#banner-form img', kind: 'box', flow: true,
    checks: ['x', 'y', 'w', 'h'], viewports: ['mobile'],
    design: node((n) => n.n === 'Banner', 'banner'),
    note: 'Chưa so nội dung ảnh trên mobile: thiếu ảnh banner xuất từ Figma.',
  },
  {
    key: 'title', name: 'Tiêu đề form', css: '#banner-form h3', kind: 'text', viewports: ['desktop'], checks: TEXT, relativeTo: { key: 'banner', edge: 'top' },
    design: (s) => measureText([must(texts(s).find((n) => n.n === 'Title'), 'Title')]),
  },
  {
    key: 'title', name: 'Tiêu đề form', css: '#banner-form h3', kind: 'text', viewports: ['mobile'], checks: ['text', 'font', 'color', 'y'], flow: true,
    design: (s) => measureText([must(texts(s).find((n) => n.n === 'Title'), 'Title')]),
  },
  {
    key: 'subtitle', name: 'Dòng lãi suất dưới tiêu đề', css: '#banner-form p', kind: 'text', checks: ['text', 'font', 'color', 'y'], flow: true,
    relativeTo: { key: 'title', edge: 'bottom' },
    design: text(/trả gốc từ/),
    note: RATE_NOTE,
  },
];

const rateBox: Element = {
  key: 'rate-box', name: 'Khung lãi suất ưu đãi', css: 'p.info-rate', kind: 'box', flow: true,
  checks: ['x', 'w', 'h', 'background', 'radius'],
  design: node((n) => n.t === 'FRAME' && n.f === 'rgba(242,242,242,1)' && n.r === 10, 'khung lãi suất'),
};
const rateText: Element = {
  key: 'rate-text', name: 'Nội dung lãi suất ưu đãi', css: 'p.info-rate', kind: 'text', checks: ['text', 'font', 'color', 'x', 'y'],
  relativeTo: { key: 'rate-box', edge: 'top' },
  note: RATE_NOTE,
  design: (s) => {
    const nodes = texts(s).filter((n) => /^Lãi suất ưu đãi|^5\.9% cố định/.test(n.text!));
    return measureText(nodes);
  },
};
const formCard: Element = {
  key: 'form-card', name: 'Khung form', css: 'form#form_cctd', kind: 'box', checks: ['x', 'w', 'background'],
  design: (s) => {
    const m = s.nodes.find((n) => /^(Content Container|Form Section Inner Container)$/.test(n.n) && n.f === 'rgba(255,255,255,1)');
    return boxMeasure(must(m, 'khung form'));
  },
};
const sectionTitle = (key: string, name: string, index: number, re: RegExp): Element => ({
  key, name, css: `form#form_cctd h2.title1 >> nth=${index}`, kind: 'text', checks: TEXT, design: text(re), flow: true,
});
const radios: Element[] = ['Nam', 'Nữ'].flatMap((label, i): Element[] => [
  {
    key: `gender-${i}`, name: `Nút chọn "${label}"`, css: `#gender-radio-${i + 1}`, kind: 'box', checks: ['x', 'w', 'h'],
    design: node((n) => n.t === 'ELLIPSE', `radio ${label}`, i),
  },
  {
    key: `gender-${i}-label`, name: `Nhãn "${label}"`, css: `#gender-radio-${i + 1} ~ label`, kind: 'text', checks: TEXT, flow: true,
    design: text(new RegExp(`^${label}$`)),
  },
]);
const submit: Element[] = [
  {
    key: 'submit', name: 'Nút "Gửi"', css: '#submit-btn', kind: 'box', checks: ['x', 'y', 'w', 'h', 'background', 'radius'], flow: true,
    // Nút có hai lớp màu chồng nhau, bản xuất chỉ giữ lớp trắng ở dưới. Lớp nhìn thấy là vàng #FDB814.
    design: (s) => ({ ...node((n) => n.n.startsWith('Button / Normal'), 'nút Gửi')(s), background: 'rgb(253, 184, 20)' }),
  },
  { key: 'submit-text', name: 'Chữ trên nút "Gửi"', css: '#submit-btn span', kind: 'text', checks: ['text', 'font', 'color'], design: text(/^Gửi$/) },
];
const formFooter: Element[] = [
  { key: 'privacy', name: 'Cam kết bảo mật', css: 'div.f-bold-14', kind: 'text', checks: TEXT, design: text(/^VIB cam kết/), flow: true },
  { key: 'copyright', name: 'Bản quyền', css: '.copy-right-info', kind: 'text', checks: TEXT, design: text(/^Bản quyền/), flow: true },
  { key: 'address', name: 'Địa chỉ', css: '.copy-right-info + div', kind: 'text', checks: TEXT, design: text(/^111A Pasteur,/), flow: true },
  { key: 'legal', name: 'Ghi chú reCAPTCHA', css: '.section-copyright-inner .col-12.p-0', kind: 'text', checks: ['text', 'font', 'color', 'x'], design: text(/^This site is protected/), viewports: ['mobile'] },
  { key: 'legal', name: 'Ghi chú reCAPTCHA', css: '.section-copyright-inner .col-12.p-0', kind: 'text', checks: ['absent'], viewports: ['desktop'], note: 'Cần design xác nhận: Figma mobile có dòng này, Figma desktop thì không.' },
];
const genderCaption: Element = { key: 'gender-caption', name: 'Nhãn "Giới tính"', css: '.label-radio-form-gen', kind: 'text', checks: ['absent'] };

const fieldError = (f: Field): Element => ({
  key: `${f.id}-error`, name: `Thông báo lỗi của ô "${f.name}"`, css: `#${f.id}-error`, kind: 'text', checks: ['text', 'font', 'color', 'y'],
  design: text(f.required!), relativeTo: { key: f.id, edge: 'bottom' },
});
const fieldFilled = (f: Field): Element => ({
  key: `${f.id}-value`, name: `Giá trị ô "${f.name}"`, css: `${f.group} ${f.valueCss}`, kind: 'text',
  // Họ tên mẫu trong Figma không hợp lệ trên web và chi nhánh là dữ liệu sống, nên không so nội dung.
  checks: ['fullName', 'branch'].includes(f.id) ? ['font', 'color', 'y'] : ['text', 'font', 'color', 'y'],
  design: fieldValue(f.label), relativeTo: { key: f.id, edge: 'top' },
});

/** Ô nhập cùng nhãn, lỗi hoặc giá trị của nó là một test. */
const fields = (extra: (f: Field) => Element[]) => FIELDS.flatMap((f) => part(f.id, `Trường "${f.name}"`, [fieldBox(f), fieldLabel(f), ...extra(f)]));

export const formEmpty: Element[] = [
  ...part('background', 'Nền trang và khung nội dung', [page, formCard]),
  ...headerPart,
  ...part('banner', 'Banner và tiêu đề form', banner),
  ...part('rate', 'Khung lãi suất ưu đãi', [rateBox, rateText]),
  sectionTitle('loan-title', 'Tiêu đề "Thông tin nhu cầu vay"', 0, /^Thông tin nhu cầu vay$/),
  sectionTitle('contact-title', 'Tiêu đề "Thông tin liên lạc"', 1, /^Thông tin liên lạc$/),
  ...part('gender', 'Giới tính', [genderCaption, ...radios]),
  ...fields(() => []),
  ...part('submit', 'Nút "Gửi"', submit),
  ...part('footer', 'Chân trang', formFooter),
];
export const formError: Element[] = fields((f) => (f.required ? [fieldError(f)] : []));
export const formFilled: Element[] = fields((f) => [fieldFilled(f)]);

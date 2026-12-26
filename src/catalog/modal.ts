import { Viewport } from '../figma';
import { Element, measureNamed, named, node, part, submitButton, TEXT } from './shared';

const D: Viewport[] = ['desktop'], M: Viewport[] = ['mobile'];

/** Hai gạch chéo của dấu X có cùng một khung. */
const closeMark = named('Rectangle 1688');

const OTP = '.modal.otp';
/** Màn hình OTP lúc đã gõ số đầu tiên, giống bản vẽ trong Figma. */
export const otp: Element[] = [
  { key: 'dialog', name: 'Khung OTP', css: `${OTP} .box`, kind: 'box', checks: ['x', 'w', 'h', 'background', 'radius'], design: named('OTP'), viewports: D },
  { key: 'dialog', name: 'Khung OTP', css: `${OTP} .box`, kind: 'box', checks: ['x', 'y', 'w', 'background', 'radius'], design: named('OTP'), viewports: M },
  { key: 'close', name: 'Nút đóng (X)', css: `${OTP} [data-close] svg`, kind: 'box', checks: ['x', 'y', 'w', 'h'], design: closeMark, relativeTo: { key: 'dialog', edge: 'top' } },
  { key: 'logo', name: 'Biểu tượng VIB', css: `${OTP} svg.icon`, kind: 'box', checks: ['x', 'y', 'w', 'h', 'image'], design: node((n) => n.t === 'GROUP' && n.n === 'Icon', 'biểu tượng VIB'), relativeTo: { key: 'dialog', edge: 'top' } },
  { key: 'title', name: 'Tiêu đề "Nhập mã OTP"', css: `${OTP} .title`, kind: 'text', checks: TEXT, design: measureNamed('OTP Title'), relativeTo: { key: 'logo', edge: 'bottom' } },
  { key: 'desc', name: 'Dòng báo đã gửi mã', css: `${OTP} .desc`, kind: 'text', checks: TEXT, design: measureNamed('OTP Description'), relativeTo: { key: 'title', edge: 'bottom' } },
  ...part('digits', 'Các ô nhập OTP', [
    ...[1, 2, 3, 4, 5, 6].map((n): Element => ({
      // Ô 2 đang được chọn nên có viền màu chuyển sắc, không so được bằng một mã màu.
      key: `digit-${n}`, name: `Ô OTP thứ ${n}`, css: `${OTP} .digit >> nth=${n - 1}`, kind: 'box',
      checks: n === 2 ? ['x', 'y', 'w', 'h', 'radius'] : ['x', 'y', 'w', 'h', 'radius', 'line'], design: node((x) => x.n === 'Icon Background', `ô OTP ${n}`, n - 1), relativeTo: { key: 'desc', edge: 'bottom' },
    })),
    { key: 'digit-text', name: 'Số trong ô OTP', css: `${OTP} .digit >> nth=0`, kind: 'text', checks: ['font', 'color'], design: measureNamed('Number') },
  ]),
  ...part('timer', 'Dòng thời gian hiệu lực', [
    { key: 'timer', name: 'Dòng thời gian hiệu lực', css: `${OTP} .timer`, kind: 'text', checks: TEXT, design: measureNamed('OTP Timer Text', '180', 'OTP Timer Unit'), relativeTo: { key: 'digit-1', edge: 'bottom' } },
    { key: 'timer-bold', name: 'Phần in đậm của dòng thời gian hiệu lực', css: `${OTP} .timer strong`, kind: 'text', checks: ['text', 'font'], design: measureNamed('180', 'OTP Timer Unit') },
  ]),
  ...part('submit', 'Nút "Xác thực"', [
    { key: 'submit', name: 'Nút "Xác thực"', css: `${OTP} [data-submit]`, kind: 'box', checks: ['x', 'y', 'w', 'h', 'background', 'radius'], design: submitButton, relativeTo: { key: 'timer', edge: 'bottom' } },
    { key: 'submit-text', name: 'Chữ trên nút "Xác thực"', css: `${OTP} [data-submit]`, kind: 'text', checks: ['text', 'font', 'color'], design: measureNamed('Button text') },
  ]),
];

const POPUP = '.modal.result';
/** Figma dùng chung một popup cho cả hai trường hợp, chữ bên trong chỉ là chữ giữ chỗ nên không so nội dung. */
export const popup: Element[] = [
  { key: 'dialog', name: 'Khung popup', css: `${POPUP} .box`, kind: 'box', checks: ['x', 'w', 'background', 'radius'], design: node((n) => n.n.startsWith('Popup / '), 'khung popup') },
  // Vị trí nút đóng do test trải nghiệm kiểm tra, không báo lại ở đây.
  { key: 'close', name: 'Dấu X của nút đóng', css: `${POPUP} [data-close] svg`, kind: 'box', checks: ['w', 'h'], design: closeMark },
  { key: 'icon', name: 'Biểu tượng popup', css: `${POPUP} .result__icon:visible`, kind: 'box', checks: ['x', 'y', 'w', 'h', 'image'], design: named('Status'), relativeTo: { key: 'dialog', edge: 'top' } },
  { key: 'title', name: 'Tiêu đề popup', css: `${POPUP} .result__title`, kind: 'text', checks: ['font', 'color', 'x', 'y'], design: measureNamed('Đặt câu hỏi'), relativeTo: { key: 'icon', edge: 'bottom' } },
  { key: 'body', name: 'Nội dung popup', css: `${POPUP} .result__body`, kind: 'text', checks: ['font', 'color', 'x', 'y'], design: measureNamed('Message'), relativeTo: { key: 'title', edge: 'bottom' } },
];

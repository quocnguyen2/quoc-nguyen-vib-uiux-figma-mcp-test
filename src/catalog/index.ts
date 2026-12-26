import { Screen, Viewport } from '../figma';
import { formEmpty, formError, formFilled } from './form';
import { result } from './result';
import { otp, popup } from './modal';
import { Element } from './shared';

export type { Element } from './shared';
export { FIELDS } from './form';
export { RANDOM_CARD } from './result';

const CATALOG: Record<Screen, Element[]> = {
  'form-empty': formEmpty,
  'form-error': formError,
  'form-filled': formFilled,
  finish: result('finish'),
  reject: result('reject'),
  otp,
  'popup-duplicate': popup,
  'popup-limit': popup,
};

/** Tên suite trong report, cùng số thứ tự với thư mục trong tests/. */
export const SUITES = {
  form: '1. Form đăng ký',
  otp: '2. Màn hình OTP',
  success: '3. Đăng ký thành công',
  reject: '4. Không đủ điều kiện vay',
  popup: '5. Popup trùng hồ sơ hoặc gửi quá số lần',
};

/** Tên từng trạng thái, dùng trong tên test và report. */
export const STATES: Record<Screen, string> = {
  'form-empty': 'form trống',
  'form-error': 'form báo lỗi',
  'form-filled': 'form điền đủ',
  finish: 'trang thành công',
  reject: 'trang từ chối',
  otp: 'màn hình OTP',
  'popup-duplicate': 'popup trùng hồ sơ',
  'popup-limit': 'popup gửi quá số lần',
};

export const elementsOf = (screen: Screen, viewport: Viewport): Element[] =>
  CATALOG[screen].filter((e) => !e.viewports || e.viewports.includes(viewport));

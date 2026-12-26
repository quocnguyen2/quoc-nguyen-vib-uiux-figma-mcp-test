import { test } from '@playwright/test';
import { SUITES } from '../../src/catalog';
import { BOTH, checks } from '../../src/checks';

test.describe(SUITES.otp, () => {
  test.describe('Validation', { tag: '@Validation' }, () => {
    for (const viewport of BOTH) {
      const check = checks('otp', viewport);
      test(...check.readsLikeDesign());
      test(...check.onModal('otp-digits-only', 'Ô OTP chỉ nhận số, không nhận chữ'));
      test(...check.onModal('otp-missing', 'Nhập thiếu số OTP thì báo lỗi'));
      test(...check.onModal('otp-wrong', 'Nhập sai OTP thì báo lỗi'));
    }
  });
});

import { test } from '@playwright/test';
import { SUITES } from '../../src/catalog';
import { BOTH, checks } from '../../src/checks';

test.describe(SUITES.otp, () => {
  test.describe('UX', { tag: '@UX' }, () => {
    for (const viewport of BOTH) {
      const check = checks('otp', viewport);
      test(...check.onModal('otp-next', 'Gõ xong một số thì con trỏ nhảy sang ô kế tiếp'));
      test(...check.onModal('otp-close', 'Bấm nút X thì đóng màn hình OTP'));
      test(...check.noOverflow());
    }
  });
});

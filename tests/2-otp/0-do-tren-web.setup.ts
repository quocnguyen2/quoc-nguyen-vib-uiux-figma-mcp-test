import { test } from '@playwright/test';
import { saveOutcomes, together } from '../../src/capture';
import { SUITES } from '../../src/catalog';
import { walkOtp } from '../../src/submit-flow';

test.describe(SUITES.otp, () => {
  test('Chuẩn bị: mở màn hình OTP và đo trên desktop, mobile', ({ browser }) => together(browser, [
    { viewport: 'desktop', run: saveOutcomes('otp-flow', walkOtp) },
    { viewport: 'mobile', run: saveOutcomes('otp-flow', walkOtp) },
  ]));
});

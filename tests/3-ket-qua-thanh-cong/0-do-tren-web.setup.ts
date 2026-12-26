import { test } from '@playwright/test';
import { captureResult, together } from '../../src/capture';
import { SUITES } from '../../src/catalog';

test.describe(SUITES.success, () => {
  test('Chuẩn bị: mở trang web và đo trên desktop, mobile', ({ browser }) => together(browser, [
    { viewport: 'desktop', run: (page, viewport) => captureResult(page, 'finish', viewport) },
    { viewport: 'mobile', run: (page, viewport) => captureResult(page, 'finish', viewport) },
  ]));
});

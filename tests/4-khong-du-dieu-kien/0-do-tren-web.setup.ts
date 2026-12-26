import { test } from '@playwright/test';
import { captureResult, saveOutcomes, together } from '../../src/capture';
import { SUITES } from '../../src/catalog';
import { walkReject } from '../../src/submit-flow';

test.describe(SUITES.reject, () => {
  test('Chuẩn bị: mở trang web và đo trên desktop, mobile', ({ browser }) => together(browser, [
    { viewport: 'desktop', run: (page, viewport) => captureResult(page, 'reject', viewport) },
    { viewport: 'mobile', run: (page, viewport) => captureResult(page, 'reject', viewport) },
    { viewport: 'desktop', run: saveOutcomes('reject-flow', walkReject) },
    { viewport: 'mobile', run: saveOutcomes('reject-flow', walkReject) },
  ]));
});

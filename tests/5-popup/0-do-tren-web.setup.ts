import { test } from '@playwright/test';
import { saveOutcomes, together } from '../../src/capture';
import { SUITES } from '../../src/catalog';
import { walkPopups } from '../../src/submit-flow';

test.describe(SUITES.popup, () => {
  test('Chuẩn bị: mở popup và đo trên desktop, mobile', ({ browser }) => together(browser, [
    { viewport: 'desktop', run: saveOutcomes('popup-flow', walkPopups) },
    { viewport: 'mobile', run: saveOutcomes('popup-flow', walkPopups) },
  ]));
});

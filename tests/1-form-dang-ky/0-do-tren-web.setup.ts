import { expect, Page, test } from '@playwright/test';
import { walk } from '../../src/behavior';
import { record, saveOutcomes, together } from '../../src/capture';
import { SUITES } from '../../src/catalog';
import { pick, submitEmpty } from '../../src/form-actions';
import { Viewport } from '../../src/figma';
import { clear, guard, lockdown, open, sampleOf, URLS } from '../../src/site';

/** Đo form ở ba trạng thái: trống, báo lỗi, điền đủ. */
async function measureStates(page: Page, viewport: Viewport) {
  for (const s of ['form-empty', 'form-error', 'form-filled'] as const) clear(s, viewport);
  const blocked = await guard(page);
  await open(page, URLS.form);
  await expect(page.locator('#loanAmount')).toBeAttached();
  await record(page, 'form-empty', viewport, blocked);

  await submitEmpty(page);
  await expect(page.locator('#fullName-error')).toBeVisible();
  await record(page, 'form-error', viewport, blocked);

  lockdown(page);
  const sample = sampleOf(viewport);
  for (const [id, option] of Object.entries(sample.selects)) await pick(page, id, option);
  for (const [name, value] of Object.entries(sample.inputs)) await page.locator(`input[name=${name}]`).fill(value);
  await pick(page, 'permanentAddressCity', sample.city);
  await expect(page.locator('#branch')).toBeEnabled();
  await pick(page, 'branch');
  // Không bấm Gửi khi form hợp lệ: đây là web thật của ngân hàng.
  await record(page, 'form-filled', viewport, blocked);
}

test.describe(SUITES.form, () => {
  test('Chuẩn bị: mở trang web và đo trên desktop, mobile', ({ browser }) => together(browser, [
    { viewport: 'desktop', run: measureStates },
    { viewport: 'mobile', run: measureStates },
    { viewport: 'desktop', run: saveOutcomes('behavior', walk) },
    // Có cảm ứng thì trình duyệt mới xử lý chạm như điện thoại. Không đổi user agent.
    { viewport: 'mobile', touch: true, run: saveOutcomes('behavior', walk) },
  ]));
});

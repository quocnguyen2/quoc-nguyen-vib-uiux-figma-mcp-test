import { expect, Page } from '@playwright/test';
import { isSimulated } from './site';

export const FORM = 'form#form_cctd';
export const group = (page: Page, id: string) => page.locator(`.form_group:has(> #${id})`);
export const options = (page: Page, id: string) => group(page, id).locator('ul.inner li:not(.disabled):visible');
const squash = (s: string) => s.replace(/\s/g, '');

/** Danh sách có thể tự đóng khi form dịch chuyển, nên mở lại nếu cần. */
export async function openList(page: Page, id: string) {
  await expect(async () => {
    if (!(await options(page, id).first().isVisible())) await group(page, id).locator('button.dropdown-toggle').click({ timeout: 2000 });
    await expect(options(page, id).first()).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 15000 });
}

/** Không có `name` thì chọn dòng đầu tiên. So tên không kể khoảng trắng: Figma ghi "đất/ nhà phố", web ghi "đất/nhà phố". */
export async function pick(page: Page, id: string, name?: string) {
  await expect(async () => {
    await openList(page, id);
    const index = (await options(page, id).allInnerTexts()).findIndex((t) => (name ? squash(t) === squash(name) : t.trim()));
    expect(index, `Danh sách "${id}" phải có "${name ?? 'ít nhất một dòng'}"`).toBeGreaterThanOrEqual(0);
    await options(page, id).nth(index).click({ timeout: 2000 });
  }).toPass({ timeout: 15000 });
}

/** Bấm Gửi khi form đã điền. Chỉ được bấm khi máy chủ đã được giả lập, nên không có hồ sơ nào tới ngân hàng. */
export async function submitSimulated(page: Page) {
  if (!isSimulated(page)) throw new Error('Không bấm Gửi vì máy chủ chưa được giả lập');
  await page.locator('#submit-btn').click();
}

/** Bấm Gửi trên web thật. Đây là web của ngân hàng nên chỉ bấm khi chắc chắn form trống. */
export async function submitEmpty(page: Page) {
  const filled = await page.locator(`${FORM} select, ${FORM} input:is([name=fullName], [name=phoneNumber], [name=email])`)
    .evaluateAll((all) => all.filter((e) => (e as HTMLInputElement).value.trim()).map((e) => e.id || (e as HTMLInputElement).name));
  if (filled.length) throw new Error(`Không bấm Gửi vì form không trống: ${filled.join(', ')}`);
  await page.locator('#submit-btn').click();
}

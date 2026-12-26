import fs from 'node:fs';
import path from 'node:path';
import { Browser, expect, Page } from '@playwright/test';
import { Screen, Viewport } from './figma';
import { CAPTURE_DIR, clear, guard, measure, open, save, URLS, VIEWPORTS } from './site';

/** Đo và chụp màn hình đang mở, lưu vào captures/. */
export async function record(page: Page, screen: Screen, viewport: Viewport, blocked: string[]) {
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.waitForTimeout(500); // chờ hiệu ứng nhãn nổi và menu đóng xong
  const elements = await measure(page, screen, viewport);
  const genderChecked = await page.locator('input[name=gender]').evaluateAll((els) => els.find((e) => (e as HTMLInputElement).checked)?.id ?? null);
  const contentWidth = await page.evaluate(() => document.scrollingElement!.scrollWidth);
  save(screen, viewport, await page.screenshot({ fullPage: true }), { url: page.url(), blocked: [...blocked], genderChecked, contentWidth, elements });
}

/** Đo màn hình nổi trên form. Nó đứng yên khi trang cuộn, nên toạ độ tính theo cửa sổ chứ không theo trang. */
export async function recordModal(page: Page, screen: Screen, viewport: Viewport, blocked: string[]) {
  const elements = await measure(page, screen, viewport);
  const scrolled = await page.evaluate(() => scrollY);
  for (const e of Object.values(elements)) {
    if (!e) continue;
    e.box.y -= scrolled;
    e.text = e.text?.replace(/\b1[78]\d(?= giây)/, '180'); // đồng hồ đã chạy vài giây trước khi đo
    if (/^1[78]\d$/.test(e.text ?? '')) e.text = '180';
  }
  const contentWidth = await page.evaluate(() => document.scrollingElement!.scrollWidth);
  save(screen, viewport, await page.screenshot(), { url: page.url(), blocked: [...blocked], contentWidth, elements });
}

export async function captureResult(page: Page, screen: 'finish' | 'reject', viewport: Viewport) {
  clear(screen, viewport);
  const blocked = await guard(page);
  await open(page, URLS[screen]);
  await expect(page.locator('.vib-v2-sugges-box')).toHaveCount(3);
  await page.locator('.vib-v2-sugges-list').scrollIntoViewIfNeeded();
  await expect.poll(() => page.locator('.vib-v2-sugges-box img').evaluateAll((imgs) => imgs.every((i) => (i as HTMLImageElement).complete))).toBe(true);
  await page.evaluate(() => scrollTo(0, 0));
  await record(page, screen, viewport, blocked);
}

/** Chạy một chuỗi thao tác rồi lưu kết quả vào captures/<tên>-<thiết bị>.json. */
export const saveOutcomes = (name: string, walk: (page: Page, viewport: Viewport) => Promise<Record<string, unknown>>) => async (page: Page, viewport: Viewport) => {
  const file = path.join(CAPTURE_DIR, `${name}-${viewport}.json`);
  fs.mkdirSync(CAPTURE_DIR, { recursive: true });
  fs.rmSync(file, { force: true });
  fs.writeFileSync(file, JSON.stringify(await walk(page, viewport), null, 2));
};

/** Chạy các việc cùng lúc, mỗi việc một cửa sổ riêng, vì test chạy lần lượt một luồng. */
export async function together(browser: Browser, jobs: { viewport: Viewport; touch?: boolean; run: (page: Page, viewport: Viewport) => Promise<void> }[]) {
  const results = await Promise.allSettled(jobs.map(async ({ viewport, touch = false, run }) => {
    const context = await browser.newContext({ viewport: VIEWPORTS[viewport], isMobile: touch, hasTouch: touch, serviceWorkers: 'block' });
    try {
      await run(await context.newPage(), viewport);
    } finally {
      await context.close();
    }
  }));
  const failed = results.find((r) => r.status === 'rejected');
  if (failed) throw failed.reason;
}

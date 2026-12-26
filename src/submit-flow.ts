import path from 'node:path';
import { expect, Page } from '@playwright/test';
import { Outcome, Result } from './behavior';
import { Viewport } from './figma';
import { options, openList, pick, submitSimulated } from './form-actions';
import { recordModal } from './capture';
import { CAPTURE_DIR, clear, ESCAPED, guard, lockdown, open, sampleOf, simulateServer, URLS } from './site';

/**
 * Các luồng sau khi bấm Gửi. VIB dùng reCAPTCHA và tạo hồ sơ thật ngay khi bấm, nên máy chủ được giả lập
 * trong trình duyệt: trang vẫn chạy mã thật của VIB, chỉ câu trả lời của máy chủ là giả.
 */
export type SubmitKey = 'popup-duplicate' | 'popup-limit' | 'otp-wrong' | 'otp-missing' | 'otp-digits-only' | 'otp-next' | 'otp-close';
export type RejectKey = 'low-loan' | 'no-collateral';

/** Số điện thoại mẫu trong bản vẽ OTP. Chỉ nằm trong câu trả lời giả lập. */
const SHOWN_PHONE = '0988888859';
const SENT = { statusCode: '000000', id: 'test', otpData: { phoneNumber: SHOWN_PHONE, userName: 'test', providerName: 'vib', expireTime: 180 } };

async function openForm(page: Page) {
  await open(page, URLS.form);
  await expect(page.locator('#loanAmount')).toBeAttached();
  lockdown(page); // trước khi điền bất cứ ô nào
}

/** Bản desktop trong Figma đủ điều kiện vay, bản mobile (dưới 300 triệu) thì không, nên cả hai thiết bị dùng dữ liệu desktop. */
async function fill(page: Page, change: { loanAmount?: string } = {}) {
  const sample = sampleOf('desktop');
  for (const [id, value] of Object.entries({ ...sample.selects, ...change })) await pick(page, id, value);
  for (const [name, value] of Object.entries(sample.inputs)) await page.locator(`input[name=${name}]`).fill(value);
  await pick(page, 'permanentAddressCity', sample.city);
  await expect(page.locator('#branch')).toBeEnabled();
  await pick(page, 'branch');
}

/** Chạy từng bước, lưu ảnh lúc đó. Bước hỏng thì ghi lại lý do, các bước sau vẫn chạy. */
function recorder(page: Page, viewport: Viewport, outcomes: Record<string, Outcome>) {
  return async (key: SubmitKey | RejectKey, run: () => Promise<Result>) => {
    const result: Result = await run().catch((e: Error) => [`Không thao tác được: ${e.message.replace(/\x1B\[\d+m/g, '').split('\n').slice(0, 3).join(' ')}`]);
    const shot = path.join(CAPTURE_DIR, `submit-${viewport}-${key}.png`);
    await page.screenshot({ path: shot });
    outcomes[key] = Array.isArray(result) ? { problems: result, shot } : { problems: [], shot, skip: result.skip };
  };
}

const gone = (page: Page, css: string) => page.locator(css).first().waitFor({ state: 'hidden', timeout: 5000 }).then(() => true, () => false);
const seen = (page: Page, css: string) => page.locator(css).first().waitFor({ timeout: 10_000 }).then(() => true, () => false);

const noneEscaped = (requests: string[]) => {
  const escaped = requests.filter((r) => r.startsWith(ESCAPED));
  if (escaped.length) throw new Error(`Có request lọt ra ngoài: ${escaped.join(', ')}`);
};

const OTP = '.modal.otp';
const POPUP = '.modal.result';

/** Mở, đo và thử màn hình OTP. Không hiện lên được thì không ghi bản đo, các test OTP sẽ là Skipped. */
export async function walkOtp(page: Page, viewport: Viewport): Promise<Record<string, Outcome>> {
  clear('otp', viewport);
  const outcomes: Record<string, Outcome> = {};
  const requests = await guard(page);
  const step = recorder(page, viewport, outcomes);
  await openForm(page);
  await fill(page);
  let wrongCodes = 0;
  await simulateServer(page, (body) => (body.otpData ? (wrongCodes++, { statusCode: 'otp_incorrect' }) : SENT));
  await submitSimulated(page);
  if (!(await seen(page, `${OTP} .digit`))) return outcomes;
  await page.waitForTimeout(600); // chờ hiệu ứng mở

  const digit = (i: number) => page.locator(`${OTP} .digit`).nth(i);
  const values = () => page.locator(`${OTP} .digit`).evaluateAll((all) => all.map((e) => (e as HTMLInputElement).value).join(''));
  const focused = () => page.locator(`${OTP} .digit`).evaluateAll((all) => all.findIndex((e) => e.matches(':focus')) + 1);
  const message = async () => ((await seen(page, `${OTP} .error:visible`)) ? (await page.locator(`${OTP} .error`).innerText()).trim() : '');

  await step('otp-digits-only', async () => {
    await digit(0).click();
    await page.keyboard.type('a-');
    const typed = await values();
    return typed ? [`Gõ chữ vào ô OTP: Figma không nhận | Web nhận "${typed}"`] : [];
  });
  await step('otp-next', async () => {
    await page.keyboard.type('3');
    const at = await focused();
    return at === 2 ? [] : [`Con trỏ sau khi gõ số đầu: Figma ở ô 2 | Web ${at ? `ở ô ${at}` : 'không ở ô nào'}`];
  });
  await page.mouse.move(0, 0); // chuột còn ở ô 1 thì viền ô đó có màu hover
  await page.waitForTimeout(400); // chờ hiệu ứng đổi màu viền
  await recordModal(page, 'otp', viewport, requests);
  await step('otp-missing', async () => {
    await page.locator(`${OTP} [data-submit]`).click();
    return (await message()) ? [] : ['Thiếu số OTP: Figma báo lỗi | Web không báo'];
  });
  await step('otp-wrong', async () => {
    await digit(0).click();
    for (const [i, n] of [...'000000'].entries()) await digit(i).fill(n);
    await expect.poll(() => wrongCodes, { timeout: 5000 }).toBeGreaterThan(0).catch(() => page.locator(`${OTP} [data-submit]`).click());
    await page.waitForTimeout(600);
    return (await message()) ? [] : ['Sai mã OTP: Figma báo lỗi | Web không báo'];
  });
  await step('otp-close', async () => {
    await page.locator(`${OTP} [data-close]`).click();
    return (await gone(page, OTP)) ? [] : ['Màn hình OTP: Figma đóng lại | Web vẫn mở'];
  });
  noneEscaped(requests);
  return outcomes;
}

/** Mở, đo và thử hai popup: trùng hồ sơ và gửi quá số lần. */
export async function walkPopups(page: Page, viewport: Viewport): Promise<Record<string, Outcome>> {
  const outcomes: Record<string, Outcome> = {};
  const requests = await guard(page);
  const step = recorder(page, viewport, outcomes);
  await openForm(page);
  await fill(page);
  for (const [screen, statusCode] of [['popup-duplicate', '888888'], ['popup-limit', 'max_request']] as const) {
    clear(screen, viewport);
    await simulateServer(page, () => ({ statusCode }));
    await step(screen, async () => {
      await submitSimulated(page);
      if (!(await seen(page, `${POPUP} .box`))) return ['Popup: Figma có hiện | Web không hiện'];
      await page.waitForTimeout(600); // chờ hiệu ứng mở
      await recordModal(page, screen, viewport, requests);
      await page.locator(`${POPUP} [data-close]`).click();
      return (await gone(page, POPUP)) ? [] : ['Popup: Figma đóng lại | Web vẫn mở'];
    });
  }
  noneEscaped(requests);
  return outcomes;
}

export async function walkReject(page: Page, viewport: Viewport): Promise<Record<string, Outcome>> {
  const outcomes: Record<string, Outcome> = {};
  const requests = await guard(page);
  const step = recorder(page, viewport, outcomes);
  let asked = 0;
  await simulateServer(page, () => { asked++; return { statusCode: 'test' }; });
  const rejected = async (prepare: () => Promise<unknown>) => {
    await openForm(page);
    await prepare();
    await submitSimulated(page);
    await page.waitForURL(URLS.reject, { timeout: 15_000 }).catch(() => {});
    await page.waitForLoadState('load');
    return [
      ...(page.url() === URLS.reject ? [] : [`Trang mở ra: Figma trang từ chối | Web ${new URL(page.url()).pathname}`]),
      ...(asked ? ['Gửi hồ sơ: Figma không gửi | Web vẫn gửi'] : []),
      ...requests.filter((r) => r.startsWith(ESCAPED)),
    ];
  };
  await step('low-loan', () => rejected(() => fill(page, { loanAmount: sampleOf('mobile').selects.loanAmount })));
  await step('no-collateral', () => rejected(async () => {
    await fill(page);
    await openList(page, 'collateral');
    const none = (await options(page, 'collateral').allInnerTexts()).map((t) => t.trim()).find((t) => /không|chưa/i.test(t));
    if (!none) throw new Error('Danh sách "Tài sản thế chấp" không có lựa chọn "không có tài sản"');
    await pick(page, 'collateral', none);
  }));
  return outcomes;
}

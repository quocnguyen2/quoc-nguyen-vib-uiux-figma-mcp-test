import fs from 'node:fs';
import path from 'node:path';
import { BrowserContext, expect, Page, Request } from '@playwright/test';
import { elementsOf } from './catalog';
import { loadScreen, Measured, Screen, Viewport } from './figma';

const BASE = 'https://www.vib.com.vn/vn/vay-mua-nha/dang-ky';
export const URLS = { form: BASE, finish: `${BASE}/finish`, reject: `${BASE}/reject` };
/** Kích thước lấy từ khung Desktop và Mobile trong Figma. */
export const VIEWPORTS = { desktop: { width: 1440, height: 1154 }, mobile: { width: 375, height: 694 } };
export const CAPTURE_DIR = path.join(__dirname, '..', 'captures');

/** Dữ liệu điền form. Không request nào chứa chúng được rời khỏi trình duyệt. */
const PHONES = ['0942222333', '0988222333'];
const PRIVATE = ['Nguyen Van A', '111A@gmail.com', ...PHONES];

/** Giá trị điền form lấy từ màn hình "điền đủ" trong Figma, trừ họ tên vì mẫu "111A Pastuer" bị web báo sai định dạng. */
export function sampleOf(viewport: Viewport) {
  const value = (key: string) => elementsOf('form-filled', viewport).find((e) => e.key === `${key}-value`)!.design!(loadScreen('form-filled', viewport)).text!;
  const sample = {
    selects: { loanAmount: value('loanAmount'), loanPurpose: value('loanPurpose'), collateral: value('collateral'), income: value('income') },
    inputs: { fullName: 'Nguyen Van A', phoneNumber: value('phone'), email: value('email') },
    city: value('permanentAddressCity'),
  };
  const unguarded = Object.values(sample.inputs).filter((v) => !PRIVATE.includes(v));
  if (unguarded.length) throw new Error(`Thêm vào PRIVATE trong src/site.ts trước khi chạy: ${unguarded.join(', ')}`);
  return sample;
}

export type Capture = { url: string; blocked: string[]; genderChecked?: string | null; contentWidth: number; elements: Record<string, Measured | null> };

/** Các context đã khoá bên thứ ba, xem lockdown(). */
const locked = new WeakSet<BrowserContext>();
const ALLOWED_HOST = /(^|\.)vib\.com\.vn$|^fonts\.(googleapis|gstatic)\.com$/;

function carriesPrivateData(url: string) {
  let text = url.replace(/\+/g, ' ');
  for (let i = 0; i < 3; i++) text = text.replace(/(%[0-9a-f]{2})+/gi, (m) => { try { return decodeURIComponent(m); } catch { return m; } });
  text = text.toLowerCase();
  return PRIVATE.some((v) => text.includes(v.toLowerCase().replace(/^0/, '')));
}

const mayPass = (context: BrowserContext, method: string, url: string) => {
  if (/^(data|blob|about):/.test(url)) return true;
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method) || carriesPrivateData(url)) return false;
  return !locked.has(context) || ALLOWED_HOST.test(new URL(url).hostname);
};

/**
 * Gọi ngay trước khi điền form. Từ đó chỉ còn vib.com.vn và font được tải, vì quảng cáo và analytics
 * có thể gửi dữ liệu form ở dạng mã hoá hoặc băm mà carriesPrivateData không nhận ra.
 * Không khoá từ đầu vì thiếu script bên thứ ba thì bố cục trang bị lệch.
 */
export function lockdown(page: Page) {
  locked.add(page.context());
}

type Answer = (body: { otpData?: object }) => object;
const simulated = new WeakMap<BrowserContext, Answer>();
const answered = new WeakSet<Request>();
export const isSimulated = (page: Page) => simulated.has(page.context());

/**
 * Trả lời thay máy chủ nhận hồ sơ của VIB, ngay trong trình duyệt. Gọi lại để đổi câu trả lời.
 * reCAPTCHA cũng được thay bằng mã giả: không có gì được gửi đi nên không máy chủ nào nhận mã này.
 */
export async function simulateServer(page: Page, answer: Answer) {
  const context = page.context();
  const first = !simulated.has(context);
  simulated.set(context, answer);
  const fakeCaptcha = () => {
    const w = window as unknown as { grecaptcha?: { enterprise?: object } };
    if (w.grecaptcha) w.grecaptcha.enterprise = { ready: (run: () => void) => run(), execute: async () => 'test' };
  };
  await page.evaluate(fakeCaptcha);
  if (!first) return;
  page.on('load', () => page.evaluate(fakeCaptcha).catch(() => {}));
  await context.route(/\/lending\/public\/(lead\/add|generate-otpV2)/, (route) => {
    const req = route.request();
    answered.add(req);
    return route.fulfill({ json: simulated.get(context)!(req.postDataJSON() ?? {}) });
  });
}

export const ESCAPED = 'LỌT';

/**
 * Chặn mọi đường có thể gửi dữ liệu đi, ở mọi trang của context. Trả về danh sách bị chặn;
 * request nào vẫn tới được máy chủ thì có tiền tố ESCAPED. Cần `serviceWorkers: 'block'` trong config.
 */
export async function guard(page: Page): Promise<string[]> {
  const log: string[] = [];
  const context = page.context();
  const label = (method: string, url: string) => `${method} ${new URL(url).host}${new URL(url).pathname}`;
  await context.route('**/*', (route) => {
    const req = route.request();
    if (mayPass(context, req.method(), req.url())) return route.continue();
    log.push(label(req.method(), req.url()));
    return route.abort();
  });
  await context.routeWebSocket(/.*/, (ws) => {
    log.push(label('WS', ws.url()));
    return ws.close();
  });
  // Xét lúc request phát đi: request có từ trước khi khoá thì chưa thể mang dữ liệu form.
  const forbidden = new WeakSet<Request>();
  context.on('request', (req) => {
    if (!mayPass(context, req.method(), req.url())) forbidden.add(req);
  });
  context.on('response', (res) => {
    const req = res.request();
    if (forbidden.has(req) && !answered.has(req)) log.push(`${ESCAPED} ${label(req.method(), req.url())}`);
  });
  return log;
}

export async function open(page: Page, url: string) {
  const res = await page.goto(url, { waitUntil: 'load' });
  expect(res?.status(), `${url} phải mở được. 403 nghĩa là web đang chặn trình duyệt này.`).toBeLessThan(400);
  // Chữ tiêu đề do JavaScript của web điền sau khi tải trang, mạng chậm có thể mất hơn 5 giây.
  await expect(page.locator('#title-finish').first(), 'Trang phải hiện đúng màn hình, không phải trang 404').toBeVisible({ timeout: 30_000 });
  await page.evaluate(() => document.fonts.ready);
  const reject = page.locator('.vib-cb__btn--reject');
  const hasBanner = await reject.waitFor({ timeout: 5000 }).then(() => true, () => false);
  if (hasBanner) {
    await reject.click();
    await expect(reject).toBeHidden();
  }
}

export async function measure(page: Page, screen: Screen, viewport: Viewport): Promise<Record<string, Measured | null>> {
  const out: Record<string, Measured | null> = {};
  for (const e of elementsOf(screen, viewport)) {
    const loc = page.locator(e.css).first();
    out[e.key] = (await loc.count()) && (await loc.isVisible()) ? await loc.evaluate(measureInPage, { kind: e.kind, ownText: !!e.ownText }) : null;
  }
  return out;
}

/** Xoá bản đo cũ trước khi chụp, để lượt chụp hỏng không bị so nhầm với dữ liệu lần trước. */
export function clear(screen: Screen, viewport: Viewport) {
  for (const ext of ['png', 'json']) fs.rmSync(path.join(CAPTURE_DIR, `${screen}-${viewport}.${ext}`), { force: true });
}

export function save(screen: Screen, viewport: Viewport, png: Buffer, data: Capture) {
  fs.mkdirSync(CAPTURE_DIR, { recursive: true });
  fs.writeFileSync(path.join(CAPTURE_DIR, `${screen}-${viewport}.png`), png);
  fs.writeFileSync(path.join(CAPTURE_DIR, `${screen}-${viewport}.json`), JSON.stringify(data, null, 2));
}

export const loadCapture = (screen: Screen, viewport: Viewport): Capture =>
  JSON.parse(fs.readFileSync(path.join(CAPTURE_DIR, `${screen}-${viewport}.json`), 'utf8'));

/** Chạy trong trình duyệt. Không tham chiếu được biến bên ngoài. */
function measureInPage(el: globalThis.Element, opt: { kind: 'text' | 'box'; ownText: boolean }): Measured {
  const style = getComputedStyle(el);
  let opacity = 1;
  for (let e: globalThis.Element | null = el; e; e = e.parentElement) opacity *= parseFloat(getComputedStyle(e).opacity);
  // Màu nhìn thấy được sau khi trộn độ mờ với nền trắng.
  const visible = (color: string) => {
    const [r, g, b, a = 1] = (color.match(/[\d.]+/g) ?? []).map(Number);
    if (a === 0) return undefined;
    return `rgb(${[r, g, b].map((v) => Math.round(v * a * opacity + 255 * (1 - a * opacity))).join(', ')})`;
  };
  const rect = el.getBoundingClientRect();
  const toBox = (r: { left: number; top: number; right: number; bottom: number }) => ({
    x: r.left + scrollX, y: r.top + scrollY, w: r.right - r.left, h: r.bottom - r.top,
  });
  const lineWidth = parseFloat(style.borderBottomWidth) || parseFloat(style.borderTopWidth);

  if (opt.kind === 'box') {
    return {
      box: toBox(rect),
      background: visible(style.backgroundColor),
      radius: parseFloat(style.borderTopLeftRadius),
      lineWidth,
      lineColor: visible(parseFloat(style.borderBottomWidth) ? style.borderBottomColor : style.borderTopColor),
    };
  }

  const typographyOf = (e: globalThis.Element) => {
    const s = getComputedStyle(e);
    return { fontFamily: s.fontFamily.split(',')[0].replace(/["']/g, ''), fontSize: parseFloat(s.fontSize), color: visible(s.color) };
  };
  if (el instanceof HTMLInputElement) {
    const lh = parseFloat(style.lineHeight);
    const typography = typographyOf(el);
    const glyph = typography.fontSize * 1.21;
    const top = rect.top + parseFloat(style.borderTopWidth) + parseFloat(style.paddingTop);
    const bottom = rect.bottom - parseFloat(style.borderBottomWidth) - parseFloat(style.paddingBottom);
    const mid = (top + bottom) / 2;
    return { ...typography, weights: [Number(style.fontWeight)], text: el.value, lineHeight: lh, lines: 1, box: toBox({ left: rect.left + parseFloat(style.paddingLeft), right: rect.right, top: mid - glyph / 2, bottom: mid + glyph / 2 }) };
  }

  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  const rects: DOMRect[] = [];
  const weights = new Set<number>();
  let first: globalThis.Element | undefined;
  let text = '';
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (n.nodeName === 'BR') text += ' ';
    if (n.nodeType !== Node.TEXT_NODE) continue;
    const parent = n.parentElement!;
    if (opt.ownText && parent.closest('div') !== el) continue;
    if (!n.textContent!.trim()) {
      text += ' ';
      continue;
    }
    const range = document.createRange();
    range.selectNodeContents(n);
    const shown = Array.from(range.getClientRects()).filter((r) => r.width > 0);
    if (!shown.length) continue;
    text += n.textContent;
    rects.push(...shown);
    weights.add(Number(getComputedStyle(parent).fontWeight));
    first ??= parent;
  }
  const top = Math.min(...rects.map((r) => r.top));
  const bottom = Math.max(...rects.map((r) => r.bottom));
  const glyph = rects[0]?.height ?? 0;
  const lineHeight = parseFloat(style.lineHeight) || glyph;
  return {
    ...typographyOf(first ?? el),
    weights: [...weights].sort(),
    text,
    lineHeight,
    lines: Math.max(1, Math.round((bottom - top - glyph) / lineHeight) + 1),
    box: toBox({ left: Math.min(...rects.map((r) => r.left)), right: Math.max(...rects.map((r) => r.right)), top, bottom }),
  };
}

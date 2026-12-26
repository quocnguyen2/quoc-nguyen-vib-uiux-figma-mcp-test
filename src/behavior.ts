import path from 'node:path';
import { expect, Locator, Page } from '@playwright/test';
import { FIELDS } from './catalog';
import { hex } from './compare';
import { Viewport } from './figma';
import { FORM, group, openList, options, pick, submitEmpty } from './form-actions';
import { CAPTURE_DIR, ESCAPED, guard, lockdown, measure, open, sampleOf, URLS, VIEWPORTS } from './site';

/** Trả về danh sách điểm sai so với design. Rỗng là đạt. `skip` là không đủ căn cứ để kết luận. */
export type Result = string[] | { skip: string };
export type BehaviorKey =
  | 'branch-locked' | 'branch-unlocks' | 'branch-per-city'
  | 'hover-loan' | 'hover-city' | 'tap-loan' | 'tap-city'
  | 'empty-submit' | 'errors-clear' | 'label-floats' | 'gender-exclusive';
type Case = { key: BehaviorKey; title: string; viewports?: Viewport[]; shot?: 'form' | 'screen'; run: (page: Page, viewport: Viewport) => Promise<Result> };
export type Outcome = { problems: string[]; shot?: string; skip?: string };

const REQUIRED = FIELDS.filter((f) => f.required);
const errorOf = (page: Page, id: string) => page.locator(`#${id}-error`);

const branches = (page: Page) =>
  page.locator('#branch option').evaluateAll((all) => all.filter((o) => (o as HTMLOptionElement).value && o.textContent!.trim()).map((o) => o.textContent!.trim()));

/** Màu chữ và màu nền nhìn thấy của một dòng trong danh sách. */
const lookOf = async (option: Locator) => (await option.evaluate((li) => {
    const text = li.querySelector('.text') ?? li;
    let background = 'trong suốt';
    for (let e: Element | null = text; e; e = e === li ? null : e.parentElement) {
      const color = getComputedStyle(e).backgroundColor;
      if (!/, 0\)$/.test(color)) { background = color; break; }
    }
    return `chữ ${getComputedStyle(text).color}, nền ${background}`;
  })).replace(/rgba?\([^)]+\)/g, (c) => hex(c)!);

async function lookOnHover(page: Page, id: string) {
  await openList(page, id);
  await page.mouse.move(0, 0);
  await page.waitForTimeout(400);
  const option = options(page, id).nth(2);
  const before = await lookOf(option);
  await option.hover();
  await page.waitForTimeout(400); // chờ hiệu ứng chuyển màu
  return { before, after: await lookOf(option) };
}

async function colorOnTap(page: Page, id: string): Promise<Result> {
  // Con trỏ chuột thật của máy nằm trên cửa sổ Chrome có thể chen vào và làm mất trạng thái của dòng vừa chạm, nên thử lại.
  for (let attempt = 0; attempt < 3; attempt++) {
    await openList(page, id);
    const option = options(page, id).nth(2);
    await option.scrollIntoViewIfNeeded();
    await page.waitForTimeout(1000); // chờ trang cuộn xong, nếu không sẽ chạm lệch dòng
    const before = await lookOf(option);
    // Giữ lại cú click để danh sách không đóng: đo được màu của dòng vừa chạm mà form vẫn trống.
    await page.evaluate(() => addEventListener('click', (e) => { e.preventDefault(); e.stopImmediatePropagation(); }, { capture: true, once: true }));
    const box = (await option.boundingBox())!;
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForTimeout(400);
    const after = await lookOf(option);
    if (after !== before) {
      await option.evaluate((li) => { li.style.outline = '2px solid #e11d48'; li.style.outlineOffset = '-2px'; }); // khoanh đỏ cho ảnh dẫn chứng
      return [`Màu khi chạm: Figma giữ nguyên ${before} | Web đổi thành ${after}`];
    }
    // Màu không đổi chỉ có nghĩa khi trình duyệt vẫn đang đặt :hover lên dòng này.
    if (await option.evaluate((li) => li.matches(':hover'))) return [];
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
  }
  return { skip: 'Trình duyệt không giả lập được thao tác chạm ở danh sách này, cần kiểm tra trên điện thoại thật' };
}

/** Các case chạy lần lượt trên cùng một trang, nên thứ tự ở đây có ý nghĩa: case sau dùng trạng thái của case trước. */
export const CASES: Case[] = [
  {
    key: 'branch-locked',
    title: 'Chưa chọn tỉnh thì chưa chọn được chi nhánh',
    run: async (page) => ((await page.locator('#branch').isDisabled()) ? [] : ['Ô chi nhánh: Figma khoá | Web cho chọn']),
  },
  {
    key: 'hover-loan',
    title: 'Rê chuột vào danh sách "Số tiền cần vay" thì dòng đổi màu',
    viewports: ['desktop'],
    shot: 'screen',
    run: async (page) => {
      const { before, after } = await lookOnHover(page, 'loanAmount');
      return before === after ? [`Màu khi rê chuột: Figma đổi màu | Web giữ nguyên ${after}`] : [];
    },
  },
  {
    key: 'hover-city',
    title: 'Rê chuột vào danh sách "Tỉnh/TP sinh sống" thì dòng đổi màu',
    viewports: ['desktop'],
    shot: 'screen',
    run: async (page) => {
      const loan = await lookOnHover(page, 'loanAmount');
      await page.keyboard.press('Escape');
      const city = await lookOnHover(page, 'permanentAddressCity');
      return [
        ...(city.before === city.after ? [`Màu khi rê chuột: Figma đổi màu | Web giữ nguyên ${city.after}`] : []),
        ...(city.after !== loan.after ? [`Màu khi rê chuột: Figma giống "Số tiền cần vay" (${loan.after}) | Web ${city.after}`] : []),
      ];
    },
  },
  {
    key: 'tap-loan',
    title: 'Chạm vào danh sách "Số tiền cần vay" thì dòng không đổi màu',
    viewports: ['mobile'],
    shot: 'screen',
    run: (page) => colorOnTap(page, 'loanAmount'),
  },
  {
    key: 'tap-city',
    title: 'Chạm vào danh sách "Tỉnh/TP sinh sống" thì dòng không đổi màu',
    viewports: ['mobile'],
    shot: 'screen',
    run: (page) => colorOnTap(page, 'permanentAddressCity'),
  },
  {
    key: 'empty-submit',
    title: 'Bấm Gửi khi form trống thì mọi ô bắt buộc đều báo lỗi',
    run: async (page) => {
      await submitEmpty(page);
      await errorOf(page, 'fullName').waitFor({ timeout: 5000 }).catch(() => {});
      await page.waitForTimeout(500);
      const out: string[] = [];
      for (const f of REQUIRED) if (!(await errorOf(page, f.id).isVisible())) out.push(`${f.name}: Figma báo lỗi | Web không báo`);
      if (await errorOf(page, 'branch').isVisible()) out.push(`Chi nhánh tư vấn: Figma không báo lỗi | Web báo "${await errorOf(page, 'branch').innerText()}"`);
      return out;
    },
  },
  {
    key: 'errors-clear',
    title: 'Điền đúng thì thông báo lỗi biến mất',
    run: async (page, viewport) => {
      const sample = sampleOf(viewport);
      const out: string[] = [];
      const check = async (id: string, act: () => Promise<void>) => {
        const name = FIELDS.find((f) => f.id === id)!.name;
        // Không có lỗi từ trước thì "lỗi biến mất" không chứng minh được gì.
        if (!(await errorOf(page, id).isVisible())) out.push(`${name}: không có lỗi để kiểm tra trước khi điền`);
        await act();
        await errorOf(page, id).waitFor({ state: 'hidden', timeout: 3000 }).catch(() => {});
        if (await errorOf(page, id).isVisible()) out.push(`${name}: Figma hết lỗi | Web vẫn báo "${await errorOf(page, id).innerText()}"`);
      };
      for (const [id, value] of Object.entries(sample.selects)) await check(id, () => pick(page, id, value));
      for (const [name, value] of Object.entries(sample.inputs)) {
        await check(name === 'phoneNumber' ? 'phone' : name, async () => {
          await page.locator(`input[name=${name}]`).fill(value);
          await page.locator(`input[name=${name}]`).blur();
        });
      }
      await check('permanentAddressCity', () => pick(page, 'permanentAddressCity', sample.city));
      return out;
    },
  },
  {
    key: 'label-floats',
    title: 'Điền xong thì tên ô nằm phía trên giá trị',
    run: async (page, viewport) => {
      await page.waitForTimeout(500); // chờ hiệu ứng nhãn nổi
      const web = await measure(page, 'form-filled', viewport);
      return REQUIRED.flatMap((f) => {
        const label = web[`${f.id}-label`], value = web[`${f.id}-value`];
        if (!label || !value?.text?.trim()) return [`${f.name}: không thấy nhãn hoặc giá trị`];
        const gap = value.box.y - (label.box.y + label.box.h);
        return gap >= 0 ? [] : [`${f.name}: Figma nhãn nằm trên giá trị | Web nhãn đè lên giá trị ${Math.round(-gap)}px`];
      });
    },
  },
  {
    key: 'branch-unlocks',
    title: 'Chọn tỉnh xong thì chọn được chi nhánh',
    run: async (page) => {
      await expect(page.locator('#branch')).toBeEnabled({ timeout: 10000 }).catch(() => {});
      return (await page.locator('#branch').isEnabled()) ? [] : ['Ô chi nhánh: Figma cho chọn | Web vẫn khoá'];
    },
  },
  {
    key: 'branch-per-city',
    title: 'Tỉnh nào cũng có ít nhất một chi nhánh (thử 3 tỉnh)',
    run: async (page) => {
      await openList(page, 'permanentAddressCity');
      const all = (await options(page, 'permanentAddressCity').allInnerTexts()).map((t) => t.trim());
      const current = (await group(page, 'permanentAddressCity').locator('.filter-option').innerText()).trim();
      const others = all.filter((c) => c && c !== current);
      const out: string[] = [];
      for (const city of [others[0], others[Math.floor(others.length / 2)], others[others.length - 1]]) {
        const previous = (await branches(page)).join('|');
        await pick(page, 'permanentAddressCity', city);
        // Phải khác danh sách của tỉnh trước, nếu không sẽ đếm nhầm chi nhánh cũ.
        const fresh = async () => { const now = await branches(page); return now.length > 0 && now.join('|') !== previous; };
        await expect.poll(fresh, { timeout: 10000 }).toBe(true).catch(() => {});
        const now = await branches(page);
        if (!now.length) out.push(`${city}: Figma có ít nhất 1 chi nhánh | Web không có chi nhánh`);
        else if (now.join('|') === previous) out.push(`${city}: Web vẫn hiện chi nhánh của tỉnh chọn trước đó`);
        else if (!(await page.locator('#branch').isEnabled())) out.push(`${city}: Figma cho chọn chi nhánh | Web khoá ô chi nhánh`);
      }
      return out;
    },
  },
  {
    key: 'gender-exclusive',
    title: 'Chỉ chọn được một giới tính, Nam hoặc Nữ',
    run: async (page) => {
      const out: string[] = [];
      for (const [i, name] of [[2, 'Nữ'], [1, 'Nam']] as const) {
        // Web phủ nút radio trong suốt lên chữ, nên bấm vào đúng toạ độ của chữ như người dùng.
        await page.locator(`#gender-radio-${i} ~ label`).first().click({ force: true });
        const checked = await page.locator('input[name=gender]:checked').evaluateAll((all) => all.map((e) => e.id));
        if (checked.join() !== `gender-radio-${i}`) out.push(`Bấm "${name}": Figma chỉ chọn gender-radio-${i} | Web chọn ${checked.join(', ') || 'không nút nào'}`);
      }
      return out;
    },
  },
];

/** Đi hết các case trên một lần mở trang, vì đây là web thật nên cần giữ số lượt tải thấp. */
export async function walk(page: Page, viewport: Viewport): Promise<Record<string, Outcome>> {
  const requests = await guard(page);
  page.setDefaultTimeout(10_000);
  page.setDefaultNavigationTimeout(60_000);
  await open(page, URLS.form);
  await expect(page.locator('#loanAmount')).toBeAttached();
  lockdown(page); // trước khi chọn hay điền bất cứ trường nào
  const outcomes: Record<string, Outcome> = {};
  const overflow: Outcome = { problems: [] };
  const width = VIEWPORTS[viewport].width;

  for (const c of CASES) {
    if (c.viewports && !c.viewports.includes(viewport)) continue;
    const result = await c.run(page, viewport).catch((e: Error) => [`Không thao tác được: ${e.message.replace(/\x1B\[\d+m/g, '').split('\n').slice(0, 3).join(' ')}`]);
    const outcome: Outcome = Array.isArray(result) ? { problems: result } : { problems: [], skip: result.skip };
    if (outcome.problems.length) {
      outcome.shot = path.join(CAPTURE_DIR, `behavior-${viewport}-${c.key}.png`);
      await (c.shot === 'screen' ? page : page.locator(FORM)).screenshot({ path: outcome.shot });
    }
    outcomes[c.key] = outcome;
    await page.keyboard.press('Escape');

    const content = await page.evaluate(() => document.scrollingElement!.scrollWidth);
    if (content > width) {
      overflow.problems.push(`Sau bước "${c.title}": Figma rộng ${width}px | Web rộng ${content}px`);
      overflow.shot ??= path.join(CAPTURE_DIR, `behavior-${viewport}-overflow.png`);
      await page.screenshot({ path: overflow.shot, fullPage: true });
    }
  }
  outcomes.overflow = overflow;
  outcomes.escaped = { problems: requests.filter((r) => r.startsWith(ESCAPED)) };
  return outcomes;
}

import fs from 'node:fs';
import path from 'node:path';
import { test, TestInfo } from '@playwright/test';
import { BehaviorKey, CASES, Outcome } from './behavior';
import { Element, elementsOf, STATES } from './catalog';
import { Category, compare, covers, Diff, LEFT_GAP } from './compare';
import { comparePictures, flatAreas, sideBySide } from './evidence';
import type { RejectKey, SubmitKey } from './submit-flow';
import { Box, loadScreen, MODALS, Screen, union, Viewport } from './figma';
import { Capture, CAPTURE_DIR, loadCapture, VIEWPORTS } from './site';

/** Ảnh giống nhau lệch khoảng 0.01, icon bị mất lệch từ 0.21. */
const IMAGE_LIMIT = 0.1;

/** Một phần tử khác thiết kế, kèm tên ảnh dẫn chứng. */
export type Finding = { element: string; state: string; viewport: Viewport; note?: string; image?: string; diffs: Diff[]; /** Kết quả thao tác, không phải so với bản vẽ. */ action?: boolean };
/** Tên và thân test, dùng như `test(...check)`. File spec tự gọi `test` để report chỉ đúng dòng trong file đó. */
type Check = [title: string, run: (fixtures: {}, info: TestInfo) => Promise<void>];

export const BOTH = ['desktop', 'mobile'] as const;
/** Tên attachment bắt đầu bằng gạch dưới thì report Playwright không hiện, chỉ customer-report.ts đọc. */
export const FINDINGS = '_khac-biet';

/** Không dùng dấu chấm: Playwright coi phần sau dấu chấm là đuôi file, và `npm run report` không mở được đuôi có dấu tiếng Việt. */
const imageName = (n: number, name: string) => `Ảnh ${n}: ${name.replaceAll('.', '')}`;

export const NONE = 'không có';
export const listOrNone = (list: string[]) => list.join(', ') || NONE;

type OutcomeKey = BehaviorKey | SubmitKey | RejectKey | 'overflow' | 'escaped';
/** Kết quả thao tác đã ghi: `behavior` trên form, `otp-flow` và `popup-flow` sau khi bấm Gửi, `reject-flow` khi không đủ điều kiện. */
type OutcomeFile = 'behavior' | 'otp-flow' | 'popup-flow' | 'reject-flow';
export const outcomeOf = (viewport: Viewport, key: OutcomeKey, file: OutcomeFile = 'behavior'): Outcome =>
  JSON.parse(fs.readFileSync(path.join(CAPTURE_DIR, `${file}-${viewport}.json`), 'utf8'))[key];

/** Các kiểm tra cho một màn hình đã đo. Tên test là một câu ai cũng đọc được, cuối câu là thiết bị. */
export function checks(screen: Screen, viewport: Viewport) {
  const where = { state: STATES[screen], viewport };
  const named = (title: string) => `${title} (${viewport})`;

  const outcome = (key: OutcomeKey, title: string, file?: OutcomeFile): Check => [named(title), async ({}, info) => {
    skipIfHidden(screen, viewport, file);
    const { problems, shot, skip } = outcomeOf(viewport, key, file);
    test.skip(!!skip, skip);
    const image = imageName(1, 'Web lúc thao tác');
    if (shot) await info.attach(image, { path: shot, contentType: 'image/png' });
    if (!problems.length) return;
    const diffs = problems.map((p): Diff => {
      const [, property = 'Kết quả', figma = title, web = p] = p.match(/^(.+?): Figma (.+) \| Web (.+)$/) ?? [];
      return { category: 'LAYOUT', property, figma, web };
    });
    await fail(info, [{ ...where, element: title, image: shot && image, diffs, action: true }]);
  }];

  /** So một giá trị đã đo với kỳ vọng. Có `keys` thì ảnh dẫn chứng đặt vùng chứa các phần tử đó cạnh bản thiết kế. */
  const value = (title: string, property: string, expected: string, actual: (c: Capture) => string, ...keys: string[]): Check => [named(title), async ({}, info) => {
    skipIfHidden(screen, viewport);
    const web = actual(loadCapture(screen, viewport));
    if (web === expected) return;
    const shown = elementsOf(screen, viewport).filter((x) => keys.includes(x.key));
    const image = imageName(1, shown.length ? shown[0].name : 'Toàn trang web');
    const area = (side: 0 | 1) => union(shown.map((e) => boxesOf(screen, viewport, e)[side]).filter((b) => !!b));
    const body = shown.length ? await sideBySide(screen, viewport, `${shown[0].name} (${where.state}, ${viewport})`, area(0), area(1)) : fs.readFileSync(path.join(CAPTURE_DIR, `${screen}-${viewport}.png`));
    await info.attach(image, { body, contentType: 'image/png' });
    await fail(info, [{ ...where, element: title.replace(`: ${where.state}`, ''), image, diffs: [{ category: 'LAYOUT', property, figma: expected, web }], action: true }]);
  }];

  return {
    value,
    looksLikeDesign: (): Check => [named(`Giao diện giống thiết kế: ${where.state}`), async ({}, info) => compareScreen(info, screen, viewport, ['STYLE', 'LAYOUT'])],
    readsLikeDesign: (): Check => [named(`Nội dung chữ giống thiết kế: ${where.state}`), async ({}, info) => compareScreen(info, screen, viewport, ['TEXT'])],
    order: (title: string, keys: string[]): Check => [named(title), async ({}, info) => compareOrder(info, screen, viewport, title, keys)],
    /** Kết quả của một thao tác trong behavior.ts. */
    behavior: (key: BehaviorKey): Check => outcome(key, CASES.find((c) => c.key === key)!.title),
    /** Kết quả thao tác trên màn hình OTP và popup, hiện ra nhờ máy chủ giả lập. */
    onModal: (key: SubmitKey, title: string): Check => outcome(key, title, screen === 'otp' ? 'otp-flow' : 'popup-flow'),
    /** Trình duyệt tự chuyển sang trang từ chối, không hỏi máy chủ. */
    rejects: (key: RejectKey, title: string): Check => outcome(key, title, 'reject-flow'),
    noOverflowInUse: (): Check => outcome('overflow', 'Trang không bị cuộn ngang khi đang điền form'),
    noOverflow: (): Check => value(`Trang không bị cuộn ngang: ${where.state}`, 'Chiều rộng nội dung', 'vừa màn hình', ({ contentWidth }) =>
      contentWidth <= VIEWPORTS[viewport].width ? 'vừa màn hình' : `${contentWidth}px, rộng hơn màn hình ${VIEWPORTS[viewport].width}px`),
  };
}

/** Cho test FAIL với nội dung đọc được ngay: từng điểm khác nhau, thiết kế, web và ảnh dẫn chứng. */
async function fail(info: TestInfo, findings: Finding[]): Promise<never> {
  await info.attach(FINDINGS, { body: JSON.stringify(findings), contentType: 'application/json' });
  const points = findings.flatMap((f) => f.diffs.map((d) => ({ f, d })));
  const message = [
    `${points.length} điểm khác thiết kế`,
    ...points.map(({ f, d }, i) => [
      `${i + 1}. ${f.element}. ${d.property}`,
      `   Thiết kế: ${d.figma}`,
      `   Web:      ${d.web}`,
      ...(f.note ? [`   Ghi chú:  ${f.note}`] : []),
      ...(f.image ? [`   Xem:      ${f.image.split(':')[0]}`] : []),
    ].join('\n')),
  ].join('\n\n');
  const error = new Error(message);
  error.stack = message; // không in đường dẫn mã nguồn vào report
  throw error;
}

/** Màn hình OTP hoặc popup không hiện lên được thì không có gì để so. Riêng test đóng popup vẫn FAIL để không bỏ sót lỗi này. */
function skipIfHidden(screen: Screen, viewport: Viewport, file?: OutcomeFile) {
  if (!MODALS.includes(screen) || file === 'popup-flow') return;
  test.skip(!fs.existsSync(path.join(CAPTURE_DIR, `${screen}-${viewport}.json`)), `Không hiện lên được: ${STATES[screen]}`);
}

/** So cả màn hình với Figma. Mỗi thành phần (header, banner, từng trường...) là một bước trong test. */
async function compareScreen(info: TestInfo, screen: Screen, viewport: Viewport, categories: Category[]) {
  skipIfHidden(screen, viewport);
  const parts = new Map<string, Element[]>();
  for (const e of elementsOf(screen, viewport).filter((x) => covers(x, categories))) {
    const name = e.part?.name ?? e.name;
    parts.set(name, [...(parts.get(name) ?? []), e]);
  }
  const findings: Finding[] = [];
  for (const [name, elements] of parts) {
    const found: { e: Element; diffs: Diff[] }[] = [];
    for (const e of elements) {
      const diffs = await compareElement(screen, viewport, e, categories);
      if (diffs.length) found.push({ e, diffs });
    }
    const points = found.reduce((n, f) => n + f.diffs.length, 0);
    await test.step(`${name}: ${points ? `${points} điểm khác` : 'giống thiết kế'}`, async () => {
      for (const { e, diffs } of found) {
        const image = imageName(findings.length + 1, e.name);
        const rulers = { above: diffs.find((d) => d.reach)?.reach, left: diffs.some((d) => d.property === LEFT_GAP) };
        const png = await sideBySide(screen, viewport, `${e.name} (${STATES[screen]}, ${viewport})`, ...(await evidenceBoxes(screen, viewport, e)), rulers);
        await info.attach(image, { body: png, contentType: 'image/png' });
        findings.push({ element: e.name, state: STATES[screen], viewport, note: e.note, image, diffs });
      }
    });
  }
  if (findings.length) await fail(info, findings);
}

const boxesOf = (screen: Screen, viewport: Viewport, e: Element): [figma: Box | undefined, web: Box | undefined] =>
  [e.design?.(loadScreen(screen, viewport)).box, loadCapture(screen, viewport).elements[e.key]?.box];

/** Nền trang chỉ cần một vùng nhỏ làm bằng chứng, không phải cả trang. */
async function evidenceBoxes(screen: Screen, viewport: Viewport, e: Element) {
  const boxes = boxesOf(screen, viewport, e);
  if (e.key !== 'page') return boxes;
  const areas = await flatAreas(screen, viewport, e.design!(loadScreen(screen, viewport)).background, loadCapture(screen, viewport).elements[e.key]?.background);
  return areas[0] && areas[1] ? areas : boxes;
}

async function compareElement(screen: Screen, viewport: Viewport, e: Element, categories: Category[]): Promise<Diff[]> {
  const diffs = compare(screen, viewport, e, categories, loadCapture(screen, viewport));
  const [figma, web] = boxesOf(screen, viewport, e);
  if (!categories.includes('STYLE') || !e.checks.includes('image') || !web || !figma) return diffs;
  const p = await comparePictures(screen, viewport, figma, web);
  const size = ({ w, h }: { w: number; h: number }) => `${w} x ${h}px`;
  if (p.distance > IMAGE_LIMIT) diffs.push({ category: 'STYLE', property: 'Hình ảnh', figma: `hình ${size(p.figma)}`, web: `hình khác, ${size(p.web)}` });
  else if (Math.max(Math.abs(p.figma.w - p.web.w), Math.abs(p.figma.h - p.web.h)) > 2) diffs.push({ category: 'STYLE', property: 'Kích thước hình', figma: size(p.figma), web: size(p.web) });
  return diffs;
}

/** So thứ tự từ trên xuống, trái sang phải. Phần tử thiếu trên web đã do test giao diện hoặc nội dung chữ báo. */
async function compareOrder(info: TestInfo, screen: Screen, viewport: Viewport, title: string, keys: string[]) {
  const capture = loadCapture(screen, viewport);
  const elements = elementsOf(screen, viewport).filter((e) => keys.includes(e.key) && capture.elements[e.key]);
  const read = (boxOf: (e: Element) => Box) =>
    [...elements].sort((a, b) => Math.round(boxOf(a).y - boxOf(b).y) || boxOf(a).x - boxOf(b).x);
  const figmaBox = (e: Element) => e.design!(loadScreen(screen, viewport)).box;
  const webBox = (e: Element) => capture.elements[e.key]!.box;
  const figma = read(figmaBox), web = read(webBox);
  const moved = elements.filter((e) => figma.indexOf(e) !== web.indexOf(e));
  if (!moved.length) return;
  const image = imageName(1, 'Các phần tử sai thứ tự');
  await info.attach(image, { body: await sideBySide(screen, viewport, `Thứ tự (${STATES[screen]}, ${viewport})`, union(moved.map(figmaBox)), union(moved.map(webBox))), contentType: 'image/png' });
  const names = (list: Element[]) => list.filter((e) => moved.includes(e)).map((e) => e.name).join(' rồi ');
  await fail(info, [{ element: title, state: STATES[screen], viewport, image, diffs: [{ category: 'LAYOUT', property: 'Thứ tự', figma: names(figma), web: names(web) }] }]);
}

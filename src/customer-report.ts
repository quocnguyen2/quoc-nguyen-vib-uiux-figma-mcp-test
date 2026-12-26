import fs from 'node:fs';
import path from 'node:path';
import type { FullResult, Reporter, TestCase, TestResult } from '@playwright/test/reporter';
import sharp from 'sharp';
import type { Diff } from './compare';
import { RANDOM_CARD, SUITES } from './catalog';
import { Finding, FINDINGS } from './checks';

const OUT = path.join(__dirname, '..', 'reports', 'bao-cao.html');
const KINDS: Record<string, string> = {
  UI: 'Giao diện',
  UX: 'Trải nghiệm khi dùng',
  Validation: 'Nội dung chữ và thông báo lỗi',
  Workflow: 'Các bước đăng ký',
};
type Level = 'now' | 'should' | 'confirm' | 'minor' | 'random';
/** Một lần gặp lỗi: ở phần tử nào, trạng thái nào, thiết bị nào, và ảnh dẫn chứng của đúng chỗ đó. */
type Hit = { suite: string; kind: string; element: string; state: string; viewport: string; image?: number };
/** Một dòng trong báo cáo. Những chỗ sai y hệt nhau được gộp vào cùng một dòng, dù ở màn hình nào. */
type Issue = { level: Level; action?: boolean; note?: string; property: string; figma: string; web: string; hits: Hit[] };
const LEVELS: Record<Exclude<Level, 'random'>, string> = { now: 'sửa ngay', should: 'nên sửa', confirm: 'cần xác nhận', minor: 'nhỏ' };

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const plain = (s: string) => s.replace(/\u001b\[[0-9;]*m/g, '');
const digits = (s: string) => s.replace(/\D/g, '');
const lettersOnly = (s: string) => s.toLowerCase().replace(/[^\p{L}\d]/gu, '');
/** Ba thẻ gợi ý thường sai giống nhau, bỏ số thẻ ở khoảng cách để gộp được vào một dòng. */
const sameCard = (s: string) => (s.startsWith('cách ') ? s.replace(/thẻ gợi ý \d/i, 'thẻ gợi ý') : s);

/** Ghi chú chỉ nói về nội dung, không liên quan tới lỗi màu hay khoảng cách. */
const aboutContent = (d: Diff) => ['Nội dung chữ', 'Thiếu nội dung', 'Thừa nội dung'].includes(d.property);

function levelOf(d: Diff, { note, action }: Finding): Level {
  if (action || d.property === 'Thứ tự') return 'should';
  if (!aboutContent(d)) return 'minor';
  if (note === RANDOM_CARD) return 'random';
  if (d.property === 'Nội dung chữ' && lettersOnly(d.figma) === lettersOnly(d.web)) return 'minor';
  if (note?.startsWith('Cần design xác nhận')) return 'confirm';
  if (d.property === 'Thiếu nội dung') return 'now';
  return d.property === 'Nội dung chữ' && digits(d.figma) !== digits(d.web) ? 'now' : 'should';
}

/** Ghi reports/bao-cao.html: một file duy nhất, ảnh nằm sẵn bên trong nên gửi đi hay chạy lại test cũng không mất ảnh. */
export default class CustomerReport implements Reporter {
  private issues = new Map<string, Issue>();
  private passed: { suite: string; title: string }[] = [];
  private untested: { suite: string; title: string; reason: string }[] = [];
  private broken: string[] = [];
  private images: Buffer[] = [];

  onTestEnd(test: TestCase, result: TestResult) {
    const [, project, , suite, kind] = test.titlePath();
    const reason = plain(result.error?.message ?? result.status).split('\n').filter(Boolean).slice(0, 2).join(' ');
    if (project.endsWith(':setup')) {
      if (result.status !== 'passed' && result.retry === test.retries) this.broken.push(`${suite}: ${reason}`);
      return;
    }
    if (result.status === 'passed') {
      this.passed.push({ suite, title: test.title });
      return;
    }
    if (result.status === 'skipped') {
      const why = test.annotations.concat(result.annotations).find((a) => a.description);
      this.untested.push({ suite, title: test.title, reason: why?.description ?? '' });
      return;
    }
    const raw = result.attachments.find((a) => a.name === FINDINGS)?.body;
    if (!raw) {
      this.broken.push(`${suite}, ${test.title}: ${reason}`);
      return;
    }
    for (const f of JSON.parse(raw.toString()) as Finding[]) {
      const a = f.image && result.attachments.find((x) => x.name === f.image);
      const image = a ? this.images.push(a.body ?? fs.readFileSync(a.path!)) - 1 : undefined;
      for (const d of f.diffs) {
        const issue = { level: levelOf(d, f), action: f.action, note: aboutContent(d) ? f.note : undefined, property: d.property, figma: sameCard(d.figma), web: sameCard(d.web) };
        const key = JSON.stringify(issue);
        const hits = this.issues.get(key)?.hits ?? [];
        // Nội dung bị thiếu thì cả test giao diện lẫn test nội dung chữ đều báo, nhưng chỉ là một lỗi.
        if (!hits.some((h) => h.element === f.element && h.state === f.state && h.viewport === f.viewport)) {
          hits.push({ suite, kind, element: f.element, state: f.state, viewport: f.viewport, image });
        }
        this.issues.set(key, { ...issue, hits });
      }
    }
  }

  async onEnd(_: FullResult) {
    if (!this.passed.length && !this.issues.size && !this.broken.length && !this.untested.length) return;
    const pictures = await Promise.all(this.images.map(async (b) => (await sharp(b).webp({ quality: 82 }).toBuffer()).toString('base64')));
    const issues = [...this.issues.values()];
    const inSuite = (s: string) => issues.map((i) => ({ ...i, hits: i.hits.filter((h) => h.suite === s), others: i.hits.filter((h) => h.suite !== s) })).filter((i) => i.hits.length);
    const count = (level: Level) => issues.filter((i) => i.level === level).length;
    const tested = Object.values(SUITES).filter((s) => inSuite(s).length || this.passed.some((p) => p.suite === s));
    const pending = Object.values(SUITES).filter((s) => !tested.includes(s) && this.untested.some((u) => u.suite === s));
    const named = (list: string[]) => list.map((s) => esc(s.replace(/^\d+\. /, '').replace(/^./, (c) => c.toLowerCase()))).join(' và ');
    const now = issues.filter((i) => i.level === 'now');

    const body = `
<header>
  <h1>Form vay mua nhà VIB: web so với thiết kế</h1>
  <p class="muted">Kiểm tra lúc ${new Date().toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' })}, trên desktop (1440px) và mobile (375px)</p>
  <p class="verdict">${now.length ? `Có <b class="now">${now.length} lỗi cần sửa ngay</b>` : 'Không có lỗi cần sửa ngay'}, <b class="should">${count('should')} lỗi nên sửa</b> và <b class="confirm">${count('confirm')} điểm cần design xác nhận</b>.</p>
  <p>Ngoài ra có ${count('minor')} khác biệt nhỏ về màu, cỡ chữ, khoảng cách, hình ảnh, dấu câu.${pending.length ? ` Chưa kiểm tra được ${named(pending)}.` : ''}</p>
</header>
${this.broken.length ? `<section class="alert"><h2>Có phần chưa kiểm tra xong</h2><ul>${this.broken.map((b) => `<li>${esc(b)}</li>`).join('')}</ul></section>` : ''}
<p class="legend">Cách xem ảnh: thiết kế ở bên trái hoặc phía trên, web ở bên phải hoặc phía dưới. Khung đỏ là chỗ khác nhau, thước xanh là khoảng cách. Bấm vào ảnh để phóng to.</p>
${now.length ? `<section><h2>Cần sửa ngay</h2>${now.map((i) => card(i, true)).join('')}</section>` : ''}
<section>
  <h2>Kết quả từng màn hình</h2>
  <p class="muted">Bấm vào màn hình để xem chi tiết. Lỗi có ở nhiều màn hình được hiện ở từng màn hình, nhưng tổng ở đầu trang chỉ tính một lần.</p>
  ${[...tested, ...pending].sort().map((s) => (tested.includes(s) ? this.suite(s, inSuite(s)) : this.pending(s))).join('')}
</section>
<footer class="muted">
  <p>Cần sửa ngay: sai con số hoặc thiếu nội dung. Nên sửa: chữ khác thiết kế, thừa nội dung, sai thứ tự, thao tác không đúng. Cần design xác nhận: chính các bản thiết kế chưa thống nhất với nhau. Khác biệt nhỏ: lệch từ 3px, màu, cỡ chữ, hình ảnh, dấu câu.</p>
  <p>Màn hình OTP và popup được mở bằng câu trả lời giả lập của máy chủ, không gửi hồ sơ nào tới VIB.</p>
</footer>`;
    fs.mkdirSync(path.dirname(OUT), { recursive: true });
    fs.writeFileSync(OUT, page(body, pictures));
  }

  private suite(name: string, issues: (Issue & { others: Hit[] })[]) {
    const passed = this.passed.filter((p) => p.suite === name);
    const untested = this.untested.filter((u) => u.suite === name);
    const badges = Object.entries(LEVELS).map(([level, label]) => [level, issues.filter((i) => i.level === level).length, label] as const).filter(([, n]) => n)
      .map(([level, n, label]) => `<span class="badge ${level}">${n} ${label}</span>`).join('');
    const main = (Object.keys(LEVELS) as Level[]).filter((l) => l !== 'minor').flatMap((l) => issues.filter((i) => i.level === l));
    const sections = Object.entries(KINDS).map(([kind, label]) => {
      const ofKind = (list: typeof issues) => list.filter((i) => i.hits[0].kind === kind);
      const cards = ofKind(main), minor = ofKind(issues.filter((i) => i.level === 'minor')), random = ofKind(issues.filter((i) => i.level === 'random'));
      if (!cards.length && !minor.length && !random.length) return '';
      return `<h3>${label} (${kind})</h3>${cards.map((i) => card(i, false, i.others)).join('')}${more(`${minor.length} khác biệt nhỏ`, minor)}${more('Chữ trong thẻ gợi ý khác thiết kế: web đổi thẻ ngẫu nhiên nên không tính vào tổng', random)}`;
    });
    return `<details class="suite"><summary><span class="name">${esc(name)}</span>${badges || '<span class="badge ok">Đạt</span>'}</summary><div class="inside">
${sections.join('')}
${passed.length ? `<h3>Đã kiểm tra và đạt</h3><ul class="ok-list">${bothViewports(passed.map((p) => p.title)).map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
${untested.length ? `<h3>Chưa kiểm tra được</h3><ul>${untested.map((u) => `<li>${esc(u.title)}. <span class="muted">${esc(u.reason.replace(/\.$/, ''))}.</span></li>`).join('')}</ul>` : ''}
</div></details>`;
  }

  private pending(name: string) {
    const list = this.untested.filter((u) => u.suite === name);
    return `<details class="suite"><summary><span class="name">${esc(name)}</span><span class="badge">Chưa kiểm tra được</span></summary><div class="inside"><p>${esc(list[0].reason)}, nên chưa có kết quả cho:</p><ul>${list.map((u) => `<li>${esc(u.title)}</li>`).join('')}</ul></div></details>`;
  }
}

const lower = (s: string) => s.replace(/^\p{L}/u, (c) => c.toLowerCase());
const short = (list: string[]) => (list.length > 3 ? `${list.slice(0, 2).join(', ')} và ${list.length - 2} chỗ khác` : list.join(', '));
const elements = (hits: Hit[]) => [...new Set(hits.map((h) => h.element))];

/** Tiêu đề nói thẳng web sai gì, không chỉ nêu tên chỗ sai. */
function headline({ action, property, level, hits }: Issue) {
  const name = short(elements(hits));
  if (action) return `Web làm khác yêu cầu: ${lower(name)}`;
  if (property === 'Thứ tự') return 'Thứ tự hiển thị khác thiết kế';
  if (property === 'Thiếu nội dung') return `Web thiếu: ${lower(name)}`;
  if (property === 'Thừa nội dung') return `Web có thêm: ${lower(name)}`;
  return `${name}: ${level === 'now' ? 'con số' : 'chữ'} khác thiết kế`;
}

const states = (hits: Hit[]) => [...new Set(hits.map((h) => h.state))].map((s) => `${s} (${[...new Set(hits.filter((h) => h.state === s).map((h) => h.viewport))].sort().join(', ')})`).join(', ');
/** Các phần tử gặp lỗi ở những nơi khác nhau thì ghi riêng nơi của từng phần tử. */
function places(hits: Hit[]) {
  const byPlace = new Map<string, string[]>();
  for (const e of elements(hits)) {
    const place = states(hits.filter((h) => h.element === e));
    byPlace.set(place, [...(byPlace.get(place) ?? []), e]);
  }
  return byPlace.size === 1 ? [...byPlace.keys()][0] : [...byPlace].map(([place, names]) => `${names.join(', ')}: ${place}`).join('; ');
}

function card(i: Issue, open: boolean, others: Hit[] = []) {
  const images = i.hits.flatMap((h) => h.image ?? []);
  return `<article>
  <h4>${esc(headline(i))}</h4>
  <p class="muted">Gặp ở ${esc(places(i.hits))}${others.length ? `. Cũng gặp ở ${esc(states(others))}` : ''}</p>
  ${i.note ? `<p class="note">${esc(i.note)}</p>` : ''}
  <div class="pair"><div><span>Thiết kế</span>${show(i.figma)}</div><div><span>Web</span>${show(i.web)}</div></div>
  ${open && images.length ? picture(images[0]) : ''}${pictures(open ? images.slice(1) : images, open ? 'Xem thêm' : 'Xem')}
</article>`;
}

const more = (title: string, list: Issue[]) => (list.length ? `<details class="more"><summary>${title}</summary><table><thead><tr><th>Chỗ khác</th><th>Khác ở</th><th>Thiết kế</th><th>Web</th></tr></thead><tbody>${list.map((i) => `<tr><td>${esc(short(elements(i.hits)))}<div class="muted">${esc(places(i.hits))}</div>${pictures(i.hits.flatMap((h) => h.image ?? []), 'Xem')}</td><td>${esc(i.property)}</td><td>${show(i.figma)}</td><td>${show(i.web)}</td></tr>`).join('')}</tbody></table></details>` : '');
const pictures = (images: number[], verb: string) => (images.length ? `<details class="shots"><summary>${verb} ${images.length > 1 ? `${images.length} ` : ''}ảnh</summary>${images.map(picture).join('')}</details>` : '');
const picture = (id: number) => `<button class="shot" aria-label="Phóng to ảnh"><img data-i="${id}" alt="Ảnh thiết kế và ảnh web đặt cạnh nhau"></button>`;

/** Gộp "X (desktop)" và "X (mobile)" thành một dòng. */
function bothViewports(titles: string[]) {
  const merged = new Map<string, string[]>();
  for (const t of titles) {
    const [, name = t, viewport] = t.match(/^(.*) \((desktop|mobile)\)$/) ?? [];
    merged.set(name, [...(merged.get(name) ?? []), ...(viewport ? [viewport] : [])]);
  }
  return [...merged].map(([name, viewports]) => (viewports.length ? `${name} (${viewports.sort().join(', ')})` : name));
}
/** Mã màu thì kèm ô màu để nhìn là thấy khác nhau. */
const show = (s: string) => esc(s).replace(/(?<!&)#[0-9A-F]{6}\b/g, (c) => `<i style="background:${c}"></i>${c}`);

const page = (body: string, pictures: string[]) => `<!DOCTYPE html>
<html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Form vay mua nhà VIB: web so với thiết kế</title>
<style>
:root{color-scheme:light;--ink:#1c2430;--muted:#5d6878;--line:#dfe4ea;--now:#c0262d;--should:#a65300;--confirm:#5b3fa8;--ok:#1b7a43;--blue:#0057a8}
*{box-sizing:border-box}
body{margin:0 auto;max-width:960px;padding:40px 20px 64px;font:16px/1.55 "Segoe UI",system-ui,sans-serif;color:var(--ink);background:#fff}
h1{font-size:30px;line-height:1.25;margin:0 0 4px}h2{font-size:22px;margin:44px 0 12px}h3{font-size:17px;margin:28px 0 10px}h4{font-size:16px;margin:0}
p{margin:4px 0 12px}.muted{color:var(--muted);font-size:14px}.verdict{font-size:20px;margin-top:20px}
b.now{color:var(--now)}b.should{color:var(--should)}b.confirm{color:var(--confirm)}.legend{background:#f5f7f9;border-radius:6px;padding:10px 14px;font-size:14px;margin-top:24px}.note{font-size:14px;color:var(--confirm);margin:0}
article{border:1px solid var(--line);border-radius:8px;padding:16px 18px;margin:0 0 12px}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:8px 0}
.pair div{background:#f5f7f9;border-radius:6px;padding:10px 12px;overflow-wrap:anywhere}.pair span{display:block;font-size:13px;color:var(--muted)}
summary{cursor:pointer}summary:focus-visible{outline:2px solid var(--blue);outline-offset:2px}
.suite{border:1px solid var(--line);border-radius:8px;margin:0 0 10px}.suite>summary{padding:14px 18px;font-size:17px}.suite>summary:hover{background:#f5f7f9}
.suite .name{font-weight:600;margin-right:10px}.inside{padding:0 18px 18px;border-top:1px solid var(--line)}
.badge{display:inline-block;font-size:13px;padding:2px 10px;border-radius:12px;background:#eceff3;color:#3d4757;margin-right:6px}
.badge.now{background:#fbe5e6;color:var(--now)}.badge.should{background:#fdeedb;color:#8a4500}.badge.confirm{background:#ece6fa;color:var(--confirm)}.badge.ok{background:#e0f3e8;color:var(--ok)}
.shots>summary,.more>summary{color:var(--blue);font-size:14px;padding:4px 0}.more>summary{font-size:15px}
.shot{display:block;margin:10px 0;padding:0;border:1px solid var(--line);border-radius:4px;background:none;max-width:100%;cursor:zoom-in;overflow:auto}.shot img{max-width:100%;display:block}.shot.zoom{cursor:zoom-out}.shot.zoom img{max-width:none}.shot:focus-visible{outline:2px solid var(--blue)}
table{width:100%;border-collapse:collapse;font-size:14px;table-layout:fixed}th{text-align:left;color:var(--muted);font-weight:600}th:first-child{width:40%}
th,td{padding:10px 10px 10px 0;border-bottom:1px solid var(--line);vertical-align:top;overflow-wrap:anywhere}
td .shots[open]{width:calc(250% - 10px);position:relative}
i{display:inline-block;width:14px;height:14px;border:1px solid #9aa4b1;border-radius:3px;vertical-align:-2px;margin-right:5px}
ul{padding-left:20px;margin:6px 0}.ok-list{list-style:"✓  "}.ok-list ::marker{color:var(--ok)}
.alert{border:1px solid var(--now);border-radius:8px;padding:0 18px 10px;margin-top:24px}.alert h2{margin-top:16px}footer{margin-top:44px;border-top:1px solid var(--line);padding-top:12px}
@media(max-width:600px){.pair{grid-template-columns:1fr}h1{font-size:24px}}
</style></head><body>${body}
<script>
const P=${JSON.stringify(pictures)};
const fill=(root)=>root.querySelectorAll('img[data-i]:not([src])').forEach((i)=>{if(!i.closest('details:not([open])'))i.src='data:image/webp;base64,'+P[i.dataset.i]});
document.addEventListener('toggle',(e)=>fill(e.target),true);fill(document);
document.addEventListener('click',(e)=>e.target.closest('.shot')?.classList.toggle('zoom'));
</script></body></html>
`;

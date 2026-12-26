/**
 * Lấy lại số liệu và ảnh thiết kế từ Figma qua MCP, ghi vào design/. Chạy: npm run design:update
 * Script là MCP client. Nó khởi động scripts/figma-mcp-server.mjs, máy chủ này dùng FIGMA_TOKEN trong .env để gọi Figma API.
 * Chỉ gọi Figma hai lần, vì gói Starter có rất ít lượt mỗi tháng.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { getDefaultEnvironment, StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import sharp from 'sharp';

const FILE_KEY = '51trsuIqCxmapgxQO9hOCw';
const DESIGN = path.join(import.meta.dirname, '..', 'design');

/** File trong design/raw/ và node tương ứng trong Figma. */
const SCREENS = {
  'form-empty-desktop': '1:1944', 'form-empty-mobile': '1:2187',
  'form-error-desktop': '1:1978', 'form-error-mobile': '1:2296',
  'form-filled-desktop': '1:2024', 'form-filled-mobile': '1:2239',
  'finish-desktop': '1:2104', 'finish-mobile': '1:2349',
  'reject-desktop': '1:2145', 'reject-mobile': '1:2396',
  'otp-desktop': '1:2186', 'otp-mobile': '1:2348',
  'popup-desktop': '1:2445', 'popup-mobile': '1:2446',
};
/** Figma chỉ vẽ khung nổi, không vẽ nền phía sau. Trên desktop, khung được đặt giữa một nền tối để so vị trí với web. */
const BACKDROP = { w: 1440, h: 924, color: { r: 64, g: 64, b: 64 } };
const onBackdrop = (name) => /^(otp|popup)-desktop$/.test(name);

/** Ảnh trong design/images/. Khung mobile bị cắt ở một màn hình nên xuất từng phần, src/evidence.ts ghép lại. */
const IMAGES = {
  ...Object.fromEntries(Object.entries(SCREENS).filter(([name]) => /-desktop$|^(otp|popup)-/.test(name))),
  'part-header-mobile': '1:2188', 'part-banner-mobile': '1:2200', 'part-footer-mobile': '1:2238',
  'part-form-empty-mobile': '1:2207', 'part-form-error-mobile': '1:2316', 'part-form-filled-mobile': '1:2259',
  'part-finish-mobile': '1:2363', 'part-reject-mobile': '1:2410',
};

const round = (v) => Math.round(v * 10) / 10;
const STYLES = { 400: 'Regular', 500: 'Medium', 600: 'Semi Bold', 700: 'Bold' };

function colorOf(paints) {
  const p = (paints ?? []).find((x) => x.visible !== false);
  if (!p) return null;
  if (p.type !== 'SOLID') return p.type;
  const { r, g, b } = p.color;
  return `rgba(${[r, g, b].map((v) => Math.round(v * 255)).join(',')},${round((p.opacity ?? 1) * 100) / 100})`;
}

const lineHeightOf = (s) =>
  s.lineHeightUnit === 'PIXELS' ? `${round(s.lineHeightPx)}px` : s.lineHeightUnit === 'FONT_SIZE_%' ? `${round(s.lineHeightPercentFontSize)}%` : 'AUTO';

/** Tách chữ thành các đoạn cùng kiểu. */
function segmentsOf(n) {
  const out = [];
  for (let i = 0; i < n.characters.length; i++) {
    const own = n.styleOverrideTable?.[n.characterStyleOverrides?.[i] ?? 0] ?? {};
    const s = { ...n.style, ...own };
    const style = [s.fontFamily, STYLES[s.fontWeight] ?? String(s.fontWeight), s.fontSize, lineHeightOf(s), colorOf(own.fills ?? n.fills)];
    const last = out[out.length - 1];
    if (last && last.slice(1).join() === style.join()) last[0] += n.characters[i];
    else out.push([n.characters[i], ...style]);
  }
  if (out.length === 1) out[0][0] = '';
  return out;
}

function convert(name, root) {
  const { x: left, y: top, width, height } = root.absoluteBoundingBox;
  const w = round(width), h = round(height);
  const placed = onBackdrop(name);
  const dx = placed ? Math.round((BACKDROP.w - w) / 2) : 0;
  const dy = placed ? Math.floor((BACKDROP.h - h) / 2) : 0;
  const { r, g, b } = BACKDROP.color;
  const nodes = placed ? [{ id: 'nen', t: 'FRAME', n: 'Nền tối phía sau', b: [0, 0, BACKDROP.w, BACKDROP.h], f: `rgba(${r},${g},${b},1)` }] : [];
  const walk = (n) => {
    if (n.visible === false) return;
    const box = n.absoluteBoundingBox;
    if (box && n.type !== 'VECTOR' && n.type !== 'BOOLEAN_OPERATION') {
      const e = { id: n.id, t: n.type, n: n.name, b: [round(box.x - left + dx), round(box.y - top + dy), round(box.width), round(box.height)] };
      if (n.type === 'TEXT') {
        nodes.push({ ...e, text: n.characters, s: segmentsOf(n) });
      } else {
        const fill = colorOf(n.fills), stroke = colorOf(n.strokes);
        if (fill || stroke || n.type === 'INSTANCE' || n.type === 'GROUP' && /^(otp|popup)-/.test(name)) {
          e.f = fill;
          if (stroke) { e.st = stroke; e.sw = n.individualStrokeWeights ? 'mixed' : n.strokeWeight; }
          if (n.cornerRadius) e.r = n.cornerRadius;
          nodes.push(e);
        }
      }
    }
    for (const child of n.children ?? []) walk(child);
  };
  walk(root);
  return { id: root.id, name: root.name, w: placed ? BACKDROP.w : w, h: placed ? BACKDROP.h : h, nodes };
}

/** Lấy số liệu và link ảnh qua máy chủ MCP. */
async function readDesign() {
  const { FIGMA_TOKEN } = process.env;
  const client = new Client({ name: 'cap-nhat-design', version: '1.0.0' });
  await client.connect(new StdioClientTransport({
    command: process.execPath,
    args: [path.join(import.meta.dirname, 'figma-mcp-server.mjs')],
    env: { ...getDefaultEnvironment(), ...(FIGMA_TOKEN && { FIGMA_TOKEN }) },
  }));
  const call = async (name, map) => {
    const { content, isError } = await client.callTool({ name, arguments: { fileKey: FILE_KEY, nodeIds: Object.values(map) } }, undefined, { timeout: 120_000 });
    if (isError) throw new Error(content[0].text);
    return JSON.parse(content[0].text);
  };
  try {
    return { nodes: await call('get_nodes', SCREENS), images: await call('get_images', IMAGES) };
  } finally {
    await client.close();
  }
}

async function main() {
  const { nodes, images } = await readDesign();

  // Lấy đủ mọi thứ rồi mới ghi, để lỗi giữa chừng không làm design/ nửa cũ nửa mới.
  const files = [];
  for (const [name, id] of Object.entries(SCREENS)) {
    if (!nodes[id]) throw new Error(`Figma không còn node ${id} (${name}).`);
    files.push([`raw/${name}.json`, JSON.stringify(convert(name, nodes[id]), null, 1)]);
  }
  await Promise.all(Object.entries(IMAGES).map(async ([name, id]) => {
    if (!images[id]) throw new Error(`Figma không xuất được ảnh ${id} (${name}).`);
    const res = await fetch(images[id]);
    if (!res.ok) throw new Error(`Không tải được ảnh ${name}: lỗi ${res.status}.`);
    let png = Buffer.from(await res.arrayBuffer());
    if (onBackdrop(name)) png = await sharp({ create: { width: BACKDROP.w, height: BACKDROP.h, channels: 3, background: BACKDROP.color } }).composite([{ input: png }]).png().toBuffer();
    else if (/^(otp|popup)-/.test(name)) png = await sharp(png).flatten({ background: '#ffffff' }).png().toBuffer();
    files.push([`images/${name}.png`, png]);
  }));
  for (const [file, content] of files) fs.writeFileSync(path.join(DESIGN, file), content);
  console.log(`Đã cập nhật ${files.length} file trong design/. Chạy npm test để so lại với web.`);
}

main().catch((e) => { console.error(e.message); process.exitCode = 1; });

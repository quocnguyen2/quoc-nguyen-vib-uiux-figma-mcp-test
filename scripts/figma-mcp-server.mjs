/**
 * Máy chủ MCP đọc bản vẽ Figma bằng access token. Chỉ đọc, không sửa file Figma.
 * Lý do có file này: máy chủ MCP của Figma (mcp.figma.com) chỉ cho đăng nhập OAuth, không nhận access token.
 * npm run design:update tự khởi động máy chủ này. Ứng dụng hỗ trợ MCP cũng dùng được, xem "figma-token" trong .mcp.json.
 */
import path from 'node:path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';

try { process.loadEnvFile(path.join(import.meta.dirname, '..', '.env')); } catch { /* không có .env thì dùng biến môi trường sẵn có */ }

async function figma(url) {
  const token = process.env.FIGMA_TOKEN?.trim();
  if (!token) throw new Error('Chưa có FIGMA_TOKEN. Chép .env.example thành .env rồi điền token.');
  const res = await fetch(`https://api.figma.com/v1/${url}`, { headers: { 'X-Figma-Token': token } });
  if (res.ok) return res.json();
  const why = {
    403: 'Token sai, hết hạn hoặc thiếu quyền file_content:read.',
    404: 'Tài khoản tạo token không mở được file Figma này.',
    429: `Đã hết lượt gọi Figma API. Thử lại sau ${Math.ceil(Number(res.headers.get('retry-after') ?? 0) / 3600)} giờ.`,
  }[res.status];
  throw new Error(why ?? `Figma trả về lỗi ${res.status}.`);
}

const json = (value) => ({ content: [{ type: 'text', text: JSON.stringify(value) }] });
const target = {
  fileKey: z.string().regex(/^\w+$/).describe('Đoạn mã trong link Figma, ngay sau /design/'),
  nodeIds: z.array(z.string().regex(/^[\w:;-]+$/)).min(1).describe('Id các node, ví dụ 1:1944'),
};
const ids = (list) => encodeURIComponent([...new Set(list)].join(','));

const server = new McpServer({ name: 'figma-token', version: '1.0.0' });

server.registerTool('get_nodes', {
  description: 'Lấy số liệu của các node: vị trí, kích thước, chữ, font, màu. Trả về JSON { id: node }.',
  inputSchema: target,
  annotations: { readOnlyHint: true },
}, async ({ fileKey, nodeIds }) => {
  const { nodes } = await figma(`files/${fileKey}/nodes?ids=${ids(nodeIds)}`);
  return json(Object.fromEntries(Object.entries(nodes).map(([id, n]) => [id, n?.document ?? null])));
});

server.registerTool('get_images', {
  description: 'Xuất các node thành ảnh PNG đúng kích thước thật. Trả về JSON { id: link tải ảnh }.',
  inputSchema: target,
  annotations: { readOnlyHint: true },
}, async ({ fileKey, nodeIds }) => json((await figma(`images/${fileKey}?format=png&scale=1&ids=${ids(nodeIds)}`)).images));

await server.connect(new StdioServerTransport());

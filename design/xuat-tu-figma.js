// Script chỉ đọc, chạy bên trong Figma qua công cụ `use_figma` của Figma MCP. Không chạy bằng Node.
// Cách gọi và ý nghĩa kết quả: xem docs/CHI-TIET.md, phần "Gọi Figma qua cổng MCP".
// Figma giới hạn kết quả 64 KB mỗi lần gọi, nên chia các màn hình làm ba lượt, mỗi lượt đổi `ids`:
//   1. Form trên desktop:          ['1:1944', '1:1978', '1:2024', '1:2058']
//   2. Trang kết quả:              ['1:2104', '1:2145', '1:2349', '1:2396']
//   3. Form trên mobile:           ['1:2187', '1:2239', '1:2296']
// Mỗi phần tử trong mảng trả về được lưu thành một file design/raw/<màn hình>-<thiết bị>.json.

const page = await figma.getNodeByIdAsync('1:34');
await figma.setCurrentPageAsync(page);
const ids = ['1:1944','1:1978','1:2024','1:2058'];
const r1 = v => Math.round(v*10)/10;
const hex = p => { if (!Array.isArray(p)) return p === undefined ? null : 'mixed'; const f = p.filter(x=>x.visible!==false)[0]; if(!f) return null; if(f.type!=='SOLID') return f.type; const c=[f.color.r,f.color.g,f.color.b].map(v=>Math.round(v*255)); return 'rgba('+c.join(',')+','+r1((f.opacity===undefined?1:f.opacity)*100)/100+')'; };
const out = [];
for (const id of ids) {
  const root = await figma.getNodeByIdAsync(id);
  if (!root) { out.push({id, missing:true}); continue; }
  const o = root.absoluteBoundingBox; const nodes = [];
  const walk = n => {
    if (n.visible === false) return;
    const b = n.absoluteBoundingBox;
    if (b && n.type !== 'VECTOR' && n.type !== 'BOOLEAN_OPERATION') {
      const e = { id:n.id, t:n.type, n:n.name, b:[r1(b.x-o.x), r1(b.y-o.y), r1(b.width), r1(b.height)] };
      if (n.type === 'TEXT') {
        e.text = n.characters;
        const segs = n.getStyledTextSegments(['fontName','fontSize','lineHeight','fills']);
        e.s = segs.map(s => [segs.length>1?s.characters:'', s.fontName.family, s.fontName.style, s.fontSize, s.lineHeight.unit==='AUTO'?'AUTO':r1(s.lineHeight.value)+(s.lineHeight.unit==='PERCENT'?'%':'px'), hex(s.fills)]);
        nodes.push(e);
      } else {
        const f = 'fills' in n ? hex(n.fills) : null, st = 'strokes' in n ? hex(n.strokes) : null;
        if (f || st || n.type==='INSTANCE') { e.f=f; if(st){e.st=st; e.sw = typeof n.strokeWeight==='number'?n.strokeWeight:'mixed';} if (typeof n.cornerRadius==='number' && n.cornerRadius) e.r=n.cornerRadius; nodes.push(e); }
      }
    }
    if ('children' in n) for (const c of n.children) walk(c);
  };
  walk(root);
  out.push({ id, name: root.name, w: r1(o.width), h: r1(o.height), nodes });
}
return out;

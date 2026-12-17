// Minimal dependency-free PDF writer (A4, Helvetica, text + rules + simple tables). Enough for payslips & certificates.
const esc = (s) => String(s ?? '').replace(/[^\x20-\x7e]/g, '?').replace(/([\\()])/g, '\\$1');
module.exports = function buildPdf(pages) {
  // pages: array of arrays of ops: {t:'text',x,y,s,size,bold,color:[r,g,b]} | {t:'line',x1,y1,x2,y2,w} | {t:'rect',x,y,w,h,fill:[r,g,b]}
  const objs = [];
  const add = (body) => { objs.push(body); return objs.length; };
  const catalog = add(''), pagesObj = add(''), f1 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'), f2 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');
  const kids = [];
  for (const ops of pages) {
    let c = '';
    for (const o of ops) {
      if (o.t === 'text') { const col = o.color || [0, 0, 0]; c += `BT ${col.join(' ')} rg /${o.bold ? 'F2' : 'F1'} ${o.size || 10} Tf ${o.x} ${o.y} Td (${esc(o.s)}) Tj ET\n`; }
      else if (o.t === 'line') c += `${o.w || 0.5} w ${o.x1} ${o.y1} m ${o.x2} ${o.y2} l S\n`;
      else if (o.t === 'rect') c += `${(o.fill || [0.9, 0.9, 0.9]).join(' ')} rg ${o.x} ${o.y} ${o.w} ${o.h} re f\n`;
    }
    const content = add(`<< /Length ${Buffer.byteLength(c)} >>\nstream\n${c}endstream`);
    kids.push(add(`<< /Type /Page /Parent ${pagesObj} 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >> >> /Contents ${content} 0 R >>`));
  }
  objs[catalog - 1] = `<< /Type /Catalog /Pages ${pagesObj} 0 R >>`;
  objs[pagesObj - 1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;
  let out = '%PDF-1.4\n'; const offs = [];
  objs.forEach((b, i) => { offs.push(Buffer.byteLength(out)); out += `${i + 1} 0 obj\n${b}\nendobj\n`; });
  const xref = Buffer.byteLength(out);
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(out, 'latin1');
};

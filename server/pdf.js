'use strict';
/** Minimal dependency-free PDF generator (text lines, Helvetica). */
function esc(s) {
  return String(s ?? '')
    .replace(/[^\x20-\x7E]/g, '?')
    .replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}
/** lines: [{text, size?, bold?, gap?}] -> Buffer (valid PDF 1.4) */
function makePdf(lines, { landscape = false } = {}) {
  const W = landscape ? 842 : 595, H = landscape ? 595 : 842;
  let y = H - 70;
  const ops = [];
  for (const line of lines) {
    const size = line.size || 12;
    y -= (line.gap ?? size + 8);
    if (y < 50) break;
    const font = line.bold ? 'F2' : 'F1';
    const x = line.center ? Math.max(40, (W - String(line.text).length * size * 0.55) / 2) : 56;
    ops.push(`BT /${font} ${size} Tf ${x.toFixed(1)} ${y.toFixed(1)} Td (${esc(line.text)}) Tj ET`);
  }
  if (landscape) { // decorative border for certificates
    ops.unshift(`0.05 0.35 0.25 RG 3 w 28 28 ${W - 56} ${H - 56} re S 1 w 38 38 ${W - 76} ${H - 76} re S`);
  }
  const stream = ops.join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>`,
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [];
  objects.forEach((body, i) => {
    offsets.push(Buffer.byteLength(pdf));
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefAt = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) pdf += `${String(off).padStart(10, '0')} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF`;
  return Buffer.from(pdf, 'latin1');
}
/** Wrap plain text / markdown-ish content into PDF lines. */
function textToLines(text, width = 92) {
  const out = [];
  for (const raw of String(text || '').split(/\r?\n/)) {
    const clean = raw.replace(/^#{1,6}\s*/, '').replace(/\*\*/g, '');
    if (!clean.trim()) { out.push({ text: '', size: 8, gap: 8 }); continue; }
    let rest = clean;
    while (rest.length > width) {
      let cut = rest.lastIndexOf(' ', width);
      if (cut < 20) cut = width;
      out.push({ text: rest.slice(0, cut), size: 11 });
      rest = rest.slice(cut).trimStart();
      if (out.length > 42) return out;
    }
    out.push({ text: rest, size: 11, bold: /^#{1,6}\s/.test(raw) });
    if (out.length > 42) return out;
  }
  return out;
}
module.exports = { makePdf, textToLines };

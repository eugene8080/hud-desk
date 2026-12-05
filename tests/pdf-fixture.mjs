// Synthetic PDFs for the Reader tests (2026-11-30). Hand-written PDF 1.4 with the standard
// Helvetica font, so no PDF library is needed to make them and the text layer is known exactly.
// Each page is a list of lines: { text, size, y } (points from the bottom of a US Letter page).

// PDF string literal: backslash, parentheses escaped; only Latin-1 text is used by the tests.
const literal = text => `(${text.replace(/[\()]/g, ch => `\${ch}`)})`;

export function makePdf(pages, { title, outline } = {}) {
  const objects = [];
  const add = body => { objects.push(body); return objects.length; };
  const catalog = add(null);
  const pagesId = add(null);
  const font = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const info = title ? add(`<< /Title ${literal(title)} >>`) : 0;
  const kids = [];
  for (const lines of pages) {
    const ops = lines.map(({ text, size = 12, x = 72, y }) => `BT /F1 ${size} Tf ${x} ${y} Td ${literal(text)} Tj ET`).join('\n');
    const stream = add(`<< /Length ${Buffer.byteLength(ops, 'latin1')} >>\nstream\n${ops}\nendstream`);
    kids.push(add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${font} 0 R >> >> /Contents ${stream} 0 R >>`));
  }
  let navigation = '';
  if (outline) {
    const root = add(null);
    const first = add(null);
    const last = add(`<< /Title (Appendix from outline) /Parent ${first} 0 R /Dest (appendix) >>`);
    objects[root - 1] = `<< /Type /Outlines /First ${first} 0 R /Last ${first} 0 R /Count 2 >>`;
    objects[first - 1] = `<< /Title (Introduction from outline) /Parent ${root} 0 R /First ${last} 0 R /Last ${last} 0 R /Count 1 /Dest [${kids[0]} 0 R /Fit] >>`;
    const annot = add('<< /Type /Annot /Subtype /Link /Rect [72 660 250 683] /Dest (appendix) >>');
    objects[kids[0] - 1] = objects[kids[0] - 1].replace(/>>$/, `/Annots [${annot} 0 R] >>`);
    navigation = `/Outlines ${root} 0 R /Names << /Dests << /Names [(appendix) [${kids[1]} 0 R /Fit]] >> >>`;
  }
  objects[catalog - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R ${navigation} >>`;
  objects[pagesId - 1] = `<< /Type /Pages /Kids [${kids.map(id => `${id} 0 R`).join(' ')}] /Count ${kids.length} >>`;
  let out = '%PDF-1.4\n';
  const offsets = [];
  objects.forEach((body, i) => {
    offsets.push(Buffer.byteLength(out, 'latin1'));
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  out += offsets.map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
  out += `trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R${info ? ` /Info ${info} 0 R` : ''} >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

// A two-page article: a large heading, two paragraphs (the first wraps over two lines), a list.
export function articlePdf() {
  return makePdf([
    [
      { text: 'Quarterly Field Notes', size: 20, y: 720 },
      { text: 'The first paragraph starts on this line and', y: 680 },
      { text: 'continues on the next line of the same paragraph.', y: 666 },
      { text: 'A second paragraph follows after a gap.', y: 630 },
    ],
    [
      { text: 'Second Page Heading', size: 20, y: 720 },
      { text: 'Closing words on page two.', y: 680 },
    ],
  ], { title: 'Synthetic Field Notes' });
}

// A page with no text operators at all: what a scanned PDF looks like to a text-layer reader.
export function scannedPdf() {
  return makePdf([[]]);
}

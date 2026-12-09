/**
 * Minimal pure-JavaScript Microsoft Word (.docx) generator.
 * Produces a valid Office Open XML package with explicit per-run <w:rFonts>:
 * - `Bamini` for Tamil runs (and underlined blank spaces)
 * - `Nirmala UI` for special characters, English letters, and numbers
 */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function escapeXml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildDocumentXml(segments) {
  const lines = [[]];
  for (const seg of segments) {
    if (seg.underlineBlankLength) {
      lines[lines.length - 1].push(seg);
      continue;
    }
    const parts = seg.text.split(/\r\n|\r|\n/);
    for (let p = 0; p < parts.length; p++) {
      if (p > 0) lines.push([]);
      if (parts[p].length > 0) {
        lines[lines.length - 1].push({ ...seg, text: parts[p] });
      }
    }
  }

  const paragraphsXml = lines
    .map((lineSegs) => {
      if (lineSegs.length === 0) {
        return '<w:p><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr></w:p>';
      }

      const runsXml = lineSegs
        .map((seg) => {
          if (seg.underlineBlankLength) {
            const spaces = '\u00A0'.repeat(seg.underlineBlankLength);
            return (
              '<w:r><w:rPr>' +
              '<w:rFonts w:ascii="Bamini" w:hAnsi="Bamini" w:cs="Bamini"/>' +
              '<w:u w:val="single"/>' +
              '<w:sz w:val="24"/><w:szCs w:val="24"/>' +
              '</w:rPr>' +
              `<w:t xml:space="preserve">${spaces}</w:t></w:r>`
            );
          }

          const fontName = seg.fontType === 'bamini' ? 'Bamini' : 'Nirmala UI';
          const boldXml = seg.bold ? '<w:b/><w:bCs/>' : '';
          const parts = seg.text.split('\t');
          const contentXml = parts
            .map((part, idx) => {
              const tXml = part ? `<w:t xml:space="preserve">${escapeXml(part)}</w:t>` : '';
              return idx === 0 ? tXml : `<w:tab/>${tXml}`;
            })
            .join('');

          return (
            '<w:r><w:rPr>' +
            `<w:rFonts w:ascii="${fontName}" w:hAnsi="${fontName}" w:cs="${fontName}"/>` +
            boldXml +
            '<w:sz w:val="24"/><w:szCs w:val="24"/>' +
            `</w:rPr>${contentXml}</w:r>`
          );
        })
        .join('');

      return `<w:p><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr>${runsXml}</w:p>`;
    })
    .join('');

  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    `<w:body>${paragraphsXml}<w:sectPr/></w:body></w:document>`
  );
}

/**
 * Packages UTF-8 file entries into a standard uncompressed PKZIP archive (Uint8Array).
 */
function buildZip(entries) {
  const encoder = new TextEncoder();
  const localChunks = [];
  const centralChunks = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const dataBytes = encoder.encode(entry.content);
    const crc = crc32(dataBytes);

    // Local file header (30 bytes + name)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // compression method: STORE
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localChunks.push(localHeader, dataBytes);

    // Central directory header (46 bytes + name)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralChunks.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  const centralSize = centralChunks.reduce((sum, c) => sum + c.length, 0);
  const endRecord = new Uint8Array(22);
  const ev = new DataView(endRecord.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalSize = offset + centralSize + endRecord.length;
  const result = new Uint8Array(totalSize);
  let pos = 0;
  for (const chunk of localChunks) {
    result.set(chunk, pos);
    pos += chunk.length;
  }
  for (const chunk of centralChunks) {
    result.set(chunk, pos);
    pos += chunk.length;
  }
  result.set(endRecord, pos);
  return result;
}

/**
 * Generates raw `.docx` bytes from converted Bamini segments.
 */
export function buildBaminiDocxBytes(segments) {
  const contentTypesXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
    '</Types>';

  const relsXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
    '</Relationships>';

  const documentXml = buildDocumentXml(segments);

  return buildZip([
    { name: '[Content_Types].xml', content: contentTypesXml },
    { name: '_rels/.rels', content: relsXml },
    { name: 'word/document.xml', content: documentXml },
  ]);
}

/**
 * Generates a downloadable Blob for a `.docx` file.
 */
export function buildBaminiDocxBlob(segments) {
  const bytes = buildBaminiDocxBytes(segments);
  return new Blob([bytes], {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
}

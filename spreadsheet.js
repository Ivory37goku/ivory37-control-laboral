(function (root) {
  'use strict';
  const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const spreadsheetNamespace = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const relationships = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const packageRelationships = 'http://schemas.openxmlformats.org/package/2006/relationships';
  const workbookType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml';
  const sheetType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml';
  const xml = (value) => String(value ?? '').replace(/[^\u0009\u000a\u000d\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, '')
    .replace(/[&<>]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[character]));
  const column = (index) => {
    let label = '';
    for (let number = index + 1; number > 0; number = Math.floor((number - 1) / 26)) {
      label = String.fromCharCode(65 + (number - 1) % 26) + label;
    }
    return label;
  };
  function create(rows, zip = root.fflate) {
    const rowXml = rows.map((row, index) => {
      const number = index + 1;
      const cells = row.map((value, cell) => {
        const ref = column(cell) + number;
        if (typeof value === 'number' && Number.isFinite(value)) return '<c r="' + ref + '"><v>' + value + '</v></c>';
        return '<c r="' + ref + '" t="inlineStr"><is><t xml:space="preserve">' + xml(value) + '</t></is></c>';
      }).join('');
      return '<row r="' + number + '">' + cells + '</row>';
    }).join('');
    const files = {
      '[Content_Types].xml': '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="' + workbookType + '"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="' + sheetType + '"/></Types>',
      '_rels/.rels': '<Relationships xmlns="' + packageRelationships + '"><Relationship Id="rId1" Type="' + relationships + '/officeDocument" Target="xl/workbook.xml"/></Relationships>',
      'xl/workbook.xml': '<workbook xmlns="' + spreadsheetNamespace + '" xmlns:r="' + relationships + '"><sheets><sheet name="Informe" sheetId="1" r:id="rId1"/></sheets></workbook>',
      'xl/_rels/workbook.xml.rels': '<Relationships xmlns="' + packageRelationships + '"><Relationship Id="rId1" Type="' + relationships + '/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
      'xl/worksheets/sheet1.xml': '<worksheet xmlns="' + spreadsheetNamespace + '"><sheetData>' + rowXml + '</sheetData></worksheet>'
    };
    return zip.zipSync(Object.fromEntries(Object.entries(files).map(([name, content]) =>
      [name, zip.strToU8('<?xml version="1.0" encoding="UTF-8"?>' + content)])));
  }
  root.IVORY37Spreadsheet = { create, mime };
})(typeof window === 'undefined' ? globalThis : window);

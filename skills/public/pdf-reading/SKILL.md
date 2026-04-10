---
name: pdf-reading
description: Extract text and data from PDF files using pdf-parse or pdfjs-dist
---

# SKILL: PDF Reading

## Option A — pdf-parse (simple text extraction)

```
npm install pdf-parse
```

```javascript
import pdfParse from 'pdf-parse';
import fs from 'fs';

const buffer = fs.readFileSync('document.pdf');
const data = await pdfParse(buffer);

console.log(data.text);       // All extracted text
console.log(data.numpages);   // Page count
console.log(data.info);       // Metadata (title, author, etc.)
```

## Option B — pdfjs-dist (page-by-page)

```
npm install pdfjs-dist
```

```javascript
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.js';

const data = new Uint8Array(fs.readFileSync('document.pdf'));
const pdfDoc = await pdfjsLib.getDocument({ data }).promise;

for (let i = 1; i <= pdfDoc.numPages; i++) {
  const page = await pdfDoc.getPage(i);
  const content = await page.getTextContent();
  const text = content.items.map(item => item.str).join(' ');
  console.log(`Page ${i}:`, text);
}
```

## Rules
- Try `pdf-parse` first — it's simpler and good for most cases
- Switch to `pdfjs-dist` when page-by-page control is needed
- Check if library is installed before generating code
- PDFs may have poor text extraction if they are scanned images — warn the user
- Never try to read a PDF as a raw text file

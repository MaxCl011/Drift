---
name: pdf
description: Create PDF files using the pdfkit npm library
---

# SKILL: PDF Creation (PDFKit)

## Setup

```
npm install pdfkit
```

## Creating a PDF

```javascript
import PDFDocument from 'pdfkit';
import fs from 'fs';

const doc = new PDFDocument({ margin: 50 });
const stream = fs.createWriteStream('output.pdf');
doc.pipe(stream);

// Title
doc.fontSize(24).font('Helvetica-Bold').text('Document Title', { align: 'center' });
doc.moveDown();

// Body text
doc.fontSize(12).font('Helvetica').text('This is normal body text.', {
  align: 'left',
  lineGap: 4,
});
doc.moveDown();

// Add a horizontal line
doc.moveTo(50, doc.y).lineTo(550, doc.y).stroke();
doc.moveDown();

// Finalize
doc.end();

stream.on('finish', () => console.log('PDF saved.'));
```

## Adding images

```javascript
doc.image('logo.png', { width: 150, align: 'center' });
```

## Adding a table (manual)

```javascript
const rows = [['Name', 'Score'], ['Alice', '95'], ['Bob', '88']];
const colWidth = 200;
rows.forEach(row => {
  row.forEach((cell, i) => {
    doc.text(cell, 50 + i * colWidth, doc.y, { width: colWidth });
  });
  doc.moveDown(0.5);
});
```

## Rules
- Always `doc.pipe(writeStream)` before adding content
- Always call `doc.end()` to finalise the PDF
- Wait for the `stream finish` event before confirming success
- Confirm output path with user before writing

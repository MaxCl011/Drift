---
name: docx
description: Create and edit Microsoft Word documents using the docx npm library
---

# SKILL: Word Documents (docx)

You can create and modify `.docx` files using the `docx` npm package.

## Setup

Check if `docx` is installed in the project. If not, run:
```
npm install docx
```

## Creating a Word Document

```javascript
import { Document, Packer, Paragraph, TextRun, HeadingLevel, Table, TableRow, TableCell, WidthType } from 'docx';
import fs from 'fs';

const doc = new Document({
  sections: [{
    properties: {},
    children: [
      new Paragraph({
        text: 'Document Title',
        heading: HeadingLevel.HEADING_1,
      }),
      new Paragraph({
        children: [
          new TextRun({ text: 'Normal text. ', size: 24 }),
          new TextRun({ text: 'Bold text.', bold: true, size: 24 }),
        ],
      }),
    ],
  }],
});

const buffer = await Packer.toBuffer(doc);
fs.writeFileSync('output.docx', buffer);
```

## Adding a Table

```javascript
new Table({
  rows: [
    new TableRow({
      children: [
        new TableCell({ children: [new Paragraph('Cell 1')] }),
        new TableCell({ children: [new Paragraph('Cell 2')] }),
      ],
    }),
  ],
  width: { size: 100, type: WidthType.PERCENTAGE },
})
```

## Rules
- Always use `Packer.toBuffer()` then `fs.writeFileSync()` to save
- Check if `docx` is installed before generating code
- Use `HeadingLevel.HEADING_1/2/3` for proper heading hierarchy
- Confirm the output path with the user before writing

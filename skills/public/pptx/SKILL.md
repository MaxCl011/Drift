---
name: pptx
description: Create PowerPoint presentations using the pptxgenjs npm library
---

# SKILL: Presentations (pptxgenjs)

## Setup

```
npm install pptxgenjs
```

## Creating a presentation

```javascript
import PptxGenJS from 'pptxgenjs';

const prs = new PptxGenJS();

// ── Slide 1: Title slide ──────────────────────────────────────────
const slide1 = prs.addSlide();

slide1.addText('Presentation Title', {
  x: 1, y: 1.5, w: '80%', h: 1.5,
  fontSize: 36, bold: true, align: 'center', color: '363636',
});
slide1.addText('Subtitle or author name', {
  x: 1, y: 3, w: '80%', h: 0.75,
  fontSize: 18, align: 'center', color: '666666',
});

// ── Slide 2: Content slide ────────────────────────────────────────
const slide2 = prs.addSlide();

slide2.addText('Key Points', {
  x: 0.5, y: 0.3, w: '90%', h: 0.6,
  fontSize: 24, bold: true,
});

slide2.addText([
  { text: '• First point\n', options: { fontSize: 18 } },
  { text: '• Second point\n', options: { fontSize: 18 } },
  { text: '• Third point',   options: { fontSize: 18 } },
], { x: 0.5, y: 1.2, w: '90%', h: 3 });

// ── Save ──────────────────────────────────────────────────────────
await prs.writeFile({ fileName: 'presentation.pptx' });
console.log('Saved presentation.pptx');
```

## Adding an image

```javascript
slide.addImage({ path: 'logo.png', x: 1, y: 1, w: 3, h: 2 });
```

## Adding a table

```javascript
slide.addTable(
  [
    [{ text: 'Header 1', options: { bold: true } }, { text: 'Header 2', options: { bold: true } }],
    ['Row 1 Col 1', 'Row 1 Col 2'],
  ],
  { x: 0.5, y: 1.5, w: 9, colW: [4.5, 4.5] }
);
```

## Rules
- Units are inches by default (x, y, w, h)
- Always `await prs.writeFile()` to save
- Ask user for slide count / structure before generating large decks
- Confirm output filename before writing

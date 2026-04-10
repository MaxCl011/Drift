---
name: file-reading
description: Detect and route unknown file types to the correct handling strategy
---

# SKILL: File Type Router

When the user uploads or references a file with an unknown or unrecognised extension, use this skill to decide how to handle it.

## Detection strategy

1. **Check the extension** against the table below
2. **If it matches a known skill** → load that skill immediately
3. **If it's a text format** → use `read_file` directly
4. **If it's binary with no skill** → explain the limitation

## Extension routing table

| Extension | Action |
|---|---|
| `.docx`, `.doc` | Load `docx` skill |
| `.xlsx`, `.xls`, `.csv` | Load `xlsx` skill |
| `.pdf` | Load `pdf-reading` skill (reading) or `pdf` skill (creating) |
| `.pptx`, `.ppt` | Load `pptx` skill |
| `.js`, `.ts`, `.py`, `.rb`, `.go`, `.rs`, `.java`, `.cpp`, `.c`, `.cs` | Read directly with `read_file` |
| `.json`, `.yaml`, `.yml`, `.toml`, `.ini`, `.env` | Read directly |
| `.md`, `.txt`, `.rst`, `.log` | Read directly |
| `.html`, `.css`, `.scss`, `.svelte`, `.vue` | Read directly; load `frontend-design` skill if needed |
| `.png`, `.jpg`, `.gif`, `.webp`, `.svg` | Cannot read binary. Describe and offer alternatives |
| `.zip`, `.tar`, `.gz` | Cannot read archive. Suggest `unzip` command |
| `.exe`, `.dll`, `.bin` | Binary — cannot read. Explain limitation |

## When file type is truly unknown

1. Read the first 100 bytes with `read_file` and inspect for magic bytes or readable text
2. If readable: treat as text
3. If binary: tell the user and suggest alternatives

## Rules
- Never try to read a binary file as text
- Always load the appropriate skill BEFORE working with docx/xlsx/pdf/pptx
- If the file is > 500 lines, read in sections and summarise

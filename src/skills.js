import fs from 'fs';
import path from 'path';
import os from 'os';

const HOME_SKILLS = path.join(os.homedir(), '.drift', 'skills');

// ─── Skill discovery ──────────────────────────────────────────────────────────

export function findSkillsDir() {
  // __dirname equivalent for ESM
  const thisFile = new URL(import.meta.url).pathname;
  // On Windows, pathname starts with /C:/... — strip leading slash
  const normalized = process.platform === 'win32' ? thisFile.slice(1) : thisFile;
  const srcDir = path.dirname(normalized);
  return path.resolve(srcDir, '..', 'skills');
}

export function listSkills() {
  const bundled = findSkillsDir();
  const results = { public: [], user: [] };

  function scanDir(base, category) {
    if (!fs.existsSync(base)) return;
    const entries = fs.readdirSync(base, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const skillMd = path.join(base, entry.name, 'SKILL.md');
      if (fs.existsSync(skillMd)) {
        results[category].push(entry.name);
      }
    }
  }

  scanDir(path.join(bundled, 'public'), 'public');
  scanDir(path.join(HOME_SKILLS, 'public'), 'public');
  scanDir(path.join(HOME_SKILLS, 'user'), 'user');

  // Deduplicate
  results.public = [...new Set(results.public)];
  results.user = [...new Set(results.user)];

  return results;
}

// ─── Skill auto-trigger ───────────────────────────────────────────────────────
const SKILL_TRIGGERS = [
  { exts: ['.docx'],          skill: 'docx',            label: 'Word documents' },
  { exts: ['.xlsx', '.xls', '.csv'], skill: 'xlsx',     label: 'Spreadsheets' },
  { exts: ['.pptx'],          skill: 'pptx',            label: 'Presentations' },
  { exts: ['.pdf'],           skill: 'pdf-reading',     label: 'PDF files' },
];

export function detectSkillFromMessage(text) {
  const lower = text.toLowerCase();
  for (const trigger of SKILL_TRIGGERS) {
    if (trigger.exts.some(ext => lower.includes(ext))) {
      return trigger;
    }
  }
  if (lower.includes('frontend') || lower.includes('react') || lower.includes('html') ||
      lower.includes('component') || lower.includes('css') || lower.includes('tailwind')) {
    return { skill: 'frontend-design', label: 'Web UI components' };
  }
  return null;
}

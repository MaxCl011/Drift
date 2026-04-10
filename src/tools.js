import fs from 'fs';
import path from 'path';
import os from 'os';
import { exec } from 'child_process';
import { promisify } from 'util';
import { setMemory, getMemory, getAllMemory } from './memory.js';

const execAsync = promisify(exec);

// ─── Helpers ──────────────────────────────────────────────────────────────────

const BINARY_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.bmp', '.webp', '.ico',
  '.zip', '.tar', '.gz', '.rar', '.7z',
  '.exe', '.dll', '.so', '.dylib',
  '.pdf', '.docx', '.xlsx', '.pptx',
  '.mp3', '.mp4', '.wav', '.mov', '.avi',
  '.woff', '.woff2', '.ttf', '.eot',
]);

function isBinary(filePath) {
  return BINARY_EXTENSIONS.has(path.extname(filePath).toLowerCase());
}

function resolvePath(filePath, cwd) {
  if (!filePath) return cwd || process.cwd();
  
  // Normalize Windows paths and strip leading slashes if they aren't true absolute paths
  let cleanPath = filePath.trim();
  if (process.platform === 'win32') {
    // If it starts with / but not a drive letter, treat as relative to CWD
    if (cleanPath.startsWith('/') && !cleanPath.match(/^[a-zA-Z]:/)) {
      cleanPath = cleanPath.slice(1);
    }
  }

  if (path.isAbsolute(cleanPath)) return cleanPath;
  return path.resolve(cwd || process.cwd(), cleanPath);
}

function dirTree(dirPath, depth = 0, maxDepth = 2) {
  if (depth > maxDepth) return [];
  const lines = [];
  let entries;
  try {
    entries = fs.readdirSync(dirPath, { withFileTypes: true });
  } catch {
    return [`(cannot read: ${dirPath})`];
  }

  // Sort: dirs first, then files
  entries.sort((a, b) => {
    if (a.isDirectory() && !b.isDirectory()) return -1;
    if (!a.isDirectory() && b.isDirectory()) return 1;
    return a.name.localeCompare(b.name);
  });

  const IGNORE = new Set(['.git', 'node_modules', '.next', 'dist', 'build', '__pycache__', '.venv', 'venv']);

  for (const entry of entries) {
    if (IGNORE.has(entry.name)) continue;
    const indent = '  '.repeat(depth + 1);
    if (entry.isDirectory()) {
      lines.push(`${indent}${entry.name}/`);
      lines.push(...dirTree(path.join(dirPath, entry.name), depth + 1, maxDepth));
    } else {
      lines.push(`${indent}${entry.name}`);
    }
  }
  return lines;
}

// ─── Tool implementations ─────────────────────────────────────────────────────

/**
 * read_file(path)
 * Returns file contents as a string, or an error message.
 */
export async function toolReadFile({ path: filePath }, cwd) {
  const resolved = resolvePath(filePath, cwd);

  if (!fs.existsSync(resolved)) {
    return `ERROR: File not found: ${filePath}`;
  }

  if (isBinary(resolved)) {
    const ext = path.extname(resolved).toLowerCase();
    return `ERROR: Binary file detected (${ext}). Cannot read as text. Use the appropriate skill for this format.`;
  }

  try {
    const content = fs.readFileSync(resolved, 'utf8');
    const lines = content.split('\n');
    if (lines.length > 500) {
      const preview = lines.slice(0, 500).join('\n');
      return `${preview}\n\n[File truncated — ${lines.length} total lines. Showing first 500.]`;
    }
    return `[${lines.length} lines]\n${content}`;
  } catch (err) {
    return `ERROR: ${err.message}`;
  }
}

/**
 * write_file(path, content)
 * Creates or overwrites a file. Returns success or error.
 */
export async function toolWriteFile({ path: filePath, content }, cwd) {
  const resolved = resolvePath(filePath, cwd);
  try {
    fs.mkdirSync(path.dirname(resolved), { recursive: true });
    fs.writeFileSync(resolved, content, 'utf8');
    const lines = content.split('\n').length;
    return `Written ${lines} line(s) to ${filePath}`;
  } catch (err) {
    return `ERROR: ${err.message}`;
  }
}

/**
 * edit_file(path, old_str, new_str)
 * Replaces the first occurrence of old_str with new_str.
 */
export async function toolEditFile({ path: filePath, old_str, new_str }, cwd) {
  const resolved = resolvePath(filePath, cwd);

  if (!fs.existsSync(resolved)) {
    return `ERROR: File not found: ${filePath}`;
  }

  try {
    const content = fs.readFileSync(resolved, 'utf8');
    if (!content.includes(old_str)) {
      return `ERROR: old_str not found in ${filePath}. Read the file first to check the exact content.`;
    }
    const updated = content.replace(old_str, new_str);
    fs.writeFileSync(resolved, updated, 'utf8');
    return `Updated ${filePath} — replaced the specified block.`;
  } catch (err) {
    return `ERROR: ${err.message}`;
  }
}

/**
 * run_command(command, cwd?)
 * Executes a shell command. Returns stdout + stderr.
 */
export async function toolRunCommand({ command, cwd: cmdCwd }, sessionCwd) {
  const workDir = cmdCwd ? resolvePath(cmdCwd, sessionCwd) : (sessionCwd || process.cwd());
  try {
    const { stdout, stderr } = await execAsync(command, {
      cwd: workDir,
      timeout: 60000,
      shell: true,
      env: { ...process.env },
    });
    const out = [stdout, stderr].filter(Boolean).join('\n').trim();
    return out || '(no output)';
  } catch (err) {
    const out = [err.stdout, err.stderr].filter(Boolean).join('\n').trim();
    return `EXIT CODE ${err.code ?? 1}\n${out || err.message}`;
  }
}

/**
 * list_dir(path?)
 * Lists directory contents up to 2 levels deep.
 */
export async function toolListDir({ path: dirPath }, cwd) {
  const resolved = dirPath ? resolvePath(dirPath, cwd) : (cwd || process.cwd());

  if (!fs.existsSync(resolved)) {
    return `ERROR: Directory not found: ${dirPath || resolved}`;
  }

  const lines = dirTree(resolved, 0, 2);
  const label = dirPath || '.';
  return `${label}/\n${lines.join('\n')}`;
}

/**
 * remember(key, value)
 * Stores a key-value pair in persistent memory.
 */
export async function toolRemember({ key, value }) {
  setMemory(key, value);
  return `Stored: ${key} = ${value}`;
}

/**
 * recall(key)
 * Retrieves a stored value.
 */
export async function toolRecall({ key }) {
  const value = getMemory(key);
  if (value === null) return `No value stored for key: ${key}`;
  return `${key} = ${value}`;
}

/**
 * load_skill(skill_path)
 * Reads a SKILL.md file and returns its content.
 * Searches ~/.drift/skills/ and the bundled skills/ dir.
 */
export async function toolLoadSkill({ skill_path }, skillsDir) {
  const homeSkills = path.join(os.homedir(), '.drift', 'skills');
  const bundledSkills = skillsDir;

  const candidates = [
    skill_path,
    path.join(homeSkills, skill_path),
    path.join(homeSkills, skill_path, 'SKILL.md'),
    path.join(bundledSkills, skill_path),
    path.join(bundledSkills, skill_path, 'SKILL.md'),
    path.join(bundledSkills, 'public', skill_path, 'SKILL.md'),
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      try {
        const content = fs.readFileSync(candidate, 'utf8');
        return `SKILL LOADED: ${candidate}\n\n${content}`;
      } catch (err) {
        return `ERROR reading skill: ${err.message}`;
      }
    }
  }

  return `ERROR: Skill not found: ${skill_path}\nSearched:\n  ${candidates.join('\n  ')}`;
}

// ─── Tool dispatch map ────────────────────────────────────────────────────────
export const TOOL_MAP = {
  read_file:   toolReadFile,
  write_file:  toolWriteFile,
  edit_file:   toolEditFile,
  run_command: toolRunCommand,
  list_dir:    toolListDir,
  remember:    toolRemember,
  recall:      toolRecall,
  load_skill:  toolLoadSkill,
};

// ─── Tool block parser ────────────────────────────────────────────────────────
/**
 * Parses [TOOL]...[/TOOL] blocks from model output.
 * Returns array of { toolName, params, rawBlock }
 */
export function parseToolCalls(text) {
  const calls = [];
  
  // Try to find [TOOL]...[/TOOL] blocks
  // Regex 1: The standard closed block
  const closedRegex = /\[TOOL\]\s*(\w+)\s*([\s\S]*?)\[\/TOOL\]/g;
  let match;
  while ((match = closedRegex.exec(text)) !== null) {
    calls.push(parseOneMatch(match[1], match[2], match[0]));
  }

  // Regex 2: Check for a "dangling" tool block at the very end of the text
  // This happens if the model cuts off or forgets to close the tag.
  if (calls.length === 0 || !text.includes('[/TOOL]', text.lastIndexOf('[TOOL]'))) {
    const lastStart = text.lastIndexOf('[TOOL]');
    if (lastStart !== -1) {
      const rest = text.slice(lastStart);
      if (!rest.includes('[/TOOL]')) {
        const danglingRegex = /\[TOOL\]\s*(\w+)\s*([\s\S]*)$/;
        const dangMatch = rest.match(danglingRegex);
        if (dangMatch) {
          calls.push(parseOneMatch(dangMatch[1], dangMatch[2], dangMatch[0]));
        }
      }
    }
  }

  return calls;
}

function parseOneMatch(toolName, paramBlock, rawBlock) {
  const toolId = toolName.trim();
  const params = {};
  const lines = paramBlock.split('\n');
  let currentKey = null;
  let currentVal = [];

  for (const line of lines) {
    const keyMatch = line.match(/^(\w+):\s*(.*)/);
    if (keyMatch && !(currentKey === 'content' || currentKey === 'new_str' || currentKey === 'old_str')) {
      if (currentKey !== null) {
        params[currentKey] = currentVal.join('\n').trim();
      }
      currentKey = keyMatch[1];
      currentVal = [keyMatch[2]];
    } else if (currentKey !== null) {
      currentVal.push(line);
    }
  }
  if (currentKey !== null) {
    params[currentKey] = currentVal.join('\n').trim();
  }

  return { toolName: toolId, params, rawBlock };
}

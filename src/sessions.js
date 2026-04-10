import fs from 'fs';
import path from 'path';
import os from 'os';

const DRIFT_DIR = path.join(os.homedir(), '.drift');
const SESSIONS_DIR = path.join(DRIFT_DIR, 'sessions');

function ensureDir() {
  if (!fs.existsSync(SESSIONS_DIR)) {
    fs.mkdirSync(SESSIONS_DIR, { recursive: true });
  }
}

/**
 * Generates a session filename based on the first message or timestamp.
 */
function getSessionFilename(id) {
  return path.join(SESSIONS_DIR, `${id}.json`);
}

export function saveSession(id, messages, metadata = {}) {
  ensureDir();
  const filePath = getSessionFilename(id);
  const data = {
    id,
    updatedAt: new Date().toISOString(),
    metadata,
    messages
  };
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
}

export function loadSession(id) {
  const filePath = getSessionFilename(id);
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

export function listSessions() {
  ensureDir();
  try {
    return fs.readdirSync(SESSIONS_DIR)
      .filter(f => f.endsWith('.json'))
      .map(f => {
        const fullPath = path.join(SESSIONS_DIR, f);
        const stats = fs.statSync(fullPath);
        return {
          id: path.basename(f, '.json'),
          mtime: stats.mtime
        };
      })
      .sort((a, b) => b.mtime - a.mtime);
  } catch {
    return [];
  }
}

export function getLatestSessionId() {
  const sessions = listSessions();
  return sessions.length > 0 ? sessions[0].id : null;
}

export function deleteSession(id) {
  const filePath = getSessionFilename(id);
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
    return true;
  }
  return false;
}

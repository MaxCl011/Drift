import fs from 'fs';
import path from 'path';
import os from 'os';

const DRIFT_DIR = path.join(os.homedir(), '.drift');
const MEMORY_FILE = path.join(DRIFT_DIR, 'memory.json');

function ensureDir() {
  if (!fs.existsSync(DRIFT_DIR)) {
    fs.mkdirSync(DRIFT_DIR, { recursive: true });
  }
}

function load() {
  ensureDir();
  if (!fs.existsSync(MEMORY_FILE)) return {};
  try {
    return JSON.parse(fs.readFileSync(MEMORY_FILE, 'utf8'));
  } catch {
    return {};
  }
}

function save(data) {
  ensureDir();
  fs.writeFileSync(MEMORY_FILE, JSON.stringify(data, null, 2), 'utf8');
}

export function setMemory(key, value) {
  const data = load();
  data[key] = value;
  save(data);
}

export function getMemory(key) {
  const data = load();
  return data[key] ?? null;
}

export function getAllMemory() {
  return load();
}

export function deleteMemory(key) {
  const data = load();
  const exists = Object.prototype.hasOwnProperty.call(data, key);
  if (exists) {
    delete data[key];
    save(data);
  }
  return exists;
}

export function clearMemory() {
  save({});
}

import fs from 'fs';
import path from 'path';
import os from 'os';
import readline from 'readline';
import inquirer from 'inquirer';
import autocompletePrompt from 'inquirer-autocomplete-prompt';
import { PROVIDER_MODELS, fetchOllamaModels, providerLabel } from './providers.js';

inquirer.registerPrompt('autocomplete', autocompletePrompt);

const DRIFT_DIR = path.join(os.homedir(), '.drift');
const CONFIG_FILE = path.join(DRIFT_DIR, 'config.json');

const PROVIDERS = ['anthropic', 'openai', 'ollama', 'mistral', 'groq', 'cohere', 'custom'];

const DEFAULT_MODELS = {
  anthropic: 'claude-opus-4-5',
  openai: 'gpt-4o',
  ollama: 'llama3',
  mistral: 'mistral-large-latest',
  groq: 'llama3-70b-8192',
  cohere: 'command-r-plus',
  custom: 'gpt-4o',
};

function ensureDir() {
  if (!fs.existsSync(DRIFT_DIR)) {
    fs.mkdirSync(DRIFT_DIR, { recursive: true });
  }
}

export function loadConfig() {
  ensureDir();
  if (!fs.existsSync(CONFIG_FILE)) return null;
  try {
    return JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
  } catch {
    return null;
  }
}

export function saveConfig(config) {
  ensureDir();
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2), 'utf8');
}

export function resetConfig() {
  if (fs.existsSync(CONFIG_FILE)) fs.unlinkSync(CONFIG_FILE);
  const memFile = path.join(DRIFT_DIR, 'memory.json');
  if (fs.existsSync(memFile)) fs.unlinkSync(memFile);
}

function maskKey(key) {
  if (!key || key.length < 12) return '••••••••';
  return key.slice(0, 4) + '••••••••' + key.slice(-8);
}

function ask(rl, question) {
  return new Promise(resolve => rl.question(question, resolve));
}

function askSecret(question) {
  // Fallback for terminals that don't support raw mode (e.g. PowerShell on Windows)
  if (typeof process.stdin.setRawMode !== 'function') {
    return new Promise(resolve => {
      const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
      rl.question(question, answer => { rl.close(); resolve(answer); });
    });
  }

  return new Promise(resolve => {
    process.stdout.write(question);
    const stdin = process.stdin;
    const wasRaw = stdin.isRaw;
    let input = '';

    try {
      stdin.setRawMode(true);
    } catch {
      // setRawMode failed — fall back to plain readline
      const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
      rl.question('', answer => { rl.close(); resolve(answer); });
      return;
    }

    stdin.resume();
    stdin.setEncoding('utf8');

    function onData(ch) {
      if (ch === '\r' || ch === '\n') {
        process.stdout.write('\n');
        stdin.setRawMode(wasRaw || false);
        stdin.pause();
        stdin.removeListener('data', onData);
        resolve(input);
      } else if (ch === '\u0003') {
        process.stdout.write('\n');
        process.exit(0);
      } else if (ch === '\u007F' || ch === '\b') {
        if (input.length > 0) {
          input = input.slice(0, -1);
          process.stdout.write('\b \b');
        }
      } else {
        input += ch;
        process.stdout.write('•');
      }
    }
    stdin.on('data', onData);
  });
}

export async function runConfigWizard(opts = {}) {
  const { green, brand, muted, printSuccess } = await import('./ui.js');

  const existing = loadConfig() || {};

  console.log();
  process.stdout.write(brand('  ⬡ ') + 'Drift config setup\n\n');

  // 1. Provider
  const providerChoices = Object.keys(PROVIDER_MODELS).concat(['ollama', 'custom']).map(p => ({
    name: providerLabel(p),
    value: p
  }));

  const { provider } = await inquirer.prompt([{
    type: 'list',
    name: 'provider',
    message: muted('Select a provider:'),
    choices: providerChoices,
    default: opts.provider || existing.provider || 'anthropic'
  }]);

  // 2. Ollama Base URL (if needed)
  let ollamaBaseUrl = existing.ollamaBaseUrl || 'http://localhost:11434';
  if (provider === 'ollama') {
    const { url } = await inquirer.prompt([{
      type: 'input',
      name: 'url',
      message: muted('Ollama base URL:'),
      default: ollamaBaseUrl
    }]);
    ollamaBaseUrl = url;
  }

  // 3. Custom Base URL (if needed)
  let customBaseUrl = existing.customBaseUrl || null;
  if (provider === 'custom') {
    const { url } = await inquirer.prompt([{
      type: 'input',
      name: 'url',
      message: muted('Custom base URL:'),
      default: customBaseUrl || 'http://localhost:11434/v1'
    }]);
    customBaseUrl = url;
  }

  // 4. API Key (if needed)
  let apiKey = existing.apiKey || '';
  if (provider !== 'ollama') {
    const { key } = await inquirer.prompt([{
      type: 'password',
      name: 'key',
      message: muted(`Enter API key${apiKey ? ' (leave empty to keep current)' : ''}:`),
      mask: '•'
    }]);
    if (key) apiKey = key;
  }

  // 5. Model (Searchable)
  let models = PROVIDER_MODELS[provider] || [];
  if (provider === 'ollama') {
    process.stdout.write(muted('  → Fetching Ollama models...\n'));
    const fetched = await fetchOllamaModels(ollamaBaseUrl);
    if (fetched.length > 0) {
      models = fetched;
      process.stdout.write(green('  ✓ ') + `Found ${fetched.length} models.\n`);
    } else {
      process.stdout.write(muted('  ✗ Could not connect to Ollama. Using default.\n'));
      models = ['llama3'];
    }
  }

  const { model } = await inquirer.prompt([{
    type: 'autocomplete',
    name: 'model',
    message: muted('Select a model (type to search):'),
    source: (answers, input) => {
      input = input || '';
      return models.filter(m => m.toLowerCase().includes(input.toLowerCase()));
    },
    default: opts.model || existing.model || models[0]
  }]);

  const config = {
    provider,
    model,
    apiKey: apiKey || undefined,
    ollamaBaseUrl,
    customBaseUrl,
  };

  saveConfig(config);

  console.log();
  process.stdout.write(green('  ✓ ') + `Config saved to ${CONFIG_FILE}\n`);
  process.stdout.write(green('  ✓ ') + 'Ready. Run `drift` to start.\n');
  console.log();
}

export async function showConfig() {
  const { green, muted, box, printError } = await import('./ui.js');
  const config = loadConfig();
  if (!config) {
    printError('No config found. Run `drift config` to set up.');
    return;
  }
  console.log();
  box('Config · ~/.drift/config.json', [
    `provider   ${config.provider || 'not set'}`,
    `model      ${config.model || 'not set'}`,
    `apiKey     ${maskKey(config.apiKey)}`,
    `ollamaUrl  ${config.ollamaBaseUrl || 'http://localhost:11434'}`,
    `customUrl  ${config.customBaseUrl || '(not set)'}`,
  ]);
  console.log();
}

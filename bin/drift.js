#!/usr/bin/env node
import path from 'path';
import { loadConfig, saveConfig, runConfigWizard, showConfig, resetConfig } from '../src/config.js';
import { startSession } from '../src/agent.js';
import { getLatestSessionId, loadSession } from '../src/sessions.js';
import * as ui from '../src/ui.js';

const VERSION = '1.0.0';

// ─── Arg parsing ──────────────────────────────────────────────────────────────

const args = process.argv.slice(2);

function hasFlag(flag) { return args.includes(flag); }
function getFlag(flag) {
  const i = args.indexOf(flag);
  return i !== -1 && args[i + 1] ? args[i + 1] : null;
}

// drift --version
if (hasFlag('--version') || hasFlag('-v')) {
  process.stdout.write(`drift v${VERSION}\n`);
  process.exit(0);
}

// drift --help
if (hasFlag('--help') || hasFlag('-h')) {
  console.log(`
  ${ui.brand('drift')} v${VERSION} — a lightweight terminal coding agent

  ${ui.muted('Usage:')}
    drift                        open interactive session
    drift "message"              start session with initial prompt
    drift -p, --prompt <text>    one-shot query (raw output)
    drift -c, --continue         resume most recent session
    drift -r, --resume <id>      resume session by ID or name
    drift --model <model>        override model for this session
    drift --version              print version
    drift --help                 show this help

  ${ui.muted('Interaction:')}
    cat file | drift -p "query"  process piped content

  ${ui.muted('Config & Auth:')}
    drift config                 interactive setup wizard
    drift config --show          print current config
    drift auth login             alias for setup wizard
    drift auth status            show config status
    drift config --reset         wipe config, sessions, and memory

  ${ui.muted('Providers:')} Anthropic · OpenAI · Ollama · Mistral · Groq · Cohere · custom
  `);
  process.exit(0);
}

// ─── Subcommands ──────────────────────────────────────────────────────────────

const cmd = args[0];

if (cmd === 'config' || cmd === 'auth' || cmd === 'setup') {
  const subArgs = args.slice(1);

  if (subArgs.includes('--reset')) {
    const rl = (await import('readline')).createInterface({ input: process.stdin, output: process.stdout });
    rl.question(ui.amber('  ⚠  This will delete all config, history, and memory. Sure? (y/n) '), answer => {
      rl.close();
      if (answer.trim().toLowerCase() === 'y') {
        resetConfig();
        // Clear sessions dir too? (Logic in resetConfig or here)
        ui.printSuccess('Drift has been reset.');
      } else {
        ui.printError('Cancelled.');
      }
      process.exit(0);
    });
  } else if (subArgs.includes('--show') || subArgs.includes('status')) {
    await showConfig();
    process.exit(0);
  } else {
    // Interactive wizard for 'config', 'setup', and 'auth login'
    await runConfigWizard();
    process.exit(0);
  }
}

// ─── Main session ─────────────────────────────────────────────────────────────

// Load config — prompt for setup if missing
let config = loadConfig();
if (!config) {
  console.log();
  process.stdout.write(ui.brand('  ⬡ ') + 'No config found. Let\'s set up Drift.\n\n');
  await runConfigWizard();
  config = loadConfig();
  if (!config) {
    ui.printError('Setup failed. Run `drift config` to try again.');
    process.exit(1);
  }
  console.log();
}

// ─── Session Initialization ──────────────────────────────────────────────────

// 1. Resolve flag-based overrides
const modelOverride = getFlag('--model');
if (modelOverride) {
  config = { ...config, model: modelOverride };
}

const isOneShot = hasFlag('-p') || hasFlag('--prompt');
const isContinue = hasFlag('-c') || hasFlag('--continue');
const resumeId = getFlag('-r') || getFlag('--resume');

// 2. Load/Load latest session if requested
let initialMessages = [];
let sessionId = `session_${Date.now()}`;

if (isContinue) {
  const latest = getLatestSessionId();
  if (latest) {
    const sessionData = loadSession(latest);
    if (sessionData) {
      sessionId = latest;
      initialMessages = sessionData.messages;
      ui.printAction(`Continuing session: ${ui.muted(latest)}`);
    }
  }
} else if (resumeId) {
  const sessionData = loadSession(resumeId);
  if (sessionData) {
    sessionId = resumeId;
    initialMessages = sessionData.messages;
    ui.printAction(`Resumed session: ${ui.muted(resumeId)}`);
  } else {
    ui.printError(`Session not found: ${resumeId}`);
    process.exit(1);
  }
}

// 3. Stdin Handling (for piping)
async function getStdin() {
  if (process.stdin.isTTY) return null;
  let data = '';
  for await (const chunk of process.stdin) data += chunk;
  return data.trim();
}

const pipedInput = await getStdin();

// 4. Initial Prompt (positional or -p)
const promptArg = getFlag('-p') || getFlag('--prompt');
const positionalArgs = args.filter(a => !a.startsWith('-') && !['config', 'auth', 'setup'].includes(a));
const initialPromptParts = [];
if (pipedInput) initialPromptParts.push(`CONTEXT FROM STDIN:\n${pipedInput}`);
if (promptArg) initialPromptParts.push(promptArg);
if (positionalArgs.length > 0) initialPromptParts.push(positionalArgs.join(' '));

const initialMessage = initialPromptParts.join('\n\n').trim() || null;

// Start the session
await startSession(config, {
  cwd: process.cwd(),
  sessionId,
  initialMessages,
  initialMessage,
  oneShot: isOneShot
});

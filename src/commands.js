import readline from 'readline';
import { getAllMemory, getMemory, deleteMemory, clearMemory } from './memory.js';
import { listSkills } from './skills.js';
import { getModelTier } from './prompt.js';
import { providerLabel } from './providers.js';
import { listSessions, loadSession, saveSession, deleteSession } from './sessions.js';
import * as ui from './ui.js';
import { saveConfig, runConfigWizard } from './config.js';

// ─── Slash command registry ───────────────────────────────────────────────────

/**
 * handleSlashCommand(input, session) → { handled: bool, exit: bool, passthrough: string|null }
 *
 * session = { config, messages, cwd, loadedSkills, sessionCwd }
 * Returns { handled: true } if consumed locally.
 * Returns { handled: false } if the LLM should handle it (e.g. /review, /fix, /explain).
 * Returns { exit: true } to end the session.
 */
export async function handleSlashCommand(input, session) {
  const trimmed = input.trim();
  if (!trimmed.startsWith('/')) return { handled: false };

  const spaceIdx = trimmed.indexOf(' ');
  const cmd = spaceIdx === -1 ? trimmed : trimmed.slice(0, spaceIdx);
  const args = spaceIdx === -1 ? '' : trimmed.slice(spaceIdx + 1).trim();

  switch (cmd) {
    case '/help':     cmdHelp();                         return { handled: true };
    case '/status':
    case '/settings':   cmdStatus(session);               return { handled: true };
    case '/config':     await runConfigWizard();          return { handled: true };
    case '/btw':        return { handled: true, sideQuery: args };
    case '/memory':   cmdMemory();                      return { handled: true };
    case '/forget':   cmdForget(args);                  return { handled: true };
    case '/clear':
    case '/reset':
    case '/new':      return await cmdClear(session);
    case '/model':    cmdModel(session, args);          return { handled: true };
    case '/skills':   cmdSkills();                      return { handled: true };
    case '/exit':
    case '/quit':     cmdExit();                        return { handled: true, exit: true };
    case '/compact':  cmdCompact(session);              return { handled: true };
    case '/rename':   cmdRename(session, args);         return { handled: true };
    case '/resume':
    case '/continue': cmdResume(session, args);         return { handled: true };
    case '/sessions': cmdSessions();                    return { handled: true };
    case '/cost':
    case '/stats':    cmdStats(session);                return { handled: true };

    // Placeholders for advanced Claude Code features
    case '/mcp':
    case '/sandbox':
    case '/mobile':
    case '/remote-control':
    case '/rc':
    case '/voice':
    case '/vim':
    case '/permissions':
    case '/plugins':
      ui.printWarning(`The ${cmd} command is not yet available in Drift. Coming soon!`);
      return { handled: true };

    // These get passed to the LLM with full context
    case '/review':
    case '/explain':
    case '/fix':
    case '/run':
    case '/test':
    case '/build':
    case '/ls':
    case '/read':
    case '/diff':
    case '/skill':
    case '/init':
    case '/plan':
      return { handled: false }; // Let the LLM handle these

    default:
      ui.printError(`Unknown command: ${cmd}. Type /help to see available commands.`);
      return { handled: true };
  }
}

// ─── Local command implementations ───────────────────────────────────────────

function cmdHelp() {
  console.log();
  ui.box('Drift commands', [
    '/help          show this menu',
    '/status        show current project context',
    '/config        open interactive setup wizard',
    '/btw <question>ask a non-persistent side question',
    '/model [name]  show or change the current model',
    '/compact       compact conversation to save tokens',
    '/clear         clear session context (aliased to /reset, /new)',
    '/resume [id]   resume a previous session (aliased to /continue)',
    '/sessions      list your saved sessions',
    '/rename [name] rename the current session',
    '/memory        show everything Drift remembers',
    '/forget <key>  delete a memory key',
    '/stats         show token usage and cost (aliased to /cost)',
    '',
    'AI Assistant commands:',
    '/review <file> full code review of a file',
    '/explain <file>explain what a file does',
    '/fix <file>    find and fix issues in a file',
    '/ls [path]     list directory contents',
    '/read <file>   read and display a file',
    '/diff <file>   show recent changes to a file',
    '/plan [task]   enter planning mode',
    '/init          set up a new project context',
    '',
    '/exit          end the session (aliased to /quit)',
  ]);
  console.log();
}

function cmdStatus(session) {
  const { config, loadedSkills } = session;
  const tier = getModelTier(config.model);
  const tierStr = `${tier} ${ui.tierBadge(tier).replace(/\s+/g, ' ').trim()}`;

  const projectName = getMemory('project_name') || ui.muted('not set');
  const projectRoot = getMemory('project_root') || ui.muted('not set');
  const projectLang = getMemory('project_lang') || ui.muted('not set');
  const skillsStr   = loadedSkills.length > 0 ? loadedSkills.join(', ') : ui.muted('none');

  console.log();
  ui.box('Session', [
    `project   ${projectName}`,
    `root      ${projectRoot}`,
    `language  ${projectLang}`,
    `model     ${config.model}`,
    `tier      ${tier}`,
    `provider  ${providerLabel(config.provider)}`,
    `cwd       ${session.cwd}`,
    `skills    ${skillsStr}`,
  ]);
  console.log();
}

function cmdMemory() {
  const mem = getAllMemory();
  const keys = Object.keys(mem);
  console.log();
  if (keys.length === 0) {
    process.stdout.write(ui.muted("  Nothing stored yet. I'll remember things as we work.\n\n"));
    return;
  }
  const lines = keys.map(k => `${k.padEnd(20)} ${mem[k]}`);
  ui.box('Memory', lines);
  console.log();
}

function cmdForget(key) {
  if (!key) {
    ui.printError('Usage: /forget <key>');
    return;
  }
  const deleted = deleteMemory(key);
  if (deleted) {
    ui.printSuccess(`Forgot ${key}.`);
  } else {
    ui.printError(`No memory key '${key}' found.`);
  }
  console.log();
}

async function cmdClear(session) {
  const answer = await askQuestion('  This will clear all session memory. Sure? (y/n) ');
  if (answer.trim().toLowerCase() !== 'y') {
    ui.printError('Cancelled.');
    return { handled: true };
  }
  clearMemory();
  session.messages.length = 0;
  session.loadedSkills.length = 0;
  ui.printSuccess('Session cleared.');
  console.log();
  return { handled: true };
}

function cmdModel(session, newModel) {
  const { config } = session;
  if (newModel) {
    config.model = newModel;
    saveConfig(config);
    ui.printSuccess(`Model updated to: ${ui.bold(newModel)}`);
  }

  const tier = getModelTier(config.model);
  const badge = ui.tierBadge(tier);
  console.log();
  ui.box('Model', [
    `name      ${config.model}`,
    `tier      ${tier}  ${badge.replace(/\s+/g, ' ').trim()}`,
    `provider  ${providerLabel(config.provider)}`,
    `via       ${config.provider === 'ollama'
      ? (config.ollamaBaseUrl || 'http://localhost:11434')
      : config.provider === 'custom'
      ? (config.customBaseUrl || 'custom endpoint')
      : 'cloud API'}`,
  ]);
  console.log();
}

function cmdSessions() {
  const sessions = listSessions();
  console.log();
  if (sessions.length === 0) {
    ui.printWarning('No saved sessions found.');
    return;
  }
  const lines = sessions.map(s => {
    const date = s.mtime.toLocaleString().split(',')[0];
    return `${s.id.padEnd(25)} ${date}`;
  });
  ui.box('Sessions', lines);
  console.log();
}

async function cmdResume(session, id) {
  if (!id) {
    ui.printError('Usage: /resume [session_id]');
    cmdSessions();
    return;
  }
  const data = loadSession(id);
  if (!data) {
    ui.printError(`Session not found: ${id}`);
    return;
  }
  session.sessionId = id;
  session.messages = data.messages;
  ui.printSuccess(`Resumed session: ${id} (${data.messages.length} messages)`);
}

function cmdRename(session, newName) {
  if (!newName) {
    ui.printError('Usage: /rename [new_name]');
    return;
  }
  const oldId = session.sessionId;
  if (oldId) {
    deleteSession(oldId);
  }
  session.sessionId = newName;
  saveSession(newName, session.messages);
  ui.printSuccess(`Session renamed to: ${newName}`);
}

function cmdCompact(session) {
  if (session.messages.length < 4) {
    ui.printWarning('Conversation is already compact.');
    return;
  }
  // Keep system prompt (implicit) and last few turns
  const kept = session.messages.slice(-4);
  session.messages = kept;
  ui.printSuccess('Conversation compacted. Early history truncated.');
}

function cmdStats(session) {
  const msgCount = session.messages.length;
  const wordCount = session.messages.reduce((sum, m) => sum + m.content.split(' ').length, 0);
  console.log();
  ui.box('Session Stats', [
    `messages    ${msgCount}`,
    `words       ~${wordCount}`,
    `estimated   ${Math.round(wordCount * 1.3)} tokens`,
    `cost        $${(wordCount * 0.00001).toFixed(4)} (estimated)`,
  ]);
  console.log();
}

function cmdSkills() {
  const skills = listSkills();
  const SKILL_DESC = {
    docx:              'Word documents',
    xlsx:              'Spreadsheets',
    pdf:               'PDF creation',
    'pdf-reading':     'PDF reading',
    pptx:              'Presentations',
    'file-reading':    'File type router',
    'frontend-design': 'Web UI components',
  };

  const lines = [];
  for (const name of skills.public) {
    lines.push(`public/${name.padEnd(16)} ${SKILL_DESC[name] || ''}`);
  }
  if (skills.user.length > 0) {
    if (lines.length) lines.push('');
    for (const name of skills.user) {
      lines.push(`user/${name.padEnd(19)} custom skill`);
    }
  }
  if (lines.length === 0) {
    lines.push(ui.muted('No skills found. Place SKILL.md files in ~/.drift/skills/'));
  }

  console.log();
  ui.box('Available skills', lines);
  console.log();
}

function cmdExit() {
  ui.printSignOff();
}

// ─── Metadata for searching ───────────────────────────────────────────────────

export function getSlashCommands() {
  return [
    { name: '/help',    desc: 'show available commands', priority: 10 },
    { name: '/btw',     desc: 'ask a side question (non-persistent)', priority: 9.5 },
    { name: '/clear',   desc: 'reset session context', priority: 9 },
    { name: '/review',  desc: 'full code review of a file', priority: 8 },
    { name: '/explain', desc: 'explain what a file does', priority: 7 },
    { name: '/fix',     desc: 'find and fix issues in a file', priority: 6 },
    { name: '/model',   desc: 'change the AI model', priority: 5 },
    { name: '/status',  desc: 'show project context', priority: 4 },
    { name: '/ls',      desc: 'list directory contents', priority: 3 },
    { name: '/read',    desc: 'read and display a file', priority: 2 },
    { name: '/compact', desc: 'compact history to save tokens', priority: 1 },
    { name: '/sessions',desc: 'list your saved sessions', priority: 0 },
    { name: '/resume',  desc: 'resume a previous session', priority: 0 },
    { name: '/rename',  desc: 'rename the current session', priority: 0 },
    { name: '/memory',  desc: 'show what Drift remembers', priority: 0 },
    { name: '/stats',   desc: 'show usage and cost', priority: 0 },
    { name: '/skills',  desc: 'list available skills', priority: 0 },
    { name: '/init',    desc: 'initialize project context', priority: 0 },
    { name: '/diff',    desc: 'show changes to a file', priority: 0 },
    { name: '/plan',    desc: 'enter planning mode', priority: 0 },
    { name: '/exit',    desc: 'end the session', priority: 0 },
  ].sort((a, b) => b.priority - a.priority);
}

// ─── Utility ──────────────────────────────────────────────────────────────────
function askQuestion(question) {
  return new Promise(resolve => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(question, answer => {
      rl.close();
      resolve(answer);
    });
  });
}

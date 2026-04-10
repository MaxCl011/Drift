import readline from 'readline';
import { chatStream } from './providers.js';
import { buildSystemPrompt } from './prompt.js';
import { TOOL_MAP, parseToolCalls } from './tools.js';
import { handleSlashCommand, getSlashCommands } from './commands.js';
import { findSkillsDir } from './skills.js';
import { saveSession } from './sessions.js';
import * as ui from './ui.js';

// ─── Tool executor ────────────────────────────────────────────────────────────

async function executeTool(toolName, params, session) {
  const fn = TOOL_MAP[toolName];
  if (!fn) return `ERROR: Unknown tool: ${toolName}`;

  const skillsDir = findSkillsDir();
  try {
    if (toolName === 'load_skill') {
      const result = await fn(params, skillsDir);
      if (!result.startsWith('ERROR')) {
        const skillName = params.skill_path || params.path || 'unknown';
        if (!session.loadedSkills.includes(skillName)) {
          session.loadedSkills.push(skillName);
        }
      }
      return result;
    }
    return await fn(params, session.cwd);
  } catch (err) {
    return `ERROR: ${err.message}`;
  }
}

// ─── Streaming response with inline tool dispatch ─────────────────────────────
/**
 * Streams a response from the LLM.
 * Hides raw [TOOL]...[/TOOL] blocks from output.
 * Shows → action lines when tool calls are detected.
 * Executes tools and injects results back as context.
 * Returns the final assistant message text (with tool blocks stripped).
 */
async function streamAndDispatch(config, messages, systemPrompt, session) {
  let fullText = '';
  let displayBuffer = '';
  let inToolBlock = false;
  let toolBlockBuffer = '';

  process.stdout.write('\n');

  try {
    for await (const chunk of chatStream(config, messages, systemPrompt)) {
      fullText += chunk;

      if (!inToolBlock) {
        displayBuffer += chunk;
        
        // Sanitize display buffer as we stream
        const toolStart = displayBuffer.indexOf('[TOOL]');
        if (toolStart !== -1) {
          // Print everything before [TOOL], sanitized
          const before = displayBuffer.slice(0, toolStart);
          if (before) {
            const cleanBefore = sanitizeModelOutput(before);
            if (cleanBefore) ui.printModelOutput(cleanBefore);
          }
          displayBuffer = '';
          inToolBlock = true;
          toolBlockBuffer = fullText.slice(fullText.lastIndexOf('[TOOL]'));
        }
      } else {
        toolBlockBuffer = fullText.slice(fullText.lastIndexOf('[TOOL]'));

        // Check if we've closed the tool block
        if (toolBlockBuffer.includes('[/TOOL]')) {
          inToolBlock = false;
          toolBlockBuffer = '';
        }
      }

      // If not in a tool block, stream display buffer
      if (!inToolBlock && displayBuffer) {
        ui.streamModelOutput(displayBuffer);
        displayBuffer = '';
      }
    }

    // Flush any remaining display content
    // If the stream ends and we are STILL in a tool block, it means the model
    // likely hallucinated a [TOOL] tag or failed to close it. Flush the buffer.
    if (displayBuffer || toolBlockBuffer) {
      const remaining = displayBuffer + toolBlockBuffer;
      const cleanRemaining = sanitizeModelOutput(remaining);
      if (cleanRemaining) {
        if (session.oneShot) {
          ui.streamModelOutput(cleanRemaining);
        } else {
          ui.printModelOutput(cleanRemaining);
        }
      }
    }

  } catch (err) {
    process.stdout.write('\n');
    ui.printError(`Stream error: ${err.message}`);
    return fullText;
  }

  process.stdout.write('\n');
  return fullText;
}

// ─── Agent turn ───────────────────────────────────────────────────────────────
/**
 * Run one full agent turn (may involve multiple tool call rounds).
 */
async function agentTurn(userInput, session) {
  const { config, messages } = session;
  const systemPrompt = buildSystemPrompt(config.model);

  // Add user message
  messages.push({ role: 'user', content: userInput });

  let round = 0;
  const MAX_ROUNDS = 8; // prevent infinite tool loops

  while (round < MAX_ROUNDS) {
    round++;

    // Stream response
    const rawResponse = await streamAndDispatch(config, messages, systemPrompt, session);

    // Add assistant message to history
    messages.push({ role: 'assistant', content: rawResponse });

    // Parse tool calls
    const toolCalls = parseToolCalls(rawResponse);
    if (toolCalls.length === 0) break; // No tools — done

    // Execute tools and collect results
    const toolResults = [];
    for (const { toolName, params, rawBlock } of toolCalls) {
      const actionLabel = formatActionLabel(toolName, params);
      ui.printAction(actionLabel);

      const result = await executeTool(toolName, params, session);

      // Show result feedback
      if (result.startsWith('ERROR:')) {
        ui.printError(result.replace('ERROR: ', ''));
      } else {
        ui.printSuccess(formatSuccessLabel(toolName, params, result));
      }

      toolResults.push(`[TOOL_RESULT] ${toolName}\n${result}\n[/TOOL_RESULT]`);
    }

    // Inject tool results as a user message and loop
    const resultsMessage = toolResults.join('\n\n');
    messages.push({ role: 'user', content: resultsMessage });
  }

  // Save session state after each turn
  if (session.sessionId && !session.oneShot) {
    saveSession(session.sessionId, session.messages);
  }

  if (round >= MAX_ROUNDS) {
    ui.printWarning('Maximum tool call rounds reached. Stopping.');
  }
}

/**
 * Strips model hallucinations that mimic Drift's UI.
 */
function sanitizeModelOutput(text) {
  return text
    .split('\n')
    .filter(line => {
      const trimmed = line.trim();
      // Remove lines starting with action/success markers if they look like Drift UI
      if (trimmed.startsWith('→ ') || trimmed.startsWith('✓ ')) return false;
      // Remove welcome mascot fragments
      if (trimmed.includes('⬡') || trimmed.includes('/ \\') || trimmed.includes('╰───╯')) return false;
      // Remove terminal prompt fragments
      if (trimmed.includes('drift ❯')) return false;
      return true;
    })
    .join('\n');
}

/**
 * Run a "side-question" turn.
 * Does NOT persist the question or answer to the session history.
 */
async function sideTurn(query, session) {
  const { config, messages } = session;
  const systemPrompt = buildSystemPrompt(config.model);
  
  // Create a temporary history for this turn only
  // Truncate to last 5 messages to keep it fast on small models
  const truncatedHistory = messages.slice(-5);
  
  const tempMessages = [
    ...truncatedHistory,
    { role: 'user', content: `[SIDE_QUESTION] ${query}\n\nSTRICT INSTRUCTION: Be extremely brief. Do not use tools unless necessary. No intro/outro text.` }
  ];

  ui.printAction(`Side query: ${ui.muted(query)}`);
  
  // Standard stream with tools allowed (but results not saved)
  const rawResponse = await streamAndDispatch(config, tempMessages, systemPrompt, session);
  
  // We do NOT push to session.messages or save session.
  ui.printSuccess('Side response complete. Not saved to history.');
}

// ─── Action label helpers ─────────────────────────────────────────────────────

function formatActionLabel(toolName, params) {
  switch (toolName) {
    case 'read_file':   return `Reading ${params.path || '...'}`;
    case 'write_file':  return `Writing ${params.path || '...'}`;
    case 'edit_file':   return `Editing ${params.path || '...'}`;
    case 'run_command': return `Running ${params.command || '...'}`;
    case 'list_dir':    return `Listing ${params.path || '.'}`;
    case 'remember':    return `Remembering ${params.key}: ${params.value}`;
    case 'recall':      return `Recalling ${params.key}`;
    case 'load_skill':  return `Loading ${params.skill_path || ''} skill...`;
    default:            return `Calling ${toolName}...`;
  }
}

function formatSuccessLabel(toolName, params, result) {
  switch (toolName) {
    case 'read_file': {
      const match = result.match(/^\[(\d+) lines\]/);
      return match ? `Read ${match[1]} lines.` : 'File read.';
    }
    case 'write_file': return `Written to ${params.path}.`;
    case 'edit_file':  return `Updated ${params.path}.`;
    case 'run_command': {
      const lines = result.split('\n').length;
      return `Command done — ${lines} line(s) of output.`;
    }
    case 'list_dir':   return 'Directory listed.';
    case 'remember':   return `Got it — ${params.key}: ${params.value}`;
    case 'recall':     return `${params.key} = ${result.replace(/^.+ = /, '')}`;
    case 'load_skill': return 'Skill loaded.';
    default:           return 'Done.';
  }
}

// ─── REPL loop ────────────────────────────────────────────────────────────────

export async function startSession(config, opts = {}) {
  const session = {
    config,
    messages: opts.initialMessages || [],
    cwd: opts.cwd || process.cwd(),
    loadedSkills: [],
    sessionId: opts.sessionId,
    oneShot: opts.oneShot
  };

  if (!session.oneShot) {
    ui.printWelcome();
  }

  // One-shot or initial prompt
  if (opts.initialMessage) {
    await agentTurn(opts.initialMessage, session);
    if (session.oneShot) {
      process.exit(0);
    }
  }

  // Set up readline REPL with native TAB completion
  const commands = getSlashCommands().map(c => c.name);
  
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    prompt: ui.promptStr(),
    historySize: 100,
    terminal: process.platform !== 'win32', // Fix for duplication on Windows
    completer: (line) => {
      const hits = commands.filter(c => c.startsWith(line));
      return [hits.length ? hits : commands.filter(c => line.startsWith('/') && c.includes(line.slice(1))), line];
    }
  });

  rl.prompt();

  rl.on('line', async (line) => {
    const input = line.trim();
    if (!input) { rl.prompt(); return; }

    // Handle slash commands
    if (input.startsWith('/')) {
      const result = await handleSlashCommand(input, session);
      if (result.exit) {
        rl.close();
        process.exit(0);
      }
      if (result.sideQuery) {
        await sideTurn(result.sideQuery, session);
      } else if (!result.handled) {
        // Pass through to LLM
        await agentTurn(input, session);
      }
    } else {
      await agentTurn(input, session);
    }

    ui.separator();
    rl.prompt();
  });

  rl.on('close', () => {
    // Ctrl+D
    ui.printSignOff();
    process.exit(0);
  });

  // Ctrl+C: show prompt again instead of exiting
  rl.on('SIGINT', () => {
    process.stdout.write('\n');
    rl.prompt();
  });
}

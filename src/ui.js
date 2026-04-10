import chalk from 'chalk';

// ─── Color palette ───────────────────────────────────────────────────────────
export const brand  = chalk.hex('#00d9ff');   // neon blue — Drift brand
export const green  = chalk.hex('#4ade80');   // ✓ success
export const red    = chalk.hex('#f87171');   // ✗ error
export const amber  = chalk.hex('#fbbf24');   // ⚠ warning
export const muted  = chalk.hex('#4b5563');   // dimmed / secondary
export const code   = chalk.hex('#a5f3fc');   // cyan — inline code
export const dim    = chalk.dim;
export const bold   = chalk.bold;
export const white  = chalk.white;
export const cyan   = chalk.cyan;

// ─── Prompt ──────────────────────────────────────────────────────────────────
export function promptStr() {
  return brand('drift') + muted(' ❯ ');
}

// ─── Welcome / sign-off ──────────────────────────────────────────────────────
const MASCOT = `
     ${brand('⬡')}
    ${brand('/ \\')}
   ${brand('╰───╯')}
`;

export function printWelcome() {
  process.stdout.write(MASCOT);
  process.stdout.write(brand('  Drift ') + green('ready') + '\n');
  process.stdout.write(muted('  Type /help to see what I can do.\n'));
  console.log();
}

export function printSignOff() {
  console.log();
  process.stdout.write(brand('  ⬡ Drift  ') + muted('signing off.\n'));
  console.log();
}

// ─── Action / status lines ───────────────────────────────────────────────────
export function printAction(msg) {
  process.stdout.write(muted('  → ') + muted(msg) + '\n');
}

export function printSuccess(msg) {
  process.stdout.write(green('  ✓ ') + msg + '\n');
}

export function printError(msg) {
  process.stdout.write(red('  ✗ ') + msg + '\n');
}

export function printWarning(msg) {
  process.stdout.write(amber('  ⚠  ') + msg + '\n');
}

export function printThinking() {
  process.stdout.write(brand('  ⬡ ') + muted('thinking...\n'));
}

// ─── Box drawing ─────────────────────────────────────────────────────────────
const BOX_WIDTH = 50;

function stripAnsi(str) {
  return str.replace(/\x1b\[[0-9;]*m/g, '');
}

function padLine(content, width) {
  const visible = stripAnsi(content).length;
  return content + ' '.repeat(Math.max(0, width - visible));
}

export function box(title, lines) {
  const inner = BOX_WIDTH - 4; // space between │ chars minus 2 spaces padding each side
  const titleStr = title ? `─ ${title} ` : '─';
  const topFill = '─'.repeat(Math.max(0, BOX_WIDTH - titleStr.length - 2));

  process.stdout.write(muted(`  ╭${titleStr}${topFill}╮\n`));
  for (const line of lines) {
    if (line === '') {
      process.stdout.write(muted('  │' + ' '.repeat(BOX_WIDTH - 2) + '│\n'));
    } else {
      const display = padLine('  ' + line, inner + 2);
      process.stdout.write(muted('  │') + display + muted('│\n'));
    }
  }
  process.stdout.write(muted('  ╰' + '─'.repeat(BOX_WIDTH - 2) + '╯\n'));
}

// ─── Tier badge ──────────────────────────────────────────────────────────────
export function tierBadge(tier) {
  const badges = {
    SMALL:  muted('  [SMALL]   ') + muted('●') + dim('○○'),
    MEDIUM: muted('  [MEDIUM]  ') + muted('●●') + dim('○'),
    LARGE:  muted('  [LARGE]   ') + muted('●●●'),
  };
  return badges[tier] ?? badges.MEDIUM;
}

// ─── Separator ───────────────────────────────────────────────────────────────
export function separator() {
  process.stdout.write(muted('  ' + '─'.repeat(BOX_WIDTH - 2) + '\n'));
}

// ─── Print model output (handles → ✓ ✗ ⚠ lines) ──────────────────────────
export function streamModelOutput(text) {
  process.stdout.write(text);
}

export function printModelOutput(text) {
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const isLast = i === lines.length - 1;
    
    if (line.startsWith('  → ') || line.startsWith('→ ')) {
      process.stdout.write(muted(line));
    } else if (line.startsWith('  ✓ ') || line.startsWith('✓ ')) {
      process.stdout.write(green(line));
    } else if (line.startsWith('  ✗ ') || line.startsWith('✗ ')) {
      process.stdout.write(red(line));
    } else if (line.startsWith('  ⚠') || line.startsWith('⚠')) {
      process.stdout.write(amber(line));
    } else if (line.startsWith('  ╭') || line.startsWith('  ╰') || line.startsWith('  │')) {
      process.stdout.write(muted(line));
    } else {
      process.stdout.write(line);
    }
    
    if (!isLast || text.endsWith('\n')) {
      process.stdout.write('\n');
    }
  }
}

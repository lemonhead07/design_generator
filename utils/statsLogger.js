const fs = require('fs').promises;
const path = require('path');

const STATS_DIR = path.join(__dirname, '..', 'stats');
const HISTORY_FILE = path.join(STATS_DIR, 'history.jsonl');
const MAX_HISTORY = parseInt(process.env.STATS_MAX_HISTORY || '1000', 10) || 1000;

async function ensureStatsDir() {
  await fs.mkdir(STATS_DIR, { recursive: true });
}

function trimHistoryIfNeeded(lines) {
  if (!MAX_HISTORY || MAX_HISTORY <= 0) {
    return lines;
  }

  if (lines.length <= MAX_HISTORY) {
    return lines;
  }

  return lines.slice(lines.length - MAX_HISTORY);
}

async function recordGenerationStat(entry) {
  if (!entry || typeof entry !== 'object') {
    throw new Error('Invalid stat entry provided');
  }

  await ensureStatsDir();
  const serialized = JSON.stringify(entry);
  await fs.appendFile(HISTORY_FILE, `${serialized}\n`, 'utf8');

  try {
    const data = await fs.readFile(HISTORY_FILE, 'utf8');
    const lines = data.split('\n').filter(Boolean);
  const trimmed = trimHistoryIfNeeded(lines);
    if (trimmed.length !== lines.length) {
      await fs.writeFile(HISTORY_FILE, `${trimmed.join('\n')}\n`, 'utf8');
    }
  } catch (error) {
    console.warn('Failed to trim stats history:', error.message);
  }
}

async function readStats(limit = 50) {
  try {
    await ensureStatsDir();
    const data = await fs.readFile(HISTORY_FILE, 'utf8');
    const lines = data.split('\n').filter(Boolean);
    const parsed = [];

    for (let i = lines.length - 1; i >= 0 && parsed.length < limit; i -= 1) {
      const line = lines[i];
      try {
        parsed.push(JSON.parse(line));
      } catch (error) {
        console.warn('Skipping invalid stats entry:', error.message);
      }
    }

    return parsed;
  } catch (error) {
    if (error.code === 'ENOENT') {
      return [];
    }
    console.error('Failed to read stats history:', error);
    throw error;
  }
}

module.exports = {
  recordGenerationStat,
  readStats
};

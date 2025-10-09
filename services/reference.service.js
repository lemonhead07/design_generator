const OpenAI = require('openai');
const fs = require('fs').promises;
const fssync = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

// p-limit is ESM-only, so we'll implement a simple concurrent limiter
function createConcurrencyLimiter(limit) {
  let running = 0;
  const queue = [];

  return async function runTask(fn) {
    while (running >= limit) {
      await new Promise(resolve => queue.push(resolve));
    }
    running++;
    try {
      return await fn();
    } finally {
      running--;
      const resolve = queue.shift();
      if (resolve) resolve();
    }
  };
}

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

const UPLOAD_BASE_DIR = path.join(__dirname, '..', 'uploads');
const TMP_UPLOAD_DIR = path.join(UPLOAD_BASE_DIR, '_tmp');

const DEFAULT_ANALYSIS_MODEL = process.env.REFERENCE_ANALYSIS_MODEL
  || process.env.CONTEXT_MODEL
  || 'gpt-4.1-mini';
const parsedConcurrency = parseInt(process.env.REFERENCE_ANALYSIS_CONCURRENCY, 10);
const ANALYSIS_CONCURRENCY = Number.isFinite(parsedConcurrency) && parsedConcurrency > 0
  ? parsedConcurrency
  : 2;

function ensureSyncDir(dir) {
  if (!fssync.existsSync(dir)) {
    fssync.mkdirSync(dir, { recursive: true });
  }
}

async function ensureUploadDirs() {
  ensureSyncDir(UPLOAD_BASE_DIR);
  ensureSyncDir(TMP_UPLOAD_DIR);
}

function sanitizeFilename(originalName, index) {
  const extension = path.extname(originalName || '').toLowerCase() || '.png';
  const baseName = (originalName || `reference_${index}`)
    .replace(/[^a-z0-9]+/gi, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48)
    || `reference_${index}`;
  return `${baseName}_${Date.now()}${extension}`;
}

function detectMimeType(file) {
  if (file.mimetype) return file.mimetype;
  const ext = path.extname(file.originalname || '').toLowerCase();
  switch (ext) {
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.webp':
      return 'image/webp';
    case '.gif':
      return 'image/gif';
    default:
      return 'image/png';
  }
}

function extractResponseText(response) {
  if (!response) return '';
  if (typeof response.output_text === 'string') {
    return response.output_text;
  }
  if (Array.isArray(response.output)) {
    return response.output
      .map((item) => {
        if (!item || !Array.isArray(item.content)) return '';
        return item.content
          .map((chunk) => chunk.text || '')
          .join('');
      })
      .join('');
  }
  const choice = response.choices?.[0];
  if (choice?.message?.content) {
    if (Array.isArray(choice.message.content)) {
      return choice.message.content.map((part) => part.text || '').join('');
    }
    return choice.message.content;
  }
  return '';
}

async function describeImageWithModel(file, options = {}) {
  const model = options.model || DEFAULT_ANALYSIS_MODEL;
  const mimeType = detectMimeType(file);
  const prompt = options.prompt || `You are extracting recurring characters and stylistic cues from reference imagery for apparel graphics. 
Return JSON adhering to this schema:
{
  "title": string, // short label for this frame
  "primarySubjects": [string],
  "visualDescriptors": [string], // style, medium, traits
  "characterNotes": [string],
  "composition": string,
  "colorPalette": [string],
  "lighting": string,
  "mood": string,
  "promptAugmentations": [string] // ready-to-use prompt fragments referencing this image
}`;

  const buffer = await fs.readFile(file.path);
  const base64 = buffer.toString('base64');

  const response = await openai.responses.create({
    model,
    input: [
      {
        role: 'user',
        content: [
          { type: 'input_text', text: prompt },
          { type: 'input_image', image_url: `data:${mimeType};base64,${base64}` }
        ]
      }
    ],
    text: { format: { type: 'json_object' } }
  });

  const text = extractResponseText(response);
  if (!text) {
    throw new Error('Empty response from reference analysis');
  }

  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`Failed to parse reference analysis JSON: ${error.message}`);
  }
}

async function synthesizeCombinedInsights(theme, perImageInsights, options = {}) {
  if (!perImageInsights.length) {
    return null;
  }

  const model = options.model || DEFAULT_ANALYSIS_MODEL;

  const prompt = `You are creating continuity guidance for generative imagery. Given the parsed JSON analyses of reference frames, merge them into a single brief that keeps recurring characters consistent.
Theme: ${theme || 'N/A'}

Analyses JSON:
${JSON.stringify(perImageInsights)}

Return JSON with this shape:
{
  "boardSummary": string,
  "recurringCharacters": [string],
  "styleDirectives": [string],
  "continuityNotes": [string],
  "keywords": [string],
  "promptDirectives": [string]
}`;

  const completion = await openai.chat.completions.create({
    model,
    messages: [
      {
        role: 'system',
        content: 'You merge art reference notes into concise continuity guidance.'
      },
      {
        role: 'user',
        content: prompt
      }
    ],
    response_format: { type: 'json_object' }
  });

  const raw = completion.choices?.[0]?.message?.content;
  if (!raw) {
    return null;
  }
  try {
    return JSON.parse(raw);
  } catch (error) {
    return null;
  }
}

async function writeAnalysisPayload(directory, payload) {
  const outputPath = path.join(directory, 'analysis.json');
  await fs.writeFile(outputPath, JSON.stringify(payload, null, 2));
}

async function analyzeReferenceFiles(files, options = {}) {
  if (!Array.isArray(files) || !files.length) {
    throw new Error('No reference files received');
  }

  await ensureUploadDirs();

  const theme = options.theme || '';
  const setId = `${new Date().toISOString().replace(/[:.]/g, '-')}_${uuidv4().slice(0, 8)}`;
  const setDir = path.join(UPLOAD_BASE_DIR, setId);
  await fs.mkdir(setDir, { recursive: true });

  const preparedFiles = await Promise.all(files.map(async (file, index) => {
    const filename = sanitizeFilename(file.originalname, index + 1);
    const targetPath = path.join(setDir, filename);
    await fs.rename(file.path, targetPath);
    return {
      ...file,
      storedFilename: filename,
      path: targetPath,
      mimetype: detectMimeType(file)
    };
  }));

  const limit = createConcurrencyLimiter(ANALYSIS_CONCURRENCY);
  const analyses = await Promise.all(preparedFiles.map((file, index) => limit(async () => {
    const analysis = await describeImageWithModel(file, options.analysis || {});
    return {
      id: uuidv4(),
      index: index + 1,
      originalName: file.originalname,
      filename: file.storedFilename,
      mimeType: file.mimetype,
      size: file.size,
      analysis
    };
  })));

  const combinedInsights = await synthesizeCombinedInsights(theme, analyses.map((entry) => ({
    filename: entry.filename,
    ...entry.analysis
  })), options.summary || {});

  const payload = {
    referenceSetId: setId,
    theme,
    createdAt: new Date().toISOString(),
    images: analyses.map((entry) => ({
      id: entry.id,
      index: entry.index,
      filename: entry.filename,
      mimeType: entry.mimeType,
      size: entry.size,
      originalName: entry.originalName,
      analysis: entry.analysis
    })),
    combinedInsights: combinedInsights || null
  };

  await writeAnalysisPayload(setDir, payload);

  return payload;
}

async function getReferenceSet(referenceSetId) {
  if (!referenceSetId) {
    return null;
  }

  const analysisPath = path.join(UPLOAD_BASE_DIR, referenceSetId, 'analysis.json');
  try {
    const contents = await fs.readFile(analysisPath, 'utf-8');
    return JSON.parse(contents);
  } catch (error) {
    return null;
  }
}

async function deleteReferenceSet(referenceSetId) {
  if (!referenceSetId) {
    return false;
  }
  const targetDir = path.join(UPLOAD_BASE_DIR, referenceSetId);
  try {
    await fs.rm(targetDir, { recursive: true, force: true });
    return true;
  } catch (error) {
    return false;
  }
}

module.exports = {
  UPLOAD_BASE_DIR,
  TMP_UPLOAD_DIR,
  ensureUploadDirs,
  analyzeReferenceFiles,
  getReferenceSet,
  deleteReferenceSet
};

const OpenAI = require('openai');

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

const DEFAULT_VISUAL_INSPIRATION_MODEL = process.env.VISUAL_INSPIRATION_MODEL
  || process.env.CONTEXT_MODEL
  || process.env.GPT_MODEL
  || 'gpt-5-mini';

function normalizeStringArray(value) {
  if (!value) return [];
  if (Array.isArray(value)) {
    return value
      .map((entry) => (typeof entry === 'string' ? entry.trim() : ''))
      .filter(Boolean);
  }
  if (typeof value === 'string') {
    return value
      .split(/[,\n]/)
      .map((entry) => entry.trim())
      .filter(Boolean);
  }
  return [];
}

function buildInspirationPrompt(theme, options = {}) {
  const styleHints = normalizeStringArray(options.styleHints);
  const additionalContext = options.additionalContext ? String(options.additionalContext).trim() : '';
  const maxQueries = Number.isFinite(options.maxQueries) && options.maxQueries > 0 ? options.maxQueries : 6;

  const hintsSection = styleHints.length
    ? `\nStyle influences to consider: ${styleHints.join(', ')}.`
    : '';

  const contextSection = additionalContext
    ? `\nExtra background from the user: ${additionalContext}`
    : '';

  return `You are an art director curating a visual inspiration board for an apparel graphic design brief.
Theme: "${theme}".${hintsSection}${contextSection}

Return a JSON object that helps a designer search, review, and brief imagery for the theme. Follow this schema exactly:
{
  "boardSummary": string, // 2 sentences describing the overall direction and feeling
  "searchQueries": [ // ideas for searching stock sites or references
    {
      "query": string, // literal search term
      "rationale": string // why this query is useful
    }
  ],
  "framingIdeas": [string], // camera or composition framing suggestions
  "detailNotes": [string], // important storytelling or character details to capture
  "colorPalettes": [string], // color palette recommendations
  "lightingNotes": [string], // lighting or mood cues
  "keywords": [string] // single words useful for tagging or prompting
}
Output concise but vivid phrases. Limit searchQueries to ${maxQueries}.`;
}

function extractJson(text) {
  if (!text) return null;
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch (error) {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start !== -1 && end !== -1 && end > start) {
      const candidate = trimmed.slice(start, end + 1);
      try {
        return JSON.parse(candidate);
      } catch (innerError) {
        console.warn('Failed to parse inspiration JSON candidate:', innerError.message);
      }
    }
    throw new Error('Visual inspiration response was not valid JSON');
  }
}

async function generateVisualInspiration(theme, options = {}) {
  if (!theme || !theme.trim()) {
    throw new Error('Theme is required for inspiration search');
  }

  const model = options.model || DEFAULT_VISUAL_INSPIRATION_MODEL;
  const prompt = buildInspirationPrompt(theme.trim(), options);

  const completion = await openai.chat.completions.create({
    model,
    messages: [
      {
        role: 'system',
        content: 'You translate creative briefs into concrete visual search directions and composition cues.'
      },
      {
        role: 'user',
        content: prompt
      }
    ],
    response_format: { type: 'json_object' }
  });

  const rawContent = completion.choices?.[0]?.message?.content;
  if (!rawContent) {
    throw new Error('No inspiration content returned');
  }

  const parsed = extractJson(rawContent);
  if (!parsed) {
    throw new Error('Failed to parse inspiration payload');
  }

  return {
    theme: theme.trim(),
    modelUsed: model,
    inspiration: parsed
  };
}

module.exports = {
  generateVisualInspiration
};

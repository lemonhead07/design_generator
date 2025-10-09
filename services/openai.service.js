const OpenAI = require('openai');
const { saveBatch } = require('../utils/fileManager');
const axios = require('axios');
const fs = require('fs').promises;
const path = require('path');

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

const GPT_MODEL = process.env.GPT_MODEL || 'gpt-5';
const IMAGE_MODEL = process.env.IMAGE_MODEL || 'gpt-image-1';
const IMAGES_PER_THEME = parseInt(process.env.IMAGES_PER_THEME) || 10;
const IMAGE_SIZE = process.env.IMAGE_SIZE || '1024x1536';
const IMAGE_QUALITY = process.env.IMAGE_QUALITY || 'high';
const CONTEXT_MODEL = process.env.CONTEXT_MODEL || GPT_MODEL;
const STYLE_RESEARCH_MODEL = process.env.STYLE_RESEARCH_MODEL || CONTEXT_MODEL;
const ENABLE_CONTEXT_RESEARCH = String(process.env.ENABLE_CONTEXT_RESEARCH || 'false').toLowerCase() === 'true';
const STYLE_LIBRARY = (process.env.STYLE_LIBRARY || '')
  .split('|')
  .map((style) => style.trim())
  .filter(Boolean);
const CONTEXT_SEARCH_PROMPT = process.env.CONTEXT_SEARCH_PROMPT ||
  `You are a design researcher. Given the theme "{theme}", provide a concise bullet list of relevant visual motifs, cultural references, stylistic inspirations, and color palettes that would help an apparel graphic designer. Keep the response under 120 words and avoid describing backgrounds.`;
const STYLE_CONTEXT_SUGGESTION_COUNT = parseInt(process.env.STYLE_CONTEXT_SUGGESTION_COUNT, 10) || 0;

// Load customizable prompts from environment variables
const SYSTEM_PROMPT = process.env.SYSTEM_PROMPT || `You are an expert t-shirt graphic designer specializing in creating designs for apparel printing programs. 
Your task is to generate detailed, visual prompts for SVG-style t-shirt graphics that will be used with image generation models.

CRITICAL REQUIREMENTS FOR IMAGE GENERATION:
- Each design MUST be described as having a TRANSPARENT BACKGROUND
- Designs should be isolated graphics/illustrations (no backgrounds, borders, or frames)
- Focus on the main subject/graphic only - describe ONLY what should be visible
- Suitable for screen printing, DTG printing, or heat transfer
- Vector-style, clean, and bold visuals
- Ready to be placed on t-shirts in design software

PROMPT STRUCTURE:
Each prompt should include:
1. Main subject/graphic (what to draw)
2. Visual style (minimalist, vintage, illustrative, geometric, etc.)
3. Color palette and visual treatment
4. Composition and layout
5. Emphasis on transparent background and isolation

EXAMPLES OF GOOD PROMPTS:
- "A minimalist line art mountain range in navy blue and white, geometric peaks with clean lines, isolated graphic on transparent background, suitable for t-shirt printing"
- "Bold retro sunset with palm tree silhouettes, vibrant orange and purple gradient, 1980s aesthetic, clean vector-style illustration with transparent background for apparel"
- "Geometric wolf head portrait in dark blue and gold, angular faceted design, modern minimalist style, isolated on transparent background for screen printing"

Keep prompts concise but vivid (2-3 sentences max).`;

const STYLE_PROMPT = process.env.STYLE_PROMPT || `SVG-style graphic design for t-shirt printing. IMPORTANT: Design must have a TRANSPARENT BACKGROUND (no background elements). Create a clean, isolated graphic/illustration that can be placed directly onto a t-shirt in design software. Professional vector-style artwork suitable for screen printing or DTG printing. Bold, clear design with no background, suitable for apparel mockups.`;

const USER_PROMPT_VARIATIONS = process.env.USER_PROMPT_VARIATIONS || `Generate {count} unique and diverse t-shirt graphic prompts based on the theme: "{theme}". 

Each design should explore different creative interpretations, styles, and visual approaches to the theme.
Include varied artistic styles like: minimalist, vintage, retro, modern, illustrative, geometric, abstract, etc.

CRITICAL: All designs must have transparent backgrounds - describe only the graphic/illustration itself, not any background.
Each prompt should clearly state "transparent background" or "isolated graphic" to ensure proper image generation.

Return ONLY a JSON object with a "prompts" array containing {count} prompt strings.
Format: {"prompts": ["prompt1", "prompt2", ...]}`;

const USER_PROMPT_COHESIVE = process.env.USER_PROMPT_COHESIVE || `Generate {count} t-shirt graphic prompts based on the theme: "{theme}". 

Each design should be cohesive with the theme but with unique visual elements.
Build upon the core theme to create variations that work well together as a collection.

CRITICAL: All designs must have transparent backgrounds - describe only the graphic/illustration itself, not any background.
Each prompt should clearly state "transparent background" or "isolated graphic" to ensure proper image generation.

Return ONLY a JSON object with a "prompts" array containing {count} prompt strings.
Format: {"prompts": ["prompt1", "prompt2", ...]}`;

function shuffleArray(array) {
  return [...array].sort(() => Math.random() - 0.5);
}

async function gatherContextInsights(theme, options = {}) {
  const enableResearch =
    typeof options.enableContextResearch === 'boolean'
      ? options.enableContextResearch
      : ENABLE_CONTEXT_RESEARCH;

  const styleLibrary = Array.isArray(options.styleLibrary) && options.styleLibrary.length
    ? options.styleLibrary
    : STYLE_LIBRARY;

  const desiredStyleCount = Number.isFinite(options.styleContextSuggestionCount)
    ? options.styleContextSuggestionCount
    : STYLE_CONTEXT_SUGGESTION_COUNT;

  const trimmedCount = Math.max(0, desiredStyleCount);

  const selectedStyles = styleLibrary.length && trimmedCount > 0
    ? shuffleArray(styleLibrary).slice(0, Math.min(trimmedCount, styleLibrary.length))
    : [];

  if (!enableResearch) {
    return {
      contextNotes: null,
      selectedStyles,
      researchModel: null,
      researchRan: false
    };
  }

  const researcherModel = options.styleResearchModel
    || options.contextModel
    || STYLE_RESEARCH_MODEL
    || CONTEXT_MODEL;

  const researcherPrompt = (options.contextSearchPrompt || CONTEXT_SEARCH_PROMPT)
    .replace(/{theme}/g, theme);

  try {
    const completion = await openai.chat.completions.create({
      model: researcherModel,
      messages: [
        { role: 'system', content: 'You provide quick research notes for apparel design teams.' },
        { role: 'user', content: researcherPrompt }
      ]
    });

    const notes = completion.choices?.[0]?.message?.content?.trim();
    if (!notes) {
      console.warn('Context research returned no content');
    }

    return {
      contextNotes: notes || null,
      selectedStyles,
      researchModel: researcherModel,
      researchRan: Boolean(notes)
    };
  } catch (error) {
    console.warn(`Context research failed with ${researcherModel}:`, error.message);
    return {
      contextNotes: null,
      selectedStyles,
      researchModel: researcherModel,
      researchRan: false
    };
  }
}

/**
 * Generate design prompts using GPT-5
 */
async function generatePrompts(theme, generateVariations, overrides = {}, progressCallback = null, imagesPerTheme = IMAGES_PER_THEME) {
  const systemPrompt = SYSTEM_PROMPT;

  // Select the appropriate user prompt template and replace placeholders
  const userPromptTemplate = generateVariations ? USER_PROMPT_VARIATIONS : USER_PROMPT_COHESIVE;
  const userPrompt = userPromptTemplate
    .replace(/{count}/g, imagesPerTheme)
    .replace(/{theme}/g, theme);

  const promptModel = overrides.textModel || GPT_MODEL;
  const visualInspiration = overrides.visualInspiration || null;
  const referenceContext = overrides.referenceContext || null;
  const referenceImages = Array.isArray(overrides.referenceImages) ? overrides.referenceImages : [];
  const manualReferenceNotes = overrides.manualReferenceNotes ? String(overrides.manualReferenceNotes).trim() : '';

  const {
    contextNotes,
    selectedStyles,
    researchModel,
    researchRan
  } = await gatherContextInsights(theme, {
    enableContextResearch: overrides.enableContextResearch,
    styleLibrary: overrides.styleLibrary,
    styleContextSuggestionCount: overrides.styleContextSuggestionCount,
    contextModel: overrides.contextModel,
    styleResearchModel: overrides.styleResearchModel,
    contextSearchPrompt: overrides.contextSearchPrompt
  });

  if (progressCallback) {
    progressCallback({
      status: 'prompt_context',
      contextNotes,
      selectedStyles,
      researchModel,
      researchRan
    });
  }

  const supplementalSections = [];

  if (contextNotes) {
    supplementalSections.push(`Context research to factor into the prompts:\n${contextNotes}`);
  }

  if (selectedStyles.length) {
    supplementalSections.push(`Distribute the prompts across these styles (reuse allowed only if you mix in a new twist): ${selectedStyles.join(', ')}. Feel free to introduce closely related styles when appropriate.`);
  }

  if (visualInspiration && typeof visualInspiration === 'object') {
    const inspirationSections = [];

    if (visualInspiration.boardSummary) {
      inspirationSections.push(`Inspiration board summary: ${visualInspiration.boardSummary}`);
    }

    if (Array.isArray(visualInspiration.searchQueries) && visualInspiration.searchQueries.length) {
      const formattedQueries = visualInspiration.searchQueries
        .map((entry) => {
          if (!entry) return null;
          if (typeof entry === 'string') return entry;
          const bits = [];
          if (entry.query) bits.push(entry.query);
          if (entry.rationale) bits.push(`(${entry.rationale})`);
          return bits.join(' ');
        })
        .filter(Boolean);
      if (formattedQueries.length) {
        inspirationSections.push(`Reference search queries: ${formattedQueries.join('; ')}`);
      }
    }

    if (Array.isArray(visualInspiration.framingIdeas) && visualInspiration.framingIdeas.length) {
      inspirationSections.push(`Preferred framing & composition: ${visualInspiration.framingIdeas.join('; ')}`);
    }

    if (Array.isArray(visualInspiration.detailNotes) && visualInspiration.detailNotes.length) {
      inspirationSections.push(`Important storytelling details: ${visualInspiration.detailNotes.join('; ')}`);
    }

    if (Array.isArray(visualInspiration.colorPalettes) && visualInspiration.colorPalettes.length) {
      inspirationSections.push(`Suggested color palettes: ${visualInspiration.colorPalettes.join('; ')}`);
    }

    if (Array.isArray(visualInspiration.lightingNotes) && visualInspiration.lightingNotes.length) {
      inspirationSections.push(`Lighting and mood cues: ${visualInspiration.lightingNotes.join('; ')}`);
    }

    if (Array.isArray(visualInspiration.keywords) && visualInspiration.keywords.length) {
      inspirationSections.push(`Keywords to weave into prompts: ${visualInspiration.keywords.join(', ')}`);
    }

    if (inspirationSections.length) {
      supplementalSections.push(`Visual inspiration guidance from search & review:\n${inspirationSections.join('\n')}`);
    }
  }

  const continuityLines = [];

  if (referenceContext && typeof referenceContext === 'object') {
    if (Array.isArray(referenceContext.recurringCharacters) && referenceContext.recurringCharacters.length) {
      continuityLines.push(`Recurring characters to maintain: ${referenceContext.recurringCharacters.join(', ')}`);
    }

    if (Array.isArray(referenceContext.styleDirectives) && referenceContext.styleDirectives.length) {
      continuityLines.push(`Global style directives: ${referenceContext.styleDirectives.join('; ')}`);
    }

    if (Array.isArray(referenceContext.continuityNotes) && referenceContext.continuityNotes.length) {
      continuityLines.push(`Continuity notes: ${referenceContext.continuityNotes.join('; ')}`);
    }

    if (Array.isArray(referenceContext.promptDirectives) && referenceContext.promptDirectives.length) {
      continuityLines.push(`Prompt directives from references: ${referenceContext.promptDirectives.join('; ')}`);
    }

    if (Array.isArray(referenceContext.keywords) && referenceContext.keywords.length) {
      continuityLines.push(`Reference keywords: ${referenceContext.keywords.join(', ')}`);
    }
  }

  if (manualReferenceNotes) {
    continuityLines.push(`User-specified continuity notes: ${manualReferenceNotes}`);
  }

  const augmentationSnippets = referenceImages
    .flatMap((image) => Array.isArray(image?.analysis?.promptAugmentations) ? image.analysis.promptAugmentations : [])
    .filter((snippet) => typeof snippet === 'string' && snippet.trim().length);

  if (augmentationSnippets.length) {
    continuityLines.push(`Incorporate these prompt fragments from uploaded references when relevant: ${augmentationSnippets.join('; ')}`);
  }

  if (continuityLines.length) {
    supplementalSections.push(`Reference image continuity guidance:\n${continuityLines.join('\n')}`);
  }

  const augmentedUserPrompt = supplementalSections.length
    ? `${userPrompt}\n\nAdditional guidance:\n${supplementalSections.join('\n\n')}`
    : userPrompt;

  console.log(`Generating prompts with ${promptModel}...`);

  try {
    let content = '';

    if (progressCallback) {
      progressCallback({
        status: 'prompts_stream',
        chunk: '',
        accumulated: content
      });
    }

    const stream = await openai.chat.completions.create({
      model: promptModel,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: augmentedUserPrompt }
      ],
      response_format: { type: 'json_object' },
      stream: true
    });

    for await (const chunk of stream) {
      const delta = chunk.choices?.[0]?.delta?.content || '';
      if (delta) {
        content += delta;
        if (progressCallback) {
          progressCallback({
            status: 'prompts_stream',
            chunk: delta,
            accumulated: content
          });
        }
      }
    }

    if (!content) {
      throw new Error('Prompt streaming returned empty content');
    }
    
    // Parse the JSON response
    let parsedContent;
    try {
      parsedContent = JSON.parse(content);
    } catch (parseError) {
      console.error('Failed to parse GPT response as JSON:', content);
      throw new Error('Invalid response format from GPT');
    }

    // Extract the prompts array (handle different possible structures)
    let prompts = parsedContent.prompts || parsedContent.designs || Object.values(parsedContent)[0];
    
    if (!Array.isArray(prompts)) {
      console.error('Unexpected response structure:', parsedContent);
      throw new Error('GPT did not return an array of prompts');
    }

    // Ensure we have the right number of prompts
    if (prompts.length < imagesPerTheme) {
      console.warn(`Only received ${prompts.length} prompts, expected ${imagesPerTheme}`);
    }

    console.log(`Generated ${prompts.length} prompts successfully`);
    return {
      prompts: prompts.slice(0, imagesPerTheme),
      contextNotes,
      selectedStyles,
      modelUsed: promptModel,
      researchModel,
      researchRan,
      visualInspiration,
      referenceContext,
      referenceAugmentations: augmentationSnippets,
      manualReferenceNotes
    };

  } catch (error) {
    console.error('Error generating prompts:', error);
    throw new Error(`Failed to generate prompts: ${error.message}`);
  }
}

/**
 * Generate a single image using DALL-E 3 Images API
 */
async function generateImage(prompt, index, options = {}) {
  const stylePrompt = options.stylePrompt || STYLE_PROMPT;
  const imageModel = options.imageModel || IMAGE_MODEL;
  const imageSize = options.imageSize || IMAGE_SIZE;
  const imageQuality = options.imageQuality || IMAGE_QUALITY;
  const totalImages = options.totalImages || IMAGES_PER_THEME;
  const responseFormatEnv = process.env.IMAGE_RESPONSE_FORMAT || '';
  const responseFormat = (options.responseFormat || responseFormatEnv || '').toLowerCase();

  const enhancedPrompt = `${stylePrompt}: ${prompt}`;

  console.log(`Generating image ${index + 1}/${totalImages} using ${imageModel}...`);

  try {
    const imageRequest = {
      model: imageModel,
      prompt: enhancedPrompt,
      n: 1,
      size: imageSize,
      quality: imageQuality
    };

    if (responseFormat === 'b64_json') {
      imageRequest.response_format = 'b64_json';
    } else if (responseFormat && responseFormat !== 'url') {
      console.warn(`Unsupported IMAGE_RESPONSE_FORMAT "${responseFormat}"; defaulting to URL response.`);
    }

    const response = await openai.images.generate(imageRequest);

    const imagePayload = response.data[0];
    const imageUrl = imagePayload.url || null;
    const imageBase64 = imagePayload.b64_json || null;
    const revisedPrompt = imagePayload.revised_prompt || prompt;

  console.log(`Image ${index + 1} generated successfully with ${imageModel}`);
    
    if (!imageUrl && !imageBase64) {
      throw new Error(`Image ${index + 1} response did not include a URL or base64 payload`);
    }

    return {
      url: imageUrl,
      base64: imageBase64,
      originalPrompt: prompt,
      revisedPrompt: revisedPrompt,
      modelUsed: imageModel
    };

  } catch (error) {
    console.error(`Error generating image ${index + 1} with ${imageModel}:`, error);
    throw new Error(`Failed to generate image ${index + 1}: ${error.message}`);
  }
}

/**
 * Download image from URL
 */
async function downloadImage(imageData, filepath) {
  try {
    if (imageData.base64) {
      const buffer = Buffer.from(imageData.base64, 'base64');
      await fs.writeFile(filepath, buffer);
    } else if (imageData.url) {
      const response = await axios.get(imageData.url, {
        responseType: 'arraybuffer',
        timeout: 30000 // 30 seconds timeout
      });

      await fs.writeFile(filepath, response.data);
    } else {
      throw new Error('No URL or base64 data provided for image download');
    }

    console.log(`Image saved to: ${filepath}`);
    
    return filepath;
  } catch (error) {
    console.error('Error downloading image:', error);
    throw new Error(`Failed to download image: ${error.message}`);
  }
}

/**
 * Main function to generate all designs for a theme
 */
async function generateDesigns(theme, generateVariations = false, progressCallback = null, overrides = {}) {
  const startTime = Date.now();
  const promptModel = overrides.textModel || GPT_MODEL;
  const imageModel = overrides.imageModel || IMAGE_MODEL;
  const parsedImagesPerTheme = overrides.imagesPerTheme !== undefined
    ? parseInt(overrides.imagesPerTheme, 10)
    : undefined;
  const imagesPerTheme = Number.isFinite(parsedImagesPerTheme) && parsedImagesPerTheme > 0
    ? parsedImagesPerTheme
    : IMAGES_PER_THEME;
  const enableContextResearch =
    typeof overrides.enableContextResearch === 'boolean'
      ? overrides.enableContextResearch
      : ENABLE_CONTEXT_RESEARCH;

  const promptOptions = {
    textModel: promptModel,
    enableContextResearch,
    styleLibrary: overrides.styleLibrary,
    styleContextSuggestionCount: overrides.styleContextSuggestionCount,
    contextModel: overrides.contextModel,
    styleResearchModel: overrides.styleResearchModel,
    contextSearchPrompt: overrides.contextSearchPrompt,
    visualInspiration: overrides.visualInspiration,
    referenceContext: overrides.referenceContext,
    referenceImages: overrides.referenceImages,
    manualReferenceNotes: overrides.manualReferenceNotes
  };

  const resolvedImageSize = overrides.imageSize && String(overrides.imageSize).trim()
    ? overrides.imageSize
    : IMAGE_SIZE;
  const resolvedImageQuality = overrides.imageQuality && String(overrides.imageQuality).trim()
    ? overrides.imageQuality
    : IMAGE_QUALITY;

  const imageOptions = {
    imageModel,
    stylePrompt: overrides.stylePrompt,
    imageSize: resolvedImageSize,
    imageQuality: resolvedImageQuality,
    responseFormat: overrides.imageResponseFormat
  };

  try {
    // Step 1: Generate prompts
    if (progressCallback) {
      progressCallback({
        status: 'generating_prompts',
        message: 'Generating design prompts with AI...',
        model: promptModel,
        config: {
          textModel: promptModel,
          imageModel,
          enableContextResearch
        }
      });
    }

    const promptStart = Date.now();
    const promptResult = await generatePrompts(
      theme,
      generateVariations,
      promptOptions,
      progressCallback,
      imagesPerTheme
    );
    const prompts = promptResult.prompts;
    const promptDurationMs = Date.now() - promptStart;

    if (progressCallback) {
      progressCallback({
        status: 'prompts_generated',
        message: `Generated ${prompts.length} unique design prompts`,
        prompts,
        contextNotes: promptResult.contextNotes,
        selectedStyles: promptResult.selectedStyles,
        model: promptResult.modelUsed,
        researchModel: promptResult.researchModel,
        researchRan: promptResult.researchRan,
        promptDurationMs,
        referenceContext: promptResult.referenceContext,
        visualInspiration: promptResult.visualInspiration,
        manualReferenceNotes: promptResult.manualReferenceNotes,
        referenceAugmentations: promptResult.referenceAugmentations
      });
    }

    // Step 2: Generate images
    const designs = [];
    const imageStats = [];
    
    for (let i = 0; i < prompts.length; i++) {
      const promptText = prompts[i];
      const imageIndex = i + 1;

      if (progressCallback) {
        progressCallback({
          status: 'image_started',
          current: imageIndex,
          total: prompts.length,
          message: `Generating image ${imageIndex} of ${prompts.length}...`,
          model: imageModel,
          prompt: promptText
        });
      }

    const imageStart = Date.now();
    const iterationOptions = { ...imageOptions, totalImages: prompts.length };
    const imageData = await generateImage(promptText, i, iterationOptions);
      const generationDurationMs = Date.now() - imageStart;
      designs.push(imageData);

      imageStats.push({
        index: imageIndex,
        prompt: promptText,
        model: imageModel,
        generationDurationMs,
        revisedPrompt: imageData.revisedPrompt
      });

      if (progressCallback) {
        progressCallback({
          status: 'image_completed',
          current: imageIndex,
          total: prompts.length,
          model: imageModel,
          generationDurationMs,
          revisedPrompt: imageData.revisedPrompt,
          message: `Image ${imageIndex} generated in ${(generationDurationMs / 1000).toFixed(2)}s`
        });
      }

      // Small delay between requests to avoid rate limiting
      if (i < prompts.length - 1) {
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }

    // Step 3: Save batch
    if (progressCallback) {
      progressCallback({
        status: 'saving',
        message: 'Saving designs to server...',
        models: {
          text: promptResult.modelUsed,
          image: imageModel,
          context: promptResult.researchModel,
          contextEnabled: enableContextResearch && promptResult.researchRan,
          inspiration: overrides.visualInspirationMeta?.model || null
        },
        selectedStyles: promptResult.selectedStyles,
        contextNotes: promptResult.contextNotes,
        visualInspiration: promptResult.visualInspiration,
        referenceInsights: promptResult.referenceContext,
        manualReferenceNotes: promptResult.manualReferenceNotes,
        referenceAugmentations: promptResult.referenceAugmentations,
        referenceSetId: overrides.referenceSetId || null
      });
    }

    const totalDurationMs = Date.now() - startTime;
    const metadataExtras = {
      models: {
        text: promptResult.modelUsed,
        image: imageModel,
        context: promptResult.researchModel,
        contextEnabled: enableContextResearch && promptResult.researchRan,
        inspiration: overrides.visualInspirationMeta?.model || null
      },
      contextNotes: promptResult.contextNotes,
      stylesApplied: promptResult.selectedStyles,
      promptModel: promptResult.modelUsed,
      imageModel,
      contextModel: promptResult.researchModel,
      contextResearchRan: enableContextResearch && promptResult.researchRan,
      visualInspiration: promptResult.visualInspiration || overrides.visualInspiration || null,
      referenceInsights: promptResult.referenceContext || overrides.referenceContext || null,
      referenceAugmentations: promptResult.referenceAugmentations || [],
      manualReferenceNotes: promptResult.manualReferenceNotes || overrides.manualReferenceNotes || null,
      referenceSetId: overrides.referenceSetId || null,
      referenceImages: Array.isArray(overrides.referenceImages) ? overrides.referenceImages : null,
      imagesPerTheme,
      imageStats,
      promptDurationMs,
      totalDurationMs,
      imageSettings: {
        size: resolvedImageSize,
        quality: resolvedImageQuality
      }
    };

    const batchId = await saveBatch(theme, designs, generateVariations, metadataExtras);

    // Step 4: Download images
    const batchDir = path.join(__dirname, '..', 'generated', batchId);
    
    for (let i = 0; i < designs.length; i++) {
      if (progressCallback) {
        progressCallback({
          status: 'downloading',
          current: i + 1,
          total: designs.length,
          message: `Downloading image ${i + 1} of ${designs.length}...`,
          model: imageModel
        });
      }

      const filename = `design_${String(i + 1).padStart(2, '0')}.png`;
      const filepath = path.join(batchDir, filename);
      
      await downloadImage(designs[i], filepath);
      designs[i].localPath = filepath;
      designs[i].filename = filename;
    }

    const duration = (totalDurationMs / 1000).toFixed(2);
    console.log(`All designs generated successfully in ${duration}s`);

    return {
      batchId,
      theme,
      designs,
      count: designs.length,
      duration: `${duration}s`,
      totalDurationMs,
      promptDurationMs,
      imageStats,
      imagesPerTheme,
      imageSettings: metadataExtras.imageSettings,
      models: metadataExtras.models,
      contextEnabled: metadataExtras.models.contextEnabled,
      contextNotes: promptResult.contextNotes,
      stylesApplied: promptResult.selectedStyles,
      visualInspiration: metadataExtras.visualInspiration,
      referenceInsights: metadataExtras.referenceInsights,
      referenceAugmentations: metadataExtras.referenceAugmentations,
      manualReferenceNotes: metadataExtras.manualReferenceNotes,
      referenceSetId: metadataExtras.referenceSetId
    };

  } catch (error) {
    console.error('Error in generateDesigns:', error);
    throw error;
  }
}

module.exports = {
  generateDesigns,
  generatePrompts,
  generateImage
};

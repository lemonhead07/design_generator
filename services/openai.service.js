const OpenAI = require('openai');
const { saveBatch } = require('../utils/fileManager');
const axios = require('axios');
const fs = require('fs').promises;
const path = require('path');

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

const GPT_MODEL = process.env.GPT_MODEL || 'gpt-5';
const IMAGE_MODEL = process.env.IMAGE_MODEL || 'dall-e-3';
const IMAGES_PER_THEME = parseInt(process.env.IMAGES_PER_THEME) || 10;
const IMAGE_SIZE = process.env.IMAGE_SIZE || '1024x1792';
const IMAGE_QUALITY = process.env.IMAGE_QUALITY || 'hd';

/**
 * Generate design prompts using GPT-5
 */
async function generatePrompts(theme, generateVariations) {
  const systemPrompt = `You are an expert t-shirt graphic designer specializing in creating designs for apparel printing programs. 
Your task is to generate detailed, visual prompts for SVG-style t-shirt graphics that will be used with GPT-image-1 (image generation model).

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

  const userPrompt = generateVariations
    ? `Generate ${IMAGES_PER_THEME} unique and diverse t-shirt graphic prompts based on the theme: "${theme}". 

Each design should explore different creative interpretations, styles, and visual approaches to the theme.
Include varied artistic styles like: minimalist, vintage, retro, modern, illustrative, geometric, abstract, etc.

CRITICAL: All designs must have transparent backgrounds - describe only the graphic/illustration itself, not any background.
Each prompt should clearly state "transparent background" or "isolated graphic" to ensure proper image generation.

Return ONLY a JSON object with a "prompts" array containing ${IMAGES_PER_THEME} prompt strings.
Format: {"prompts": ["prompt1", "prompt2", ...]}`
    : `Generate ${IMAGES_PER_THEME} t-shirt graphic prompts based on the theme: "${theme}". 

Each design should be cohesive with the theme but with unique visual elements.
Build upon the core theme to create variations that work well together as a collection.

CRITICAL: All designs must have transparent backgrounds - describe only the graphic/illustration itself, not any background.
Each prompt should clearly state "transparent background" or "isolated graphic" to ensure proper image generation.

Return ONLY a JSON object with a "prompts" array containing ${IMAGES_PER_THEME} prompt strings.
Format: {"prompts": ["prompt1", "prompt2", ...]}`;

  console.log(`Generating prompts with ${GPT_MODEL}...`);

  try {
    const completion = await openai.chat.completions.create({
      model: GPT_MODEL,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt }
      ],
      response_format: { type: 'json_object' }
    });

    const content = completion.choices[0].message.content;
    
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
    if (prompts.length < IMAGES_PER_THEME) {
      console.warn(`Only received ${prompts.length} prompts, expected ${IMAGES_PER_THEME}`);
    }

    console.log(`Generated ${prompts.length} prompts successfully`);
    return prompts.slice(0, IMAGES_PER_THEME);

  } catch (error) {
    console.error('Error generating prompts:', error);
    throw new Error(`Failed to generate prompts: ${error.message}`);
  }
}

/**
 * Generate a single image using DALL-E 3 Images API
 */
async function generateImage(prompt, index) {
  const enhancedPrompt = `SVG-style graphic design for t-shirt printing: ${prompt}. IMPORTANT: Design must have a TRANSPARENT BACKGROUND (no background elements). Create a clean, isolated graphic/illustration that can be placed directly onto a t-shirt in design software. Professional vector-style artwork suitable for screen printing or DTG printing. Bold, clear design with no background, suitable for apparel mockups.`;

  console.log(`Generating image ${index + 1}/${IMAGES_PER_THEME} using ${IMAGE_MODEL}...`);

  try {
    // Use DALL-E 3 Images API (the correct OpenAI image generation endpoint)
    const response = await openai.images.generate({
      model: IMAGE_MODEL,
      prompt: enhancedPrompt,
      n: 1,
      size: IMAGE_SIZE,
      quality: IMAGE_QUALITY,
      response_format: 'url'
    });

    const imageUrl = response.data[0].url;
    const revisedPrompt = response.data[0].revised_prompt || prompt;

    console.log(`Image ${index + 1} generated successfully with ${IMAGE_MODEL}`);
    
    return {
      url: imageUrl,
      originalPrompt: prompt,
      revisedPrompt: revisedPrompt
    };

  } catch (error) {
    console.error(`Error generating image ${index + 1} with ${IMAGE_MODEL}:`, error);
    throw new Error(`Failed to generate image ${index + 1}: ${error.message}`);
  }
}

/**
 * Download image from URL
 */
async function downloadImage(imageUrl, filepath) {
  try {
    const response = await axios.get(imageUrl, {
      responseType: 'arraybuffer',
      timeout: 30000 // 30 seconds timeout
    });

    await fs.writeFile(filepath, response.data);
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
async function generateDesigns(theme, generateVariations = false, progressCallback = null) {
  const startTime = Date.now();

  try {
    // Step 1: Generate prompts
    if (progressCallback) {
      progressCallback({
        status: 'generating_prompts',
        message: 'Generating design prompts with AI...'
      });
    }

    const prompts = await generatePrompts(theme, generateVariations);

    if (progressCallback) {
      progressCallback({
        status: 'prompts_generated',
        message: `Generated ${prompts.length} unique design prompts`,
        prompts: prompts
      });
    }

    // Step 2: Generate images
    const designs = [];
    
    for (let i = 0; i < prompts.length; i++) {
      if (progressCallback) {
        progressCallback({
          status: 'generating_image',
          current: i + 1,
          total: prompts.length,
          message: `Generating image ${i + 1} of ${prompts.length}...`
        });
      }

      const imageData = await generateImage(prompts[i], i);
      designs.push(imageData);

      // Small delay between requests to avoid rate limiting
      if (i < prompts.length - 1) {
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }

    // Step 3: Save batch
    if (progressCallback) {
      progressCallback({
        status: 'saving',
        message: 'Saving designs to server...'
      });
    }

    const batchId = await saveBatch(theme, designs, generateVariations);

    // Step 4: Download images
    const batchDir = path.join(__dirname, '..', 'generated', batchId);
    
    for (let i = 0; i < designs.length; i++) {
      if (progressCallback) {
        progressCallback({
          status: 'downloading',
          current: i + 1,
          total: designs.length,
          message: `Downloading image ${i + 1} of ${designs.length}...`
        });
      }

      const filename = `design_${String(i + 1).padStart(2, '0')}.png`;
      const filepath = path.join(batchDir, filename);
      
      await downloadImage(designs[i].url, filepath);
      designs[i].localPath = filepath;
      designs[i].filename = filename;
    }

    const duration = ((Date.now() - startTime) / 1000).toFixed(2);
    console.log(`All designs generated successfully in ${duration}s`);

    return {
      batchId,
      theme,
      designs,
      count: designs.length,
      duration: `${duration}s`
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

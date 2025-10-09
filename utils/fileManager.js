const fs = require('fs').promises;
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const GENERATED_DIR = path.join(__dirname, '..', 'generated');

/**
 * Ensure the generated directory exists
 */
async function ensureGeneratedDir() {
  try {
    await fs.access(GENERATED_DIR);
  } catch (error) {
    await fs.mkdir(GENERATED_DIR, { recursive: true });
    console.log('Created generated directory');
  }
}

/**
 * Save a batch of designs
 */
async function saveBatch(theme, designs, hasVariations, extras = {}) {
  await ensureGeneratedDir();

  // Create batch ID
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5);
  const batchId = `${timestamp}_${uuidv4().slice(0, 8)}`;
  
  // Create batch directory
  const batchDir = path.join(GENERATED_DIR, batchId);
  await fs.mkdir(batchDir, { recursive: true });

  // Save metadata
  const metadata = {
    batchId,
    theme,
    hasVariations,
    createdAt: new Date().toISOString(),
    designCount: designs.length,
    designs: designs.map((d, i) => ({
      index: i + 1,
      originalPrompt: d.originalPrompt,
      revisedPrompt: d.revisedPrompt,
      filename: `design_${String(i + 1).padStart(2, '0')}.png`
    })),
    ...extras
  };

  const metadataPath = path.join(batchDir, 'metadata.json');
  await fs.writeFile(metadataPath, JSON.stringify(metadata, null, 2));

  // Save prompts as text file
  const promptsText = designs.map((d, i) => {
    return `Design ${i + 1}:\n` +
           `Original Prompt: ${d.originalPrompt}\n` +
           `Revised Prompt: ${d.revisedPrompt}\n` +
           `Filename: design_${String(i + 1).padStart(2, '0')}.png\n` +
           `${'='.repeat(80)}\n`;
  }).join('\n');

  const promptsPath = path.join(batchDir, 'prompts.txt');
  await fs.writeFile(promptsPath, promptsText);

  console.log(`Batch saved: ${batchId}`);
  return batchId;
}

/**
 * Get all batches
 */
async function getAllBatches() {
  await ensureGeneratedDir();

  try {
    const entries = await fs.readdir(GENERATED_DIR, { withFileTypes: true });
    const batches = [];

    for (const entry of entries) {
      if (entry.isDirectory()) {
        const metadataPath = path.join(GENERATED_DIR, entry.name, 'metadata.json');
        
        try {
          const metadataContent = await fs.readFile(metadataPath, 'utf-8');
          const metadata = JSON.parse(metadataContent);
          
          // Check if images exist
          const batchDir = path.join(GENERATED_DIR, entry.name);
          const files = await fs.readdir(batchDir);
          const imageFiles = files.filter(f => f.endsWith('.png'));
          
          batches.push({
            ...metadata,
            imageCount: imageFiles.length,
            thumbnailUrl: imageFiles.length > 0 
              ? `/generated/${entry.name}/${imageFiles[0]}`
              : null
          });
        } catch (error) {
          console.error(`Error reading batch ${entry.name}:`, error);
        }
      }
    }

    // Sort by creation date (newest first)
    batches.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    return batches;
  } catch (error) {
    console.error('Error getting batches:', error);
    return [];
  }
}

/**
 * Get batch information
 */
async function getBatchInfo(batchId) {
  const batchDir = path.join(GENERATED_DIR, batchId);
  const metadataPath = path.join(batchDir, 'metadata.json');

  try {
    const metadataContent = await fs.readFile(metadataPath, 'utf-8');
    const metadata = JSON.parse(metadataContent);

    // Get all images
    const files = await fs.readdir(batchDir);
    const imageFiles = files.filter(f => f.endsWith('.png')).sort();

    return {
      ...metadata,
      images: imageFiles.map(filename => ({
        filename,
        url: `/generated/${batchId}/${filename}`
      }))
    };
  } catch (error) {
    console.error(`Error getting batch info for ${batchId}:`, error);
    return null;
  }
}

/**
 * Delete a batch
 */
async function deleteBatch(batchId) {
  const batchDir = path.join(GENERATED_DIR, batchId);

  try {
    await fs.rm(batchDir, { recursive: true, force: true });
    console.log(`Batch deleted: ${batchId}`);
    return true;
  } catch (error) {
    console.error(`Error deleting batch ${batchId}:`, error);
    return false;
  }
}

module.exports = {
  saveBatch,
  getAllBatches,
  getBatchInfo,
  deleteBatch,
  ensureGeneratedDir,
  GENERATED_DIR
};

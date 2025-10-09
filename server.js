require('dotenv').config();
const express = require('express');
const path = require('path');
const rateLimit = require('express-rate-limit');
const { generateDesigns } = require('./services/openai.service');
const { getBatchInfo, getAllBatches } = require('./utils/fileManager');
const { createBatchZip } = require('./utils/zipUtil');
const { recordGenerationStat, readStats } = require('./utils/statsLogger');
const multer = require('multer');
const { generateVisualInspiration } = require('./services/inspiration.service');
const {
  UPLOAD_BASE_DIR,
  TMP_UPLOAD_DIR,
  ensureUploadDirs,
  analyzeReferenceFiles,
  getReferenceSet,
  deleteReferenceSet
} = require('./services/reference.service');

const app = express();
const PORT = process.env.PORT || 3000;

const DEFAULT_REFERENCE_UPLOAD_MAX_BYTES = parseInt(process.env.REFERENCE_UPLOAD_MAX_BYTES, 10) || (5 * 1024 * 1024);
const REFERENCE_UPLOAD_MAX_COUNT = parseInt(process.env.REFERENCE_UPLOAD_MAX_COUNT, 10) || 6;

ensureUploadDirs().catch((error) => {
  console.warn('Failed to ensure upload directories:', error.message);
});

const allowedReferenceMimeTypes = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif'
]);

const referenceStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, TMP_UPLOAD_DIR);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase() || '.png';
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `${unique}${ext}`);
  }
});

const referenceUpload = multer({
  storage: referenceStorage,
  limits: {
    fileSize: DEFAULT_REFERENCE_UPLOAD_MAX_BYTES,
    files: REFERENCE_UPLOAD_MAX_COUNT
  },
  fileFilter: (req, file, cb) => {
    if (!allowedReferenceMimeTypes.has(file.mimetype)) {
      return cb(new Error('Unsupported file type. Upload JPG, PNG, WEBP, or GIF images.'));
    }
    return cb(null, true);
  }
});

const DEFAULT_TEXT_MODEL = process.env.GPT_MODEL || 'gpt-5-mini';
const DEFAULT_IMAGE_MODEL = process.env.IMAGE_MODEL || 'gpt-image-1-mini';
const DEFAULT_CONTEXT_MODEL = process.env.CONTEXT_MODEL || DEFAULT_TEXT_MODEL;
const DEFAULT_IMAGES_PER_THEME = parseInt(process.env.IMAGES_PER_THEME, 10) || 10;
const DEFAULT_IMAGE_SIZE = process.env.IMAGE_SIZE || '1024x1536';
const DEFAULT_IMAGE_QUALITY = process.env.IMAGE_QUALITY || 'high';
const DEFAULT_ENABLE_CONTEXT_RESEARCH = String(process.env.ENABLE_CONTEXT_RESEARCH || 'false').toLowerCase() === 'true';
const DEFAULT_STYLE_CONTEXT_COUNT = parseInt(process.env.STYLE_CONTEXT_SUGGESTION_COUNT, 10) || 0;
const STYLE_LIBRARY = (process.env.STYLE_LIBRARY || '')
  .split('|')
  .map(style => style.trim())
  .filter(Boolean);

const TEXT_MODEL_OPTIONS = [...new Set((process.env.TEXT_MODEL_OPTIONS || `${DEFAULT_TEXT_MODEL},gpt-5,gpt-5-mini`)
  .split(',')
  .map(model => model.trim())
  .filter(Boolean))];

const IMAGE_MODEL_OPTIONS = [...new Set((process.env.IMAGE_MODEL_OPTIONS || `${DEFAULT_IMAGE_MODEL},gpt-image-1,gpt-image-1-mini,dall-e-3`)
  .split(',')
  .map(model => model.trim())
  .filter(Boolean))];

const IMAGES_PER_THEME_OPTIONS = [...new Set((process.env.IMAGES_PER_THEME_OPTIONS || '5,10,12,15,20')
  .split(',')
  .map(value => value.trim())
  .filter(Boolean))];

const IMAGE_SIZE_OPTIONS = [...new Set((process.env.IMAGE_SIZE_OPTIONS || '1024x1536,1024x1024,1536x1024,auto')
  .split(',')
  .map(value => value.trim())
  .filter(Boolean))];

const IMAGE_QUALITY_OPTIONS = [...new Set((process.env.IMAGE_QUALITY_OPTIONS || 'low,medium,high,auto')
  .split(',')
  .map(value => value.trim())
  .filter(Boolean))];

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static('public'));
app.use('/generated', express.static('generated'));
app.use('/uploads', express.static(UPLOAD_BASE_DIR));

// Rate limiting middleware
const limiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 10000, // 10 seconds
  max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS) || 1,
  message: {
    error: 'Too many requests. Please wait 10 seconds before trying again.'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Apply rate limiting to generation endpoint
app.use('/api/generate', limiter);

// Routes

// Serve main page
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Serve gallery page
app.get('/gallery', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'gallery.html'));
});

// Serve stats dashboard
app.get('/stats', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'stats.html'));
});

// Frontend configuration
app.get('/api/config', (req, res) => {
  res.json({
    defaults: {
      textModel: DEFAULT_TEXT_MODEL,
      imageModel: DEFAULT_IMAGE_MODEL,
      contextModel: DEFAULT_CONTEXT_MODEL,
      imagesPerTheme: DEFAULT_IMAGES_PER_THEME,
      imageSize: DEFAULT_IMAGE_SIZE,
      imageQuality: DEFAULT_IMAGE_QUALITY,
      enableContextResearch: DEFAULT_ENABLE_CONTEXT_RESEARCH,
      styleContextSuggestionCount: DEFAULT_STYLE_CONTEXT_COUNT
    },
    options: {
      textModels: TEXT_MODEL_OPTIONS,
      imageModels: IMAGE_MODEL_OPTIONS,
      imagesPerTheme: IMAGES_PER_THEME_OPTIONS,
      imageSizes: IMAGE_SIZE_OPTIONS,
      imageQualities: IMAGE_QUALITY_OPTIONS,
      styleLibrary: STYLE_LIBRARY
    }
  });
});

app.post('/api/inspiration/search', async (req, res) => {
  try {
    const { theme, styleHints, additionalContext, maxQueries, model } = req.body || {};
    const inspiration = await generateVisualInspiration(theme, {
      styleHints,
      additionalContext,
      maxQueries,
      model
    });
    res.json(inspiration);
  } catch (error) {
    console.error('Error generating visual inspiration:', error);
    const status = /required/i.test(error.message) ? 400 : 500;
    res.status(status).json({ error: error.message || 'Failed to generate inspiration' });
  }
});

app.post('/api/references', (req, res) => {
  referenceUpload.array('images', REFERENCE_UPLOAD_MAX_COUNT)(req, res, async (err) => {
    if (err) {
      console.error('Reference upload error:', err);
      const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      return res.status(status).json({ error: err.message || 'Failed to upload images' });
    }

    if (!req.files || !req.files.length) {
      return res.status(400).json({ error: 'Please upload at least one image' });
    }

    try {
      const theme = req.body?.theme || '';
      const payload = await analyzeReferenceFiles(req.files, { theme });
      const responsePayload = {
        ...payload,
        images: payload.images.map((image) => ({
          ...image,
          previewUrl: `/uploads/${payload.referenceSetId}/${image.filename}`
        }))
      };
      res.json(responsePayload);
    } catch (processingError) {
      console.error('Reference processing error:', processingError);
      res.status(500).json({ error: processingError.message || 'Failed to analyze references' });
    }
  });
});

app.get('/api/references/:referenceSetId', async (req, res) => {
  try {
    const { referenceSetId } = req.params;
    const payload = await getReferenceSet(referenceSetId);
    if (!payload) {
      return res.status(404).json({ error: 'Reference set not found' });
    }
    res.json({
      ...payload,
      images: payload.images.map((image) => ({
        ...image,
        previewUrl: `/uploads/${payload.referenceSetId}/${image.filename}`
      }))
    });
  } catch (error) {
    console.error('Error retrieving reference set:', error);
    res.status(500).json({ error: 'Failed to load reference set' });
  }
});

app.delete('/api/references/:referenceSetId', async (req, res) => {
  try {
    const { referenceSetId } = req.params;
    const removed = await deleteReferenceSet(referenceSetId);
    if (!removed) {
      return res.status(404).json({ error: 'Reference set not found' });
    }
    res.json({ success: true });
  } catch (error) {
    console.error('Error deleting reference set:', error);
    res.status(500).json({ error: 'Failed to delete reference set' });
  }
});

app.get('/api/stats', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit, 10);
    const stats = await readStats(Number.isNaN(limit) ? undefined : limit);
    res.json({ stats });
  } catch (error) {
    console.error('Error reading stats:', error);
    res.status(500).json({ error: 'Failed to load stats history' });
  }
});

// Generate designs endpoint
app.post('/api/generate', async (req, res) => {
  try {
    const {
      theme,
      generateVariations,
      textModel,
      imageModel,
      contextModel,
      imagesPerTheme,
      imageSize,
      imageQuality,
      enableContextResearch,
      styleContextSuggestionCount,
      referenceSetId,
      visualInspiration,
      manualReferenceNotes,
      inspirationModelOverride
    } = req.body;

    if (!theme || theme.trim() === '') {
      return res.status(400).json({ error: 'Theme is required' });
    }

    const shouldGenerateVariations = String(generateVariations).toLowerCase() === 'true';
    console.log(`Starting generation for theme: "${theme}", variations: ${shouldGenerateVariations}`);

    const parseJsonMaybe = (value) => {
      if (!value) return null;
      if (typeof value === 'string') {
        try {
          return JSON.parse(value);
        } catch (error) {
          console.warn('Failed to parse JSON payload from client:', error.message);
          return null;
        }
      }
      return value;
    };

    let referenceSet = null;
    if (referenceSetId) {
      referenceSet = await getReferenceSet(referenceSetId);
      if (!referenceSet) {
        return res.status(404).json({ error: 'Reference set not found. Please re-upload your images.' });
      }
    }

    const rawInspiration = parseJsonMaybe(visualInspiration);
    const inspirationData = rawInspiration?.inspiration || rawInspiration || null;
    const inspirationModel = rawInspiration?.modelUsed || rawInspiration?.model || inspirationModelOverride || null;

    // Set up SSE (Server-Sent Events) for progress updates
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    const sendProgress = (data) => {
      res.write(`data: ${JSON.stringify(data)}\n\n`);
    };

    try {
      const sanitizeBoolean = (value) => {
        if (typeof value === 'boolean') return value;
        if (typeof value === 'string') {
          const lower = value.toLowerCase();
          if (lower === 'true') return true;
          if (lower === 'false') return false;
        }
        return undefined;
      };

      const parseImagesPerTheme = (value) => {
        if (value === undefined || value === null || value === '') return undefined;
        const parsed = parseInt(value, 10);
        if (Number.isNaN(parsed) || parsed <= 0) return undefined;
        return parsed;
      };

      const sanitizeOption = (value, options) => {
        if (!value || typeof value !== 'string') return undefined;
        const trimmed = value.trim();
        return options.includes(trimmed) ? trimmed : undefined;
      };

      const generationOptions = {
        textModel: sanitizeOption(textModel, TEXT_MODEL_OPTIONS),
        imageModel: sanitizeOption(imageModel, IMAGE_MODEL_OPTIONS),
        contextModel: sanitizeOption(contextModel, TEXT_MODEL_OPTIONS),
        enableContextResearch: sanitizeBoolean(enableContextResearch),
        imagesPerTheme: parseImagesPerTheme(imagesPerTheme),
        imageSize: sanitizeOption(imageSize, IMAGE_SIZE_OPTIONS),
        imageQuality: sanitizeOption(imageQuality, IMAGE_QUALITY_OPTIONS),
        referenceContext: referenceSet?.combinedInsights,
        referenceImages: referenceSet?.images,
        referenceSetId: referenceSet?.referenceSetId,
        manualReferenceNotes: manualReferenceNotes ? String(manualReferenceNotes) : undefined,
        visualInspiration: inspirationData,
        visualInspirationMeta: inspirationModel
          ? { model: inspirationModel }
          : undefined
      };

      if (styleContextSuggestionCount !== undefined) {
        const parsedStyleCount = parseInt(styleContextSuggestionCount, 10);
        if (!Number.isNaN(parsedStyleCount)) {
          generationOptions.styleContextSuggestionCount = parsedStyleCount;
        }
      }

      if (referenceSet) {
        sendProgress({
          status: 'reference_context',
          referenceSetId: referenceSet.referenceSetId,
          manualNotes: generationOptions.manualReferenceNotes || null,
          combinedInsights: referenceSet.combinedInsights || null,
          images: referenceSet.images.map((image) => ({
            id: image.id,
            index: image.index,
            filename: image.filename,
            previewUrl: `/uploads/${referenceSet.referenceSetId}/${image.filename}`,
            analysis: image.analysis
          }))
        });
      }

      if (inspirationData) {
        sendProgress({
          status: 'visual_inspiration',
          inspiration: inspirationData,
          model: inspirationModel || null
        });
      }

      const requestStartedAt = Date.now();
      const result = await generateDesigns(
        theme,
        shouldGenerateVariations,
        sendProgress,
        generationOptions
      );

      const totalDurationMs = Date.now() - requestStartedAt;

      const statRecord = {
        timestamp: new Date().toISOString(),
        theme,
        generateVariations: shouldGenerateVariations,
        models: result.models,
        durations: {
          prompt: result.promptDurationMs,
          total: totalDurationMs
        },
        imagesPerTheme: result.imagesPerTheme,
        imageSettings: result.imageSettings,
        imageStats: result.imageStats,
        context: {
          enabled: result.contextEnabled,
          notesCount: Array.isArray(result.contextNotes) ? result.contextNotes.length : 0
        },
        reference: {
          setId: referenceSet?.referenceSetId || null,
          imageCount: Array.isArray(referenceSet?.images) ? referenceSet.images.length : 0,
          continuity: Boolean(referenceSet?.combinedInsights),
          manualNotes: generationOptions.manualReferenceNotes ? generationOptions.manualReferenceNotes.length : 0
        },
        inspiration: {
          provided: Boolean(inspirationData),
          model: inspirationModel || null
        }
      };

      try {
        await recordGenerationStat(statRecord);
      } catch (statError) {
        console.warn('Failed to record generation stat:', statError.message);
      }
      
      sendProgress({
        status: 'complete',
        batchId: result.batchId,
        message: 'All designs generated successfully!',
        downloadUrl: `/api/download/${result.batchId}`,
        models: result.models,
        contextNotes: result.contextNotes,
        stylesApplied: result.stylesApplied,
        promptDurationMs: result.promptDurationMs,
        totalDurationMs,
        imageStats: result.imageStats,
        imagesPerTheme: result.imagesPerTheme,
        imageSettings: result.imageSettings,
        referenceSetId: result.referenceSetId || null,
        referenceInsights: result.referenceInsights || null,
        manualReferenceNotes: result.manualReferenceNotes || null,
        visualInspiration: result.visualInspiration || null,
        referenceAugmentations: result.referenceAugmentations || null
      });

      res.end();
    } catch (error) {
      console.error('Generation error:', error);
      sendProgress({
        status: 'error',
        message: error.message || 'An error occurred during generation'
      });
      res.end();
    }
  } catch (error) {
    console.error('Request error:', error);
    res.status(500).json({ error: 'Server error occurred' });
  }
});

// Get all batches
app.get('/api/batches', async (req, res) => {
  try {
    const batches = await getAllBatches();
    res.json({ batches });
  } catch (error) {
    console.error('Error fetching batches:', error);
    res.status(500).json({ error: 'Failed to fetch batches' });
  }
});

// Get batch info
app.get('/api/batch/:batchId', async (req, res) => {
  try {
    const { batchId } = req.params;
    const batchInfo = await getBatchInfo(batchId);
    
    if (!batchInfo) {
      return res.status(404).json({ error: 'Batch not found' });
    }

    res.json(batchInfo);
  } catch (error) {
    console.error('Error fetching batch info:', error);
    res.status(500).json({ error: 'Failed to fetch batch info' });
  }
});

// Download batch as zip
app.get('/api/download/:batchId', async (req, res) => {
  try {
    const { batchId } = req.params;
    const zipPath = await createBatchZip(batchId);

    if (!zipPath) {
      return res.status(404).json({ error: 'Batch not found' });
    }

    res.download(zipPath, `${batchId}.zip`, (err) => {
      if (err) {
        console.error('Download error:', err);
        if (!res.headersSent) {
          res.status(500).json({ error: 'Failed to download file' });
        }
      }
    });
  } catch (error) {
    console.error('Download error:', error);
    res.status(500).json({ error: 'Failed to create download' });
  }
});

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'development'
  });
});

// Start server
app.listen(PORT, () => {
  console.log(`
╔═══════════════════════════════════════════════════════╗
║   AI Graphic T-Shirt Design Generator                ║
║   Server running on http://localhost:${PORT}          ║
║                                                       ║
║   Ready to generate amazing designs! 🎨              ║
╚═══════════════════════════════════════════════════════╝
  `);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM received, shutting down gracefully...');
  process.exit(0);
});

process.on('SIGINT', () => {
  console.log('\nSIGINT received, shutting down gracefully...');
  process.exit(0);
});

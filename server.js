require('dotenv').config();
const express = require('express');
const path = require('path');
const rateLimit = require('express-rate-limit');
const { generateDesigns } = require('./services/openai.service');
const { getBatchInfo, getAllBatches } = require('./utils/fileManager');
const { createBatchZip } = require('./utils/zipUtil');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static('public'));
app.use('/generated', express.static('generated'));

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

// Generate designs endpoint
app.post('/api/generate', async (req, res) => {
  try {
    const { theme, generateVariations } = req.body;

    if (!theme || theme.trim() === '') {
      return res.status(400).json({ error: 'Theme is required' });
    }

    console.log(`Starting generation for theme: "${theme}", variations: ${generateVariations}`);

    // Set up SSE (Server-Sent Events) for progress updates
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    const sendProgress = (data) => {
      res.write(`data: ${JSON.stringify(data)}\n\n`);
    };

    try {
      const result = await generateDesigns(theme, generateVariations === 'true', sendProgress);
      
      sendProgress({
        status: 'complete',
        batchId: result.batchId,
        message: 'All designs generated successfully!',
        downloadUrl: `/api/download/${result.batchId}`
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

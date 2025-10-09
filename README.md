# AI Graphic T-Shirt Design Generator

A Node.js application that uses OpenAI's GPT and GPT-image-1 to generate SVG-style t-shirt graphics with transparent backgrounds, ready for t-shirt design programs.

## Features

- �️ Configure prompt model, image model, image count, size, and quality directly in the UI
- ⚡ Real-time SSE progress stream with live prompt updates and timers
- 🎨 Generate SVG-style prompts with **GPT-5** and render graphics with **GPT-image-1**
- 🔲 **Transparent backgrounds** - Ready for t-shirt design software
- 📈 Stats dashboard summarizing model choices, timings, and throughput
- 📦 Automatically zip designs for easy download
- 🌐 Clean web interface with Bootstrap
- 📁 Batch management and gallery view
- ⏱️ Rate limiting for API protection
- 💾 Local filesystem storage with organized batches
- 👕 **Perfect for screen printing, DTG, and heat transfer**

## Setup

1. Install dependencies:
```bash
npm install
```

2. Configure your OpenAI API key in `.env` file (already included)

3. Start the server:
```bash
npm start
```

4. Open your browser to:
```
http://localhost:3000
```

## Usage

1. Enter a theme (e.g., "Retro Gaming", "Ocean Wildlife", "Space Exploration")
2. Optionally enable "Generate Variations" for diverse interpretations
3. Click "Generate Designs"
4. Wait for the AI to create prompts and images (this may take a few minutes)
5. Download the zip file containing all images and prompts

## Project Structure

```
design_generator/
├── server.js              # Main Express server
├── services/
│   └── openai.service.js  # OpenAI API integration
├── utils/
│   ├── fileManager.js     # File operations and organization
│   └── zipUtil.js         # Zip file creation
├── public/
│   ├── index.html         # Main interface with real-time progress
│   ├── gallery.html       # Batch gallery view with download links
│   └── stats.html         # Generation analytics dashboard
├── generated/             # Generated designs storage
└── .env                   # Configuration
```

## API Endpoints

- `GET /` - Main interface
- `GET /gallery` - View all batches
- `GET /stats` - Dashboard surfacing generation metrics
- `POST /api/generate` - Generate designs
- `GET /api/batches` - List all batches
- `GET /api/download/:batchId` - Download batch as zip
- `GET /api/stats?limit=50` - Retrieve recent generation telemetry (JSON)

## Configuration

Edit `.env` to customize:
- OpenAI API key
- Model versions
- Image and batch settings
- Optional response format for images (URL vs. base64 payloads)
- Rate limiting

| Variable | Default | Description |
|----------|---------|-------------|
| `OPENAI_API_KEY` | _required_ | Personal or project API key with access to GPT-5 and GPT-image-1 |
| `GPT_MODEL` | `gpt-5` | Default chat completions model used to craft prompts |
| `IMAGE_MODEL` | `gpt-image-1` | Default images API model; set to `dall-e-3` to use the historical path |
| `IMAGE_RESPONSE_FORMAT` | _(unset)_ | Set to `b64_json` to receive base64 payloads instead of URLs |
| `IMAGES_PER_THEME` | `10` | Number of designs generated per batch |
| `IMAGE_SIZE` | `1024x1536` | Images API size string (`1024x1024`, `1024x1536`, `1536x1024`, or `auto`) |
| `IMAGE_QUALITY` | `high` | One of `low`, `medium`, `high`, or `auto` |
| `TEXT_MODEL_OPTIONS` | _(derived)_ | Comma-delimited list populating the prompt model dropdown |
| `IMAGE_MODEL_OPTIONS` | _(derived)_ | Comma-delimited list populating the image model dropdown |
| `IMAGES_PER_THEME_OPTIONS` | _(derived)_ | Allowed values for images per theme selector |
| `IMAGE_SIZE_OPTIONS` | _(derived)_ | Allowed values for the size selector |
| `IMAGE_QUALITY_OPTIONS` | _(derived)_ | Allowed values for the quality selector |
| `ENABLE_CONTEXT_RESEARCH` | `false` | Toggle default for context model assist |
| `CONTEXT_MODEL` | _(defaults to GPT model)_ | Model used for optional context research |
| `PORT` | `3000` | Express server port |
| `NODE_ENV` | `development` | Node environment tag used in logs and health response |
| `RATE_LIMIT_WINDOW_MS` | `10000` | Rate limiter window (ms) applied to `/api/generate` |
| `RATE_LIMIT_MAX_REQUESTS` | `1` | Max requests per window for the generation endpoint |

## Rate Limiting

Currently set to 1 request per 10 seconds from localhost to prevent API abuse.

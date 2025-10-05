# AI Graphic T-Shirt Design Generator

A Node.js application that uses OpenAI's GPT and DALL-E 3 to generate SVG-style t-shirt graphics with transparent backgrounds, ready for t-shirt design programs.

## Features

- 🎨 Generate 10 unique t-shirt design prompts per theme using **GPT-5**
- 🖼️ Create high-quality SVG-style graphics (1024x1792) using **GPT-image-1**
- 🔲 **Transparent backgrounds** - Ready for t-shirt design software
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
│   ├── index.html         # Main interface
│   └── gallery.html       # Batch gallery view
├── generated/             # Generated designs storage
└── .env                   # Configuration
```

## API Endpoints

- `GET /` - Main interface
- `GET /gallery` - View all batches
- `POST /api/generate` - Generate designs
- `GET /api/batches` - List all batches
- `GET /api/download/:batchId` - Download batch as zip

## Configuration

Edit `.env` to customize:
- OpenAI API key
- Model versions
- Image settings (size, quality)
- Rate limiting
- Number of designs per theme

## Rate Limiting

Currently set to 1 request per 10 seconds from localhost to prevent API abuse.

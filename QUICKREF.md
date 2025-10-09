# 🚀 Quick Reference Card

## What This App Does

Generates **SVG-style t-shirt graphics with TRANSPARENT backgrounds** ready for:
- ✅ T-shirt design programs (Printful, Printify, etc.)
- ✅ Screen printing
- ✅ DTG printing
- ✅ Heat transfer
- ✅ Any mockup generator

**All graphics are isolated designs with NO backgrounds!**

## Start Server
```bash
npm start
# or
./start.sh
```

## Access Application
- **Main Generator:** http://localhost:3000
- **Gallery View:** http://localhost:3000/gallery
- **Health Check:** http://localhost:3000/api/health

## Key Files to Edit

| File | Purpose |
|------|---------|
| `.env` | API keys and configuration |
| `server.js` | API endpoints and routing |
| `services/openai.service.js` | AI prompt/image generation |
| `public/index.html` | Main UI |
| `public/gallery.html` | Gallery UI |

## Important Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/` | Main interface |
| `GET` | `/gallery` | Gallery view |
| `POST` | `/api/generate` | Generate designs (SSE) |
| `GET` | `/api/batches` | List all batches |
| `GET` | `/api/batch/:id` | Get batch details |
| `GET` | `/api/download/:id` | Download ZIP |

## Environment Variables

```env
OPENAI_API_KEY=sk-...           # Required
GPT_MODEL=gpt-5                 # GPT-5 for prompt generation
IMAGE_MODEL=gpt-image-1         # Image generation model
IMAGE_RESPONSE_FORMAT=...       # Optional: set to b64_json for base64 payloads
PORT=3000                        # Server port
IMAGES_PER_THEME=10             # Designs per batch
IMAGE_SIZE=1024x1536            # Use 1024x1024, 1024x1536, 1536x1024, or auto
IMAGE_QUALITY=high              # 'low', 'medium', 'high', or 'auto'
RATE_LIMIT_WINDOW_MS=10000      # Rate limit window
RATE_LIMIT_MAX_REQUESTS=1       # Max requests per window
```

## Common Commands

```bash
# Install dependencies
npm install

# Start server
npm start

# Development mode (auto-reload)
npm run dev

# Make script executable
chmod +x start.sh

# View logs
# Check terminal where server is running
```

## Folder Structure

```
design_generator/
├── server.js              # Main server
├── services/              # AI services
├── utils/                 # Utilities
├── public/                # Frontend
├── generated/             # Design batches
└── zips/                  # Download files
```

## Typical Workflow

1. **Start:** `npm start`
2. **Open:** http://localhost:3000
3. **Enter Theme:** e.g., "Retro Gaming"
4. **Optional:** Enable variations
5. **Generate:** Click button
6. **Wait:** 2-5 minutes
7. **Download:** ZIP file with 10 designs
8. **View Gallery:** See all batches

## Generation Time

- **Prompt Generation:** ~5-10 seconds
- **Image Generation:** ~15-20 seconds per image
- **Total for 10 images:** ~2-5 minutes

## Cost per Batch (estimate)

- **GPT-5 prompts:** ~$0.03-0.06
- **GPT-image-1 HD:** ~$1.20
- **Total:** ~$1.23-1.26 per 10 designs

## Rate Limits

- **Requests:** 1 per 10 seconds
- **Prevents:** API abuse
- **Wait time:** 10 seconds between batches

## Theme Examples

✅ **Good:**
- "80s Synthwave Sunset Vibes"
- "Minimalist Mountain Wildlife"
- "Cyberpunk Street Culture"

❌ **Too Vague:**
- "Cool stuff"
- "Animals"
- "Design"

## Troubleshooting

| Issue | Solution |
|-------|----------|
| Rate limit error | Wait 10 seconds |
| API key error | Check `.env` file |
| No images | Check OpenAI credits |
| Server won't start | Run `npm install` |
| Port in use | Change PORT in `.env` |

## Project Status

✅ Fully implemented and tested
✅ All dependencies installed
✅ Server running successfully
✅ Ready for use!

---

**Happy designing! 🎨**

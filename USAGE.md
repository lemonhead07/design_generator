# 🎨 AI T-Shirt Design Generator - Usage Guide

## Quick Start

1. **Start the server:**
   ```bash
   npm start
   # or
   ./start.sh
   ```

2. **Open your browser:**
   Navigate to `http://localhost:3000`

3. **Generate designs:**
   - Enter a creative theme (e.g., "Vintage Motorcycles", "Tropical Paradise")
   - Optionally check "Generate Variations" for diverse artistic styles
   - Click "Generate 10 Designs"
   - Wait 2-5 minutes for completion
   - Download your ZIP file with transparent background graphics!

## 🔲 Transparent Background Graphics

**IMPORTANT:** All generated designs have transparent backgrounds and are optimized for t-shirt design programs!

### What This Means:
- ✅ **No background elements** - Only the graphic/illustration itself
- ✅ **SVG-style vector aesthetic** - Clean, professional look
- ✅ **Ready for design software** - Import directly into your t-shirt mockup tools
- ✅ **Print-ready** - Suitable for screen printing, DTG, or heat transfer
- ✅ **Easy to use** - Just drag and drop into your design program

### Compatible With:
- Printful Designer
- Printify Design Tool
- Adobe Illustrator
- Canva
- Photoshop (place on any background)
- Any t-shirt mockup generator
- Screen printing software

## Features Explained

### 🎯 Theme Generation
The app uses **GPT-5** to create 10 unique, detailed prompts based on your theme. Each prompt is crafted specifically for t-shirt graphic design with focus on:
- Visual composition
- Color schemes
- Artistic style
- Print-ready design concepts

### 🎨 Design Variations
**Without Variations (Default):**
- Creates a cohesive collection around your theme
- Designs work well together as a series
- Consistent style with unique elements

**With Variations Enabled:**
- Explores diverse artistic interpretations
- Multiple styles: minimalist, vintage, retro, modern, abstract, etc.
- More creative range and experimentation

### 🖼️ Image Generation
- Uses **GPT-image-1** (OpenAI's latest multimodal image generation model via Chat Completions API)
- **Fallback:** Automatically uses DALL-E 3 if GPT-image-1 is unavailable
- **Size:** 1024x1792 pixels (portrait orientation, perfect for t-shirts)
- **Quality:** HD (highest available quality)
- **Background:** TRANSPARENT - ready for t-shirt design programs
- **Style:** SVG-style vector aesthetic, clean and professional
- Professional, print-ready graphics for apparel

### 📦 Batch Management
Each generation creates a batch containing:
- 10 high-quality PNG images
- `metadata.json` - Full generation details
- `prompts.txt` - Original and revised prompts for each design
- All packaged in a downloadable ZIP file

### 🔒 Rate Limiting
- **1 request per 10 seconds** from localhost
- Prevents API abuse and excessive costs
- Ensures fair usage

## File Structure

```
design_generator/
├── server.js                 # Express server with API endpoints
├── services/
│   └── openai.service.js    # GPT-4 & DALL-E 3 integration
├── utils/
│   ├── fileManager.js       # Batch organization & storage
│   └── zipUtil.js           # ZIP file creation
├── public/
│   ├── index.html           # Main generation interface
│   └── gallery.html         # View all batches
├── generated/               # Saved design batches
│   └── [batch-id]/
│       ├── design_01.png
│       ├── design_02.png
│       ├── ...
│       ├── metadata.json
│       └── prompts.txt
└── zips/                    # Generated ZIP files

```

## API Endpoints

### Generate Designs
```bash
POST /api/generate
Content-Type: application/json

{
  "theme": "Retro Gaming",
  "generateVariations": "true"
}

# Returns Server-Sent Events with progress updates
```

### Get All Batches
```bash
GET /api/batches

# Returns array of batch metadata
```

### Get Batch Details
```bash
GET /api/batch/:batchId

# Returns full batch info with image URLs
```

### Download Batch
```bash
GET /api/download/:batchId

# Downloads ZIP file of the batch
```

## Configuration (.env)

```env
# OpenAI API Key (REQUIRED)
OPENAI_API_KEY=your_key_here

# Model Configuration
GPT_MODEL=gpt-4-turbo-preview      # For prompt generation
DALLE_MODEL=dall-e-3                # For image generation

# Server Settings
PORT=3000
NODE_ENV=development

# Image Settings
IMAGES_PER_THEME=10                 # Number of designs per batch
IMAGE_SIZE=1024x1792                # Portrait orientation
IMAGE_QUALITY=hd                    # 'standard' or 'hd'

# Rate Limiting
RATE_LIMIT_WINDOW_MS=10000          # 10 seconds
RATE_LIMIT_MAX_REQUESTS=1           # 1 request per window
```

## Tips for Best Results

### Theme Ideas
- **Specific is better:** "80s Synthwave Sunset" vs "Sunset"
- **Add context:** "Japanese Street Food Culture" vs "Food"
- **Combine concepts:** "Geometric Mountain Wildlife" 
- **Include style hints:** "Minimalist Ocean Conservation"

### Examples of Great Themes
- ✅ "Retro Sci-Fi Space Exploration"
- ✅ "Vintage National Park Posters"
- ✅ "Cyberpunk Street Cats"
- ✅ "Art Deco Coffee Culture"
- ✅ "Gothic Victorian Florals"

### Examples of Vague Themes (less optimal)
- ❌ "Cool"
- ❌ "Animals"
- ❌ "Design"
- ❌ "Art"

## Troubleshooting

### Rate Limit Error
**Problem:** "Too many requests. Please wait 10 seconds..."
**Solution:** Wait 10 seconds between generation requests

### API Key Error
**Problem:** "Invalid API key"
**Solution:** Check your `.env` file has the correct `OPENAI_API_KEY`

### Generation Fails
**Problem:** Generation stops or errors occur
**Solution:** 
- Check your OpenAI account has sufficient credits
- Verify internet connection
- Check server logs for detailed error messages

### Images Not Downloading
**Problem:** ZIP file is empty or missing images
**Solution:**
- Check `generated/[batch-id]` folder for PNG files
- Verify sufficient disk space
- Try regenerating the batch

## Cost Considerations

### Approximate Costs (as of 2024)
Per batch of 10 designs:
- **GPT-4 Turbo:** ~$0.02-0.05 (prompt generation)
- **DALL-E 3 HD (1024x1792):** ~$1.20 ($0.12 per image × 10)
- **Total per batch:** ~$1.22-1.25

**Daily usage example:**
- 10 batches = 100 designs = ~$12-13
- 5 batches = 50 designs = ~$6-7

### Tips to Reduce Costs
1. Use "standard" quality instead of "hd" in `.env` (50% cost reduction)
2. Reduce `IMAGES_PER_THEME` to 5 or 3
3. Use smaller image sizes (1024x1024)
4. Generate batches thoughtfully with clear themes

## Development

### Run in Development Mode
```bash
npm run dev  # Uses nodemon for auto-restart
```

### Add New Features
- **Server routes:** Edit `server.js`
- **AI logic:** Edit `services/openai.service.js`
- **File handling:** Edit `utils/fileManager.js` or `utils/zipUtil.js`
- **UI:** Edit `public/index.html` or `public/gallery.html`

## Gallery View

Access at `http://localhost:3000/gallery`

Features:
- View all generated batches
- See thumbnails of all designs
- Click images for full preview
- Download any batch as ZIP
- Organized by date (newest first)

## Future Enhancements (Optional)

Potential additions:
- [ ] Database integration (MongoDB/PostgreSQL)
- [ ] User authentication
- [ ] Design editing/variations
- [ ] Batch comparison
- [ ] Export to print services
- [ ] Design rating/favorites
- [ ] Share designs via link
- [ ] Custom image sizes
- [ ] Background removal
- [ ] Color palette extraction

## Support

For issues or questions:
1. Check this guide
2. Review server logs in terminal
3. Verify `.env` configuration
4. Check OpenAI API status

---

**Enjoy creating amazing t-shirt designs! 🎨👕**

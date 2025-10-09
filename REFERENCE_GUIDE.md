# Reference Images & Visual Inspiration - Quick Guide

## Overview
The design generator now supports **visual inspiration search** and **reference image upload** to help you create consistent character designs and extract style cues from existing artwork.

---

## Visual Inspiration Search

### What it does
Generates AI-curated search queries, framing ideas, color palettes, and visual keywords to inspire your design prompts based on your theme.

### How to use
1. Enter your theme (e.g., "Retro Gaming", "Ocean Wildlife")
2. Click the **Visual Inspiration Search** section to expand it
3. Click **Search for Inspiration**
4. Review the generated:
   - **Search Queries** - Ideas for searching stock sites or references
   - **Keywords** - Single words useful for tagging or prompting
   - **Framing Ideas** - Camera/composition suggestions
   - **Color Palettes** - Recommended color schemes
   - **Lighting Notes** - Mood and lighting cues

The inspiration data is automatically included in your prompt generation to enrich the output.

---

## Reference Image Upload

### What it does
Analyzes your uploaded images to:
- Identify **recurring characters** for consistency across designs
- Extract **style directives** (medium, visual traits)
- Provide **composition and framing** insights
- Generate **prompt augmentations** ready to use

All analyzed images are processed concurrently for speed (default: 2 at a time, configurable via `REFERENCE_ANALYSIS_CONCURRENCY`).

### How to use
1. Expand the **Reference Images** section
2. Click **Choose Files** and select up to 6 images (PNG/JPG/WEBP/GIF)
   - Max file size: 5MB per image (configurable via `REFERENCE_UPLOAD_MAX_BYTES`)
3. (Optional) Add **Manual Continuity Notes** - specific instructions like "Keep the robot character with blue eyes"
4. Click **Analyze References**
5. Review the analysis:
   - **Board Summary** - Overall direction and feeling
   - **Recurring Characters** - Characters found across images
   - **Style Directives** - Visual style guidance
   - Preview thumbnails of uploaded images

The reference continuity guidance is automatically applied to keep characters and themes consistent across all generated designs.

---

## API Endpoints

### `POST /api/inspiration/search`
Generate visual inspiration from a theme.

**Request Body:**
```json
{
  "theme": "Retro Gaming",
  "styleHints": ["pixel art", "8-bit"],
  "additionalContext": "Focus on arcade cabinets",
  "maxQueries": 6,
  "model": "gpt-5-mini"
}
```

**Response:**
```json
{
  "theme": "Retro Gaming",
  "modelUsed": "gpt-5-mini",
  "inspiration": {
    "boardSummary": "...",
    "searchQueries": [
      { "query": "retro arcade pixel art", "rationale": "..." }
    ],
    "framingIdeas": ["..."],
    "detailNotes": ["..."],
    "colorPalettes": ["..."],
    "lightingNotes": ["..."],
    "keywords": ["..."]
  }
}
```

---

### `POST /api/references`
Upload and analyze reference images.

**Request:**
- Content-Type: `multipart/form-data`
- Form fields:
  - `theme` (optional): The design theme
  - `images`: Array of image files (max 6)

**Response:**
```json
{
  "referenceSetId": "2025-10-09T...",
  "theme": "Space Cats",
  "createdAt": "2025-10-09T...",
  "images": [
    {
      "id": "...",
      "index": 1,
      "filename": "...",
      "mimeType": "image/png",
      "size": 123456,
      "originalName": "cat1.png",
      "previewUrl": "/uploads/.../cat1.png",
      "analysis": {
        "title": "...",
        "primarySubjects": ["..."],
        "visualDescriptors": ["..."],
        "characterNotes": ["..."],
        "composition": "...",
        "colorPalette": ["..."],
        "lighting": "...",
        "mood": "...",
        "promptAugmentations": ["..."]
      }
    }
  ],
  "combinedInsights": {
    "boardSummary": "...",
    "recurringCharacters": ["..."],
    "styleDirectives": ["..."],
    "continuityNotes": ["..."],
    "keywords": ["..."],
    "promptDirectives": ["..."]
  }
}
```

---

### `GET /api/references/:referenceSetId`
Retrieve a previously analyzed reference set.

**Response:** Same as `POST /api/references`

---

### `DELETE /api/references/:referenceSetId`
Delete a reference set and its uploaded images.

**Response:**
```json
{
  "success": true
}
```

---

## Integration with Generation

When you generate designs with references and/or inspiration:

```javascript
POST /api/generate
{
  "theme": "Space Cats",
  "generateVariations": "true",
  "imagesPerTheme": 10,
  // ... other config
  "visualInspiration": "{...}", // JSON string from /api/inspiration/search
  "referenceSetId": "2025-10-09T...", // from /api/references
  "manualReferenceNotes": "Keep the orange tabby as the main character"
}
```

The backend will:
1. Load the reference set analysis
2. Parse the visual inspiration payload
3. Augment prompts with:
   - Inspiration keywords, framing ideas, color palettes
   - Reference character continuity notes
   - Style directives from analyzed images
   - Prompt fragments extracted from references
   - Manual continuity notes

---

## Environment Variables

```bash
# Reference Analysis
REFERENCE_ANALYSIS_MODEL=gpt-4.1-mini
REFERENCE_ANALYSIS_CONCURRENCY=2
REFERENCE_UPLOAD_MAX_BYTES=5242880  # 5MB
REFERENCE_UPLOAD_MAX_COUNT=6

# Visual Inspiration
VISUAL_INSPIRATION_MODEL=gpt-5-mini
```

---

## File Storage

- **Uploaded references:** `uploads/<referenceSetId>/`
- **Analysis metadata:** `uploads/<referenceSetId>/analysis.json`
- **Generated batches:** `generated/<batchId>/` (includes reference metadata)

All uploads are `.gitignore`'d and should be cleaned up periodically.

---

## Tips

1. **Better continuity:** Upload multiple angles/poses of the same character
2. **Style consistency:** Upload references with similar artistic styles
3. **Combine both:** Use inspiration search for ideation, then upload references for character lock-in
4. **Manual notes:** Add specific details the AI might miss ("keep the robot's antenna bent to the left")
5. **Image size:** Downscale large images before upload to stay under the 5MB limit

---

## Example Workflow

1. Enter theme: "Cyberpunk Detective Cats"
2. Click **Search for Inspiration** → Get color palettes (neon purple, electric blue), keywords (noir, holographic)
3. Upload 3 reference images of your detective cat character
4. Add manual note: "Detective cat always wears a fedora and trench coat"
5. Click **Analyze References** → AI extracts recurring features
6. Generate 10 designs → All designs maintain character consistency with cyberpunk aesthetic

---

## Limitations

- Max 6 images per reference set (configurable)
- 5MB per image (configurable)
- Supported formats: PNG, JPG, WEBP, GIF
- Reference analysis uses OpenAI's vision model (ensure API key has access)
- Concurrent analysis helps speed but respects rate limits

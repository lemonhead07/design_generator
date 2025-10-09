# Update Log - 2025-10-05

## Latest Adjustment (post-release)
- Adopted `gpt-image-1` for image generation via the Images API, retaining compatibility with `dall-e-3` via environment override
- Documented optional `IMAGE_RESPONSE_FORMAT` to handle URL vs. base64 responses
- Updated UI and docs to reference GPT-5 + GPT-image-1 pair explicitly

## Changes Applied (earlier correction)

### 1. Model Configuration (CORRECTED)
- **GPT Model**: Using `gpt-5` for prompt generation (via Chat Completions API)
- **Image Model**: Using `dall-e-3` for image generation (via Images API)
- **Temperature**: Removed (GPT-5 only supports default value of 1)
- **Historical Note**: Earlier in the day the OpenAI Images API did not expose "gpt-image-1". We temporarily switched to DALL-E 3 until the new model became available.

### 2. Transparent Background Optimization
- Enhanced prompts to explicitly request transparent backgrounds
- All graphics are isolated designs (no background elements)
- SVG-style vector aesthetic for print-ready output
- DALL-E 3 will interpret transparency requirements in prompts

### 3. API Integration
- **GPT-5**: Chat Completions API for generating design prompts
- **DALL-E 3**: Images API (`openai.images.generate()`) for creating graphics
- Proper OpenAI API endpoints per official documentation

### 4. Bug Fixes
- Fixed temperature parameter error with GPT-5
- Corrected image model from non-existent "gpt-image-1" to "dall-e-3"
- Updated UI to show correct model names (GPT-5, DALL-E 3)
- Removed unnecessary fallback logic

## Current Stack
- **Prompt Generation**: GPT-5 (Chat Completions API)
- **Image Generation**: GPT-image-1 (Images API) — set `IMAGE_MODEL=dall-e-3` to opt into the historical flow
- **Output**: 10x transparent background PNG images (1024x1792)
- **Format**: SVG-style graphics ready for t-shirt design software

## Server
Running at: http://localhost:3000

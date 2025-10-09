# Copilot instructions for `design_generator`

## Architecture snapshot
- Node/Express server in `server.js` exposes the HTTP UI plus JSON API; static pages live under `public/`.
- `services/openai.service.js` orchestrates GPT prompt generation and GPT-image-1 artwork creation, emitting progress via a callback.
- `utils/fileManager.js` manages on-disk batches under `generated/<timestamp_uuid>/` with `metadata.json` and `prompts.txt`.
- `utils/zipUtil.js` lazily caches ZIP archives in `zips/` so repeated downloads reuse existing files.

## Generation flow
- `POST /api/generate` opens an SSE stream and calls `generateDesigns(theme, variations, sendProgress)`.
- Order of work: prompt generation → per-image loop → batch save → remote image downloads → final SSE `complete` message.
- The UI expects status codes: `generating_prompts`, `prompts_generated`, `generating_image`, `saving`, `downloading`, `complete`, and `error`; preserve them when changing callbacks.
- A 1s delay sits between image requests to ease OpenAI rate limits; adjust carefully if you parallelize.

## Storage conventions
- Images are saved as `design_##.png` with zero padding; metadata references these filenames—update both if you rename files.
- `saveBatch` writes `metadata.json` plus `prompts.txt`; extend metadata there so the gallery stays in sync.
- `getAllBatches` assumes each batch directory contains PNGs and metadata; keep that invariant if you add extra assets.

## External services & env
- Relies on the `openai` SDK v4: text via `openai.chat.completions.create` (default model `gpt-5`), images via `openai.images.generate` (default `gpt-image-1`).
- Image responses may return either temporary URLs or base64 payloads; downstream helpers accept both, so keep `downloadImage` in sync if you tweak the flow.
- `.env` must provide `OPENAI_API_KEY`; optional overrides include `IMAGES_PER_THEME`, `IMAGE_SIZE`, `IMAGE_QUALITY` (`low`/`medium`/`high`/`auto`), `IMAGE_RESPONSE_FORMAT`, `RATE_LIMIT_*`, and `PORT`.
- Express rate limiting (default 1 request per 10 s) wraps `/api/generate`; update `README.md`/`USAGE.md` if you tweak those limits.

## Frontend expectations
- `public/index.html` parses SSE chunks line-by-line; keep payloads JSON-serializable and send incremental updates, not arrays of events.
- `public/gallery.html` first hits `/api/batches` then `/api/batch/:id`; align response fields if you change batch metadata.
- Download buttons depend on `/api/download/:batchId` returning a ready ZIP; ensure `createBatchZip` surfaces an existing path even after cleanups.

## Local workflows
- Install dependencies with `npm install`; run `npm start` or `npm run dev` (nodemon). `./start.sh` bootstraps dependencies, required directories, and checks `.env`.
- Generated assets live in `generated/` and `zips/`; they are ignored by git and may need manual cleanup.

## Gotchas
- `generateVariations` arrives from the UI as the string `'true'`/`'false'`; normalize it before boolean logic when refactoring requests.
- Axios downloads use a 30 s timeout; if you add retries, make sure failures still notify the SSE stream to prevent hanging clients.
- Graceful shutdown handlers already listen for `SIGTERM`/`SIGINT`; reuse them if you introduce background workers or schedulers.

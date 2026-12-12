# AI Viral Shorts Maker

Turn long-form videos (MP4, MOV, WebM) into viral 9:16 vertical shorts with AI highlight detection, smart face-tracking crop, and animated captions.

## Requirements

- Node.js 20+ (tested on Node 22)
- FFmpeg & FFprobe (`ffmpeg` and `ffprobe` available in `PATH`)
- A Gemini API key (`GEMINI_API_KEY`)

## Setup & Run

1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure environment variables:
   ```bash
   cp .env.example .env
   # Set GEMINI_API_KEY in .env
   ```
3. Start development server on port 3000:
   ```bash
   npm run dev
   ```
4. Build for production:
   ```bash
   npm run build
   npm start
   ```

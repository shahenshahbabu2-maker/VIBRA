import 'dotenv/config';
import { ZipArchive } from 'archiver';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';

const ALLOWED_MEDIA_EXTS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.gif',
  '.mp4',
  '.mov',
  '.webm',
  '.m4v',
]);

const ALLOWED_MEDIA_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'video/mp4',
  'video/quicktime',
  'video/webm',
  'video/x-m4v',
]);

const MEDIA_ROOT = path.resolve(process.cwd(), '.media');
if (!fs.existsSync(MEDIA_ROOT)) {
  fs.mkdirSync(MEDIA_ROOT, { recursive: true });
}

function safeResolve(baseDir: string, target: string): string {
  const resolved = path.resolve(baseDir, target);
  if (!resolved.startsWith(baseDir + path.sep) && resolved !== baseDir) {
    throw new Error('Path escapes allowed media directory');
  }
  return resolved;
}

const uploadRateMap = new Map<string, { count: number; resetAt: number }>();
function checkUploadRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = uploadRateMap.get(ip);
  if (!entry || now > entry.resetAt) {
    uploadRateMap.set(ip, { count: 1, resetAt: now + 15 * 60 * 1000 });
    return true;
  }
  if (entry.count >= 60) return false;
  entry.count += 1;
  return true;
}

function inferMimeType(ext: string, provided?: string): string {
  if (ext === '.mov') return 'video/quicktime';
  if (ext === '.webm') return 'video/webm';
  if (ext === '.mp4' || ext === '.m4v') return 'video/mp4';
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.gif') return 'image/gif';
  if (
    provided &&
    (provided.startsWith('video/') || provided.startsWith('image/'))
  ) {
    return provided;
  }
  return 'application/octet-stream';
}

const mediaStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    if (!fs.existsSync(MEDIA_ROOT)) {
      fs.mkdirSync(MEDIA_ROOT, { recursive: true });
    }
    cb(null, MEDIA_ROOT);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeExt = ALLOWED_MEDIA_EXTS.has(ext) ? ext : '.jpg';
    const mediaId = `med_${crypto.randomBytes(8).toString('hex')}`;
    cb(null, `${mediaId}${safeExt}`);
  },
});

const mediaUpload = multer({
  storage: mediaStorage,
  limits: {
    fileSize: 250 * 1024 * 1024, // 250 MB max for social media assets
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_MEDIA_EXTS.has(ext) && !ALLOWED_MEDIA_MIMES.has(file.mimetype)) {
      cb(
        new Error(
          'Only JPG, PNG, WebP, GIF, MP4, MOV, and WebM files are allowed.'
        )
      );
      return;
    }
    cb(null, true);
  },
});

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // VIBRA Social Media upload (images & videos for posts, stories, reels, avatars, messages)
  app.post(
    '/api/media/upload',
    (req: Request, res: Response, next: NextFunction) => {
      const ip = req.ip || 'local';
      if (!checkUploadRateLimit(ip)) {
        res
          .status(429)
          .json({ error: 'Too many uploads. Please try again shortly.' });
        return;
      }
      next();
    },
    mediaUpload.single('file'),
    (req: Request, res: Response) => {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'Please select an image or video file.' });
        return;
      }
      const ext = path.extname(file.filename).toLowerCase();
      const isVideo = ['.mp4', '.mov', '.webm', '.m4v'].includes(ext);
      res.status(201).json({
        mediaId: path.basename(file.filename, ext),
        fileName: file.filename,
        url: `/api/media/${file.filename}`,
        mediaType: isVideo ? 'video' : 'image',
        fileSize: file.size,
      });
    }
  );

  // Serve VIBRA uploaded social media with HTTP Range support for videos
  app.get('/api/media/:fileName', (req: Request, res: Response) => {
    const fileName = String(req.params.fileName);
    if (
      !/^med_[a-f0-9]{16}\.(jpg|jpeg|png|webp|gif|mp4|mov|webm|m4v)$/i.test(
        fileName
      )
    ) {
      res.status(400).json({ error: 'Invalid media identifier.' });
      return;
    }
    const filePath = safeResolve(MEDIA_ROOT, fileName);
    if (!fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Media file not found.' });
      return;
    }

    const ext = path.extname(fileName).toLowerCase();
    const contentType = inferMimeType(ext);
    const stat = fs.statSync(filePath);
    const fileSize = stat.size;
    const range = req.headers.range;

    if (range && contentType.startsWith('video/')) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
      if (
        Number.isNaN(start) ||
        Number.isNaN(end) ||
        start >= fileSize ||
        end >= fileSize ||
        start > end
      ) {
        res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
        return;
      }
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${fileSize}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': end - start + 1,
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=31536000',
      });
      fs.createReadStream(filePath, { start, end }).pipe(res);
      return;
    }

    res.writeHead(200, {
      'Content-Length': fileSize,
      'Accept-Ranges': 'bytes',
      'Content-Type': contentType,
      'Cache-Control': 'public, max-age=31536000',
    });
    fs.createReadStream(filePath).pipe(res);
  });

  // Download the complete working project source code as a clean ZIP archive
  app.get('/api/project-zip', (_req: Request, res: Response) => {
    const root = path.resolve(process.cwd());
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="vibra-project.zip"'
    );

    const archive = new ZipArchive({ zlib: { level: 7 } });
    archive.on('error', (err: Error) => {
      if (!res.headersSent) {
        res.status(500).json({ error: err.message });
      } else {
        res.end();
      }
    });

    archive.pipe(res);

    const topFiles = [
      'package.json',
      'tsconfig.json',
      'vite.config.ts',
      'index.html',
      'metadata.json',
      '.env.example',
      '.gitignore',
      'README.md',
      'server.ts',
      'firebase-applet-config.json',
      'firebase-blueprint.json',
      'firestore.rules',
      'eslint.config.js',
      'security_spec.md',
      'firestore.rules.test.ts',
    ];
    for (const f of topFiles) {
      const full = path.join(root, f);
      if (fs.existsSync(full)) {
        archive.file(full, { name: `vibra-project/${f}` });
      }
    }

    for (const dirName of ['src', 'public']) {
      const dirPath = path.join(root, dirName);
      if (fs.existsSync(dirPath)) {
        archive.directory(dirPath, `vibra-project/${dirName}`);
      }
    }

    void archive.finalize();
  });

  // Multer & API error handler
  app.use(
    (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
      const message =
        err instanceof Error ? err.message : 'Unexpected server error.';
      res.status(400).json({ error: message });
    }
  );

  // Vite dev middleware or static production serving
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`VIBRA server listening on http://0.0.0.0:${port}`);
  });
}

void startServer();

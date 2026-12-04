import 'dotenv/config';

import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { Request, Response } from 'express';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { join } from 'path';
import { AppModule } from './app.module';

let appPromise: Promise<NestExpressApplication> | undefined;

const STATIC_ALLOWED_ORIGINS = [
  'http://localhost:5173',
  'http://localhost:3000',
  'https://einvite-icc6.vercel.app',
];

const CORS_METHODS = 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS';
const CORS_HEADERS = 'Content-Type,Authorization,Accept,X-Requested-With';

function getAllowedOrigins(): string[] {
  const envOrigins = (process.env.FRONTEND_URL || '')
    .split(',')
    .map(origin => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  return Array.from(new Set([...STATIC_ALLOWED_ORIGINS, ...envOrigins]));
}

function isAllowedOrigin(origin?: string): boolean {
  if (!origin) return true;
  const normalized = origin.replace(/\/+$/, '');
  if (getAllowedOrigins().includes(normalized)) return true;
  return /^https:\/\/einvite-icc6(-[a-z0-9-]+)*\.vercel\.app$/i.test(normalized);
}

function applyCorsHeaders(request: Request, response: Response): void {
  const origin = request.headers.origin;
  response.setHeader('Vary', 'Origin');

  if (origin && isAllowedOrigin(origin)) {
    response.setHeader('Access-Control-Allow-Origin', origin);
    response.setHeader('Access-Control-Allow-Credentials', 'true');
    response.setHeader('Access-Control-Allow-Methods', CORS_METHODS);
    response.setHeader('Access-Control-Allow-Headers', CORS_HEADERS);
  }
}

async function createApp(): Promise<NestExpressApplication> {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error('JWT_SECRET must be configured with at least 32 characters.');
  }

  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false });
  // Template previewImage may contain the small-image data URL fallback used on Vercel.
  app.useBodyParser('json', { limit: '2mb' });
  app.useBodyParser('urlencoded', { extended: true, limit: '2mb' });
  app.set('trust proxy', process.env.NODE_ENV === 'production' ? 1 : false);
  app.use((req: Request, res: Response, next: () => void) => {
    applyCorsHeaders(req, res);
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  if (!process.env.VERCEL) {
    app.useStaticAssets(join(process.cwd(), 'uploads'), { prefix: '/uploads/' });
  }
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  return app;
}

async function bootstrapLocal() {
  const app = await (appPromise ??= createApp());
  await app.listen(Number(process.env.PORT) || 3000, '0.0.0.0');
}

export default async function handler(request: Request, response: Response) {
  applyCorsHeaders(request, response);

  if (request.method === 'OPTIONS') {
    response.statusCode = 204;
    response.end();
    return;
  }

  const originalWriteHead = response.writeHead.bind(response);
  response.writeHead = ((...args: Parameters<Response['writeHead']>) => {
    applyCorsHeaders(request, response);
    return originalWriteHead(...args);
  }) as Response['writeHead'];

  const app = await (appPromise ??= createApp());
  if (!app.getHttpServer().listening) await app.init();
  const expressApp = app.getHttpAdapter().getInstance();
  return expressApp(request, response);
}

if (!process.env.VERCEL) void bootstrapLocal();

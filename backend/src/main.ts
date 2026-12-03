import 'dotenv/config';

import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { Request, Response } from 'express';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { join } from 'path';
import { AppModule } from './app.module';

let appPromise: Promise<NestExpressApplication> | undefined;

async function createApp(): Promise<NestExpressApplication> {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error('JWT_SECRET must be configured with at least 32 characters.');
  }

  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.set('trust proxy', process.env.NODE_ENV === 'production' ? 1 : false);
  const origins = (process.env.FRONTEND_URL || 'http://localhost:5173')
    .split(',')
    .map(origin => origin.trim())
    .filter(Boolean);
  app.enableCors({ origin: function(origin, callback) { const list = ["http://localhost:5173","http://localhost:3000","https://einvite-icc6.vercel.app","https://einvite-icc6-duvrfpkdb-gaviru.vercel.app"]; if (!origin || list.indexOf(origin) !== -1 || /^https:\/\/einvite-icc6.*\.vercel\.app$/.test(origin)) { callback(null, true); } else { callback(new Error("CORS blocked: " + origin)); } }, credentials: true, methods: ["GET", "HEAD", "PUT", "PATCH", "POST", "DELETE", "OPTIONS"], allowedHeaders: ["Content-Type", "Authorization"] });
  app.useStaticAssets(join(process.cwd(), 'uploads'), { prefix: '/uploads/' });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  return app;
}

async function bootstrapLocal() {
  const app = await (appPromise ??= createApp());
  await app.listen(Number(process.env.PORT) || 3000, '0.0.0.0');
}

function applyCors(req, res) {
  const o = req.headers.origin;
  const exact = ["http://localhost:5173", "http://localhost:3000", "https://einvite-icc6.vercel.app"];
  const ok = !o || exact.indexOf(o) !== -1 || o.indexOf("https://einvite-icc6") === 0;
  if (ok && o) { res.setHeader("Access-Control-Allow-Origin", o); res.setHeader("Vary", "Origin"); }
  if (ok) { res.setHeader("Access-Control-Allow-Credentials", "true"); res.setHeader("Access-Control-Allow-Methods", "GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS"); res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization"); }
  if (req.method === "OPTIONS") { res.statusCode = 204; res.end(); return true; }
  return false;
}

function cors(req, res) {
  const o = req.headers && req.headers.origin;
  const ok = o && (o.indexOf("http://localhost:") === 0 || o.indexOf("https://einvite-icc6") === 0);
  if (ok) {
    res.setHeader("Access-Control-Allow-Origin", o);
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader("Access-Control-Allow-Methods", "GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization");
  }
  res.setHeader("Vary", "Origin");
  if (req.method === "OPTIONS") { res.statusCode = 204; res.end(); return true; }
  return false;
}

export default async function handler(request: Request, response: Response) {
  if (cors(request, response)) return;
  if (applyCors(request, response)) return;
  const app = await (appPromise ??= createApp());
  if (!app.getHttpServer().listening) await app.init();
  const expressApp = app.getHttpAdapter().getInstance();
  return expressApp(request, response);
}

if (!process.env.VERCEL) void bootstrapLocal();

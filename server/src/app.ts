import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { getClientUrl, getJsonBodyLimit, isMockMode } from './config/env.js';
import { authRouter } from './routes/auth.js';
import { resumeRouter } from './routes/resume.js';
import {
  paymentsRouter,
  paymentsWebhookHandler,
} from './routes/payments.js';
import { errorHandler } from './middleware/error-handler.js';
import { requestLogger } from './middleware/request-logger.js';
import { resolveAiModel, resolveAiProvider } from './services/openai.js';

export function createApp() {
  const app = express();

  app.disable('x-powered-by');

  app.use(requestLogger);
  app.use(
    cors({
      origin: getClientUrl(),
      credentials: true,
    })
  );

  // Lemon Squeezy signs the exact raw bytes, so this route must be mounted
  // before express.json() parses the body.
  app.post(
    '/api/payments/webhook',
    express.raw({
      type: 'application/json',
      limit: getJsonBodyLimit(),
    }),
    paymentsWebhookHandler
  );

  app.use(express.json({ limit: getJsonBodyLimit() }));
  app.use(cookieParser());

  app.get('/api/health', (req, res) => {
    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      mockMode: isMockMode(),
      aiProvider: resolveAiProvider(),
      aiModel: resolveAiModel(),
    });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/resume', resumeRouter);
  app.use('/api/payments', paymentsRouter);

  app.use((req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  app.use(errorHandler);

  return app;
}

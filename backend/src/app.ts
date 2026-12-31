import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import {env} from './config/env.js';
import {errorHandler} from './middleware/errorHandler.js';
import {aiRouter} from './routes/ai.js';
import {authRouter} from './routes/auth.js';
import {cartsRouter} from './routes/carts.js';
import {healthRouter} from './routes/health.js';
import {listingsRouter} from './routes/listings.js';
import {offersRouter} from './routes/offers.js';
import {reservationsRouter} from './routes/reservations.js';

export function createApp() {
  const app = express();

  app.use(helmet());
  const allowedOrigins = env.CORS_ORIGIN.split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  app.use(
    cors({
      origin: allowedOrigins,
      credentials: true,
    }),
  );
  app.use(express.json({limit: '1mb'}));

  app.use('/api/health', healthRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/carts', cartsRouter);
  app.use('/api/listings', listingsRouter);
  app.use('/api/offers', offersRouter);
  app.use('/api/reservations', reservationsRouter);
  app.use('/api/ai', aiRouter);

  app.use((_req, res) => {
    res.status(404).json({
      error: 'NOT_FOUND',
      message: 'API route not found.',
    });
  });

  app.use(errorHandler);

  return app;
}

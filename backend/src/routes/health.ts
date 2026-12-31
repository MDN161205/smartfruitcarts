import {Router} from 'express';
import {prisma} from '../db/prisma.js';

export const healthRouter = Router();

healthRouter.get('/', async (_req, res) => {
  try {
    const postgisRows = await prisma.$queryRaw<Array<{version: string}>>`
      SELECT PostGIS_Version() AS version;
    `;

    res.json({
      status: 'ok',
      service: 'smartcart-api',
      database: 'connected',
      postgisVersion: postgisRows[0]?.version ?? 'unknown',
      timestamp: new Date().toISOString(),
    });
  } catch {
    res.status(200).json({
      status: 'degraded',
      service: 'smartcart-api',
      database: 'unreachable',
      postgisVersion: null,
      timestamp: new Date().toISOString(),
    });
  }
});

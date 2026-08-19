import express, { Express, NextFunction, Request, Response } from 'express';
import { AppState } from '../state/AppState';
import { CommandLog } from '../persistence/CommandLog';
import { CommandProcessor } from '../core/CommandProcessor';
import { createRouter } from './routes';

export interface AppBundle {
  app: Express;
  state: AppState;
  processor: CommandProcessor;
}

/**
 * Builds (but does not start listening on) the Express application,
 * wiring together state, persistence, the command processor, and routes.
 * Replays the command log synchronously before returning so the app is
 * always ready to serve as soon as the caller starts listening.
 */
export function buildApp(commandLogPath: string): AppBundle {
  const state = new AppState();
  const log = new CommandLog(commandLogPath);
  const processor = new CommandProcessor(state, log);

  // Reconstruct in-memory state from the durable log on startup, before
  // the server starts accepting requests.
  processor.replay();

  const app = express();
  app.use(express.json());
  app.use('/', createRouter(state, processor));

  // Central error handler: never leak stack traces, always JSON.
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    // eslint-disable-next-line no-console
    console.error('Unhandled error:', err);
    res.status(500).json({ error: 'Internal server error' });
  });

  return { app, state, processor };
}

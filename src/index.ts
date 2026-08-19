import * as dotenv from 'dotenv';
import { buildApp } from './api/server';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const COMMAND_LOG_PATH = process.env.COMMAND_LOG_PATH || './data/command_log.jsonl';

const { app } = buildApp(COMMAND_LOG_PATH);

app.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`Workflow engine listening on port ${PORT}`);
  // eslint-disable-next-line no-console
  console.log(`Command log path: ${COMMAND_LOG_PATH}`);
});

import { createApp } from './app.js';
import { log } from './lib/logger.js';

const PORT = Number(process.env.PORT) || 8080;
const HOST = '0.0.0.0';

const app = createApp();

app.listen(PORT, HOST, () => {
  log('INFO', `SFN Educator server listening on http://${HOST}:${PORT}`, {
    component: 'startup',
    port: PORT,
    host: HOST,
    nodeEnv: process.env.NODE_ENV || 'development',
  });
});

import { createApp } from './app';
import { config } from './config';
import { createDb } from './db';

const app = createApp(createDb(config.dbPath));

app.listen(config.port, () => {
  console.log(`API rodando em http://localhost:${config.port}`);
});

import 'reflect-metadata';
import cors from 'cors';
import express, {ErrorRequestHandler} from 'express';
import {sequelize} from './sequelize';
import {IndexRouter} from './controllers/v0/index.router';
import {models} from './controllers/v0/model.index';
import {config} from './config/config';

const service = 'backend-user';
const app = express();
app.disable('x-powered-by');
app.get('/healthz', (_req, res) => { res.send('ok'); });
app.get('/readyz', async (_req, res) => {
  await sequelize.authenticate();
  res.send('ready');
});

app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    // Log the route template, never the token, user ID, file name, or request body.
    console.log(JSON.stringify({
      time: new Date().toISOString(), service, method: req.method,
      route: req.route ? '/api/v0/users' + (req.originalUrl.startsWith('/api/v0/users/auth') ? '/auth' : '') + req.route.path : 'unmatched', status: res.statusCode,
      authenticated: Boolean(res.locals.email),
      durationMs: Date.now() - start
    }));
  });
  next();
});
app.use(cors({origin: config.url}));
app.use(express.json({limit: '16kb'}));
app.use('/api/v0', IndexRouter);
app.use((_req, res) => { res.status(404).json({message: 'Unknown endpoint.'}); });
const onError: ErrorRequestHandler = (error, _req, res, _next) => {
  const status = error.status === 400 || error.status === 413 ? error.status : 500;
  console.error(JSON.stringify({service, error: error.name, status}));
  res.status(status).json({message: status === 500 ? 'Service error.' : 'Invalid request body.'});
};
app.use(onError);

async function start() {
  sequelize.addModels(models);
  // Serialise the initial schema creation when several replicas start together.
  await sequelize.transaction(async transaction => {
    await sequelize.query('SELECT pg_advisory_xact_lock(42017)', {transaction});
    const options = {transaction, force: false};
    await sequelize.sync(options);
  });
  const server = app.listen(Number(process.env.PORT || 8080), () => {
    console.log(JSON.stringify({service, event: 'listening'}));
  });
  process.once('SIGTERM', () => {
    server.close(async () => { await sequelize.close(); });
  });
}
start().catch(error => {
  console.error(JSON.stringify({service, event: 'startup failed', error: error.name}));
  process.exit(1);
});

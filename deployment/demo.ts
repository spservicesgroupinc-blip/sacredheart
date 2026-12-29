import express from 'express';
import {setup} from '../automation/api.ts';

// Only bundled for a sample-data deployment. Never call external AI providers.
const app = express();
setup(app, async () => undefined, async () => undefined, true);
app.get('/api/health', (_req, res) => res.json({ok: true, demo: true, aiReady: false}));
export default app;

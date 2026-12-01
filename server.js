require('dotenv').config();
const express = require('express');
const path = require('path');
const { orchestrateDisasterAssessment } = require('./agents/orchestrator');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: '8mb' }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'GeoResQ AI Orchestrator',
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY)
  });
});

app.post('/api/analyze', async (req, res) => {
  try {
    const result = await orchestrateDisasterAssessment(req.body || {}, process.env.GEMINI_API_KEY);
    res.json({ ok: true, data: result });
  } catch (err) {
    const status = err.message && err.message.includes('Validation Failed') ? 400 : 500;
    res.status(status).json({
      ok: false,
      error: err.message || 'Disaster assessment pipeline failed.'
    });
  }
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`GeoResQ AI Operational Console running at http://localhost:${PORT}`);
  });
}

module.exports = app;

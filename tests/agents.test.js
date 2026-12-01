const test = require('node:test');
const assert = require('node:assert/strict');
const {
  runImageryIntakeAgent,
  runGeoreferencingAgent,
  orchestrateDisasterAssessment
} = require('../agents/orchestrator');

test('Imagery Intake Agent rejects missing media on live upload', () => {
  assert.throws(
    () => runImageryIntakeAgent({ isDemoSample: false }),
    /Imagery Intake Validation Failed/
  );
});

test('Georeferencing Agent computes ground coordinates and <=10m uncertainty check', () => {
  const intake = runImageryIntakeAgent({
    isDemoSample: true,
    metadata: { latitude: 13.0067, longitude: 80.2565, altitudeM: 110, focalLengthMm: 24 }
  });
  const geo = runGeoreferencingAgent(
    [{ label: 'building', confidence: 0.94, box_2d: [160, 120, 450, 410] }],
    intake
  );

  assert.equal(geo.records.length, 1);
  assert.equal(geo.targetThresholdM, 10.0);
  assert.equal(geo.meetsTargetThreshold, true);
  assert.ok(geo.validationNote.includes('ground-truth validation'));
});

test('Orchestrator runs all 6 agents and populates bar-chart analytics in flood scenario', async () => {
  const res = await orchestrateDisasterAssessment({ isDemoSample: true, scenario: 'flood' }, null);

  assert.equal(res.intake.status, 'completed');
  assert.equal(res.computerVision.status, 'completed');
  assert.equal(res.damageAssessment.status, 'completed');
  assert.equal(res.georeferencing.status, 'completed');
  assert.equal(res.spatialIntelligence.status, 'completed');
  assert.equal(res.emergencyResponse.status, 'completed');
  assert.equal(res.analytics.sectorExposure.length, 4);
});

test('Orchestrator supports multi-scenario earthquake simulation', async () => {
  const res = await orchestrateDisasterAssessment({ isDemoSample: true, scenario: 'earthquake' }, null);
  assert.equal(res.damageAssessment.overallSeverity, 'HIGH');
  assert.ok(res.emergencyResponse.recommendations.length >= 2);
});

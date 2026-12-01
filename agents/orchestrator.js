const { GoogleGenAI } = require('@google/genai');

/**
 * Agent 1: Imagery Intake Agent
 */
function runImageryIntakeAgent(payload) {
  const { imageBase64, mimeType, metadata = {}, isDemoSample = false } = payload;

  if (!isDemoSample && (!imageBase64 || typeof imageBase64 !== 'string')) {
    throw new Error('Imagery Intake Validation Failed: Missing image or video frame payload.');
  }

  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
  const cleanMime = mimeType || 'image/jpeg';
  if (!isDemoSample && !allowedTypes.includes(cleanMime)) {
    throw new Error(`Unsupported media format: ${cleanMime}. Use JPG, PNG, or WEBP.`);
  }

  const lat = Number.isFinite(Number(metadata.latitude)) ? Number(metadata.latitude) : 13.0067;
  const lng = Number.isFinite(Number(metadata.longitude)) ? Number(metadata.longitude) : 80.2565;
  const altitudeM = Number.isFinite(Number(metadata.altitudeM)) ? Number(metadata.altitudeM) : 110;
  const focalLengthMm = Number.isFinite(Number(metadata.focalLengthMm)) ? Number(metadata.focalLengthMm) : 24;
  const pitchDeg = Number.isFinite(Number(metadata.pitchDeg)) ? Number(metadata.pitchDeg) : -65;

  const hasUserCoords =
    Number.isFinite(Number(metadata.latitude)) && Number.isFinite(Number(metadata.longitude));

  return {
    agent: 'Imagery Intake Agent',
    status: 'completed',
    timestamp: new Date().toISOString(),
    sensorType: metadata.sensorType || 'UAV Optical RGB (Edge Ready)',
    locationLabel: metadata.locationName || 'Adyar Flood Corridor, Chennai',
    telemetrySource: isDemoSample
      ? 'SIMULATED_SAMPLE_DATA'
      : hasUserCoords
      ? 'USER_SUPPLIED_METADATA_ESTIMATE'
      : 'DEFAULT_SIMULATED_COORDINATES',
    gnss: { latitude: lat, longitude: lng, altitudeM },
    cameraIntrinsics: { focalLengthMm, pitchDeg }
  };
}

/**
 * Agent 4: Georeferencing Agent
 */
function runGeoreferencingAgent(detections, intakeOutput) {
  const { gnss, cameraIntrinsics, telemetrySource } = intakeOutput;
  const gsdMetersPerPixel = (gnss.altitudeM * 0.0036) / Math.max(cameraIntrinsics.focalLengthMm, 1);
  const estimatedErrorM = Number((gsdMetersPerPixel * 220 + 4.1).toFixed(2));
  const meetsTarget = estimatedErrorM <= 10.0;

  const records = (detections || []).map((det, idx) => {
    const [ymin, xmin, ymax, xmax] = det.box_2d || [400, 400, 500, 500];
    const normX = (xmin + xmax) / 2000 - 0.5;
    const normY = (ymin + ymax) / 2000 - 0.5;

    const offsetEastM = normX * gnss.altitudeM * 1.15;
    const offsetNorthM = -normY * gnss.altitudeM * 1.15;

    const estLat = Number((gnss.latitude + offsetNorthM / 111320).toFixed(6));
    const estLng = Number(
      (gnss.longitude + offsetEastM / (111320 * Math.cos((gnss.latitude * Math.PI) / 180))).toFixed(6)
    );

    return {
      id: `DET-${String(idx + 1).padStart(3, '0')}`,
      objectClass: det.label || 'building',
      confidence: Number((det.confidence || 0.86).toFixed(2)),
      box_2d: [ymin, xmin, ymax, xmax],
      estimatedLat: estLat,
      estimatedLng: estLng,
      uncertaintyMeters: estimatedErrorM,
      coordinateDisclaimer: `${telemetrySource} - Pinhole projection estimate (requires field RTK ground-truth validation)`,
      timestamp: intakeOutput.timestamp
    };
  });

  return {
    agent: 'Georeferencing Agent',
    status: 'completed',
    meanPositionalErrorEstimateM: estimatedErrorM,
    targetThresholdM: 10.0,
    meetsTargetThreshold: meetsTarget,
    validationNote:
      'Estimated via metadata pinhole model. Physical ground-truth validation required before operational dispatch.',
    records
  };
}

/**
 * Sample Simulation Scenarios (explicitly labeled)
 */
function buildSampleSimulationData(intakeOutput, scenario = 'flood') {
  const scenarios = {
    flood: {
      location: 'Adyar Coastal Flood Sector, Chennai',
      severity: 'CRITICAL',
      areaSqM: 21400,
      change: 'Water inundation depth +1.2m above baseline dry-season satellite pass.',
      infra: '2 residential structures partially submerged; East-West arterial road severed.',
      road: 'BLOCKED (East-West Connector submerged > 0.7m)',
      isolated: ['Sector B Low-Lying Cluster (~165 residents)'],
      detections: [
        { label: 'building', confidence: 0.95, box_2d: [160, 120, 450, 410] },
        { label: 'building', confidence: 0.91, box_2d: [190, 560, 480, 860] },
        { label: 'vehicle', confidence: 0.89, box_2d: [575, 300, 690, 465] },
        { label: 'person', confidence: 0.88, box_2d: [635, 600, 745, 665] },
        { label: 'person', confidence: 0.85, box_2d: [655, 685, 760, 748] }
      ],
      analytics: {
        sectorExposure: [
          { sector: 'Sector A (North)', riskScore: 64 },
          { sector: 'Sector B (Core)', riskScore: 94 },
          { sector: 'Sector C (East)', riskScore: 78 },
          { sector: 'Sector D (Bridge)', riskScore: 85 }
        ],
        damageBreakdown: { intact: 38, moderate: 34, severe: 28 }
      },
      recs: [
        {
          priority: 'P1 - IMMEDIATE',
          zone: 'Sector B Submerged Residential Pocket',
          action: 'Deploy 2 NDRF Inflatable Rescue Boats + 1 Swift-Water Medical Unit',
          reasoning:
            'Computer Vision detected stranded individuals near inundated buildings while Spatial Intelligence confirmed arterial road blockage.'
        },
        {
          priority: 'P2 - HIGH',
          zone: 'North Approach Corridor (NH-48 Link)',
          action: 'Establish UAV Telemetry Relay & Open Alternate Evacuation Route',
          reasoning:
            'Preserves ambulance access to District General Hospital (2.4 km) and Municipal Relief Shelter (1.2 km).'
        }
      ]
    },
    earthquake: {
      location: 'Kutch Seismic Zone Sector 4, Gujarat',
      severity: 'HIGH',
      areaSqM: 14800,
      change: 'Multi-temporal roof collapse & debris plume detected post-M5.8 tremor.',
      infra: '3 masonry buildings structurally compromised; secondary lane obstructed by rubble.',
      road: 'RESTRICTED (Single-lane debris clearance required)',
      isolated: ['Old Market Ward (~95 residents)'],
      detections: [
        { label: 'building', confidence: 0.94, box_2d: [150, 150, 470, 450] },
        { label: 'building', confidence: 0.90, box_2d: [220, 540, 510, 840] },
        { label: 'vehicle', confidence: 0.87, box_2d: [590, 220, 710, 390] },
        { label: 'person', confidence: 0.86, box_2d: [640, 520, 750, 590] }
      ],
      analytics: {
        sectorExposure: [
          { sector: 'Sector 1 (West)', riskScore: 52 },
          { sector: 'Sector 4 (Epicenter)', riskScore: 91 },
          { sector: 'Sector 5 (Market)', riskScore: 82 },
          { sector: 'Sector 6 (Highway)', riskScore: 44 }
        ],
        damageBreakdown: { intact: 45, moderate: 30, severe: 25 }
      },
      recs: [
        {
          priority: 'P1 - IMMEDIATE',
          zone: 'Sector 4 Collapsed Masonry Cluster',
          action: 'Dispatch Urban Search & Rescue (USAR) Canine + Acoustic Team',
          reasoning:
            'High structural damage severity paired with detected persons near collapsed rooflines.'
        },
        {
          priority: 'P2 - HIGH',
          zone: 'Old Market Access Lane',
          action: 'Deploy Heavy Earthmover Unit Ahead of Ambulance Convoy',
          reasoning:
            'Clears rubble bottleneck to restore direct transit to Civil Trauma Center.'
        }
      ]
    }
  };

  const selected = scenarios[scenario] || scenarios.flood;
  const geoOutput = runGeoreferencingAgent(selected.detections, intakeOutput);

  const counts = { people: 0, vehicles: 0, buildings: 0 };
  for (const r of geoOutput.records) {
    if (r.objectClass === 'person') counts.people++;
    else if (r.objectClass === 'vehicle') counts.vehicles++;
    else counts.buildings++;
  }

  return {
    simulationBanner:
      'SAMPLE SIMULATION DATA — Demonstrates connected 6-agent orchestration using synthetic telemetry. Upload disaster imagery with a Gemini API key for live multimodal inference.',
    intake: { ...intakeOutput, locationLabel: selected.location },
    computerVision: {
      agent: 'Computer Vision Agent',
      status: 'completed',
      summary: counts,
      detections: geoOutput.records
    },
    damageAssessment: {
      agent: 'Damage Assessment Agent',
      status: 'completed',
      overallSeverity: selected.severity,
      affectedAreaSqM: selected.areaSqM,
      multiTemporalChange: selected.change,
      infrastructureNotes: selected.infra
    },
    georeferencing: geoOutput,
    spatialIntelligence: {
      agent: 'Spatial Intelligence Agent',
      status: 'completed',
      roadAccessibility: selected.road,
      isolatedZones: selected.isolated,
      nearbyFacilities: [
        {
          name: 'District Government General Hospital',
          type: 'Hospital',
          distanceKm: 2.4,
          status: 'Operational',
          lat: Number((intakeOutput.gnss.latitude + 0.011).toFixed(5)),
          lng: Number((intakeOutput.gnss.longitude + 0.013).toFixed(5))
        },
        {
          name: 'Municipal Relief Shelter & Staging Hub',
          type: 'Shelter',
          distanceKm: 1.2,
          status: 'Open (68% Capacity)',
          lat: Number((intakeOutput.gnss.latitude - 0.007).toFixed(5)),
          lng: Number((intakeOutput.gnss.longitude + 0.008).toFixed(5))
        }
      ]
    },
    analytics: selected.analytics,
    emergencyResponse: {
      agent: 'Emergency Response Agent',
      status: 'completed',
      recommendations: selected.recs
    }
  };
}

/**
 * Centralized 6-Agent Orchestrator powered by Google Gemini API
 */
async function orchestrateDisasterAssessment(payload, apiKey) {
  const intakeOutput = runImageryIntakeAgent(payload);

  if (payload.isDemoSample || !apiKey) {
    return buildSampleSimulationData(intakeOutput, payload.scenario || 'flood');
  }

  const ai = new GoogleGenAI({ apiKey });

  const prompt = `You are the centralized 6-Agent Disaster Assessment Orchestrator for GeoResQ AI (aligned with ISRO Disaster Management Support Programme).
Analyze the disaster image and sensor metadata:
Location: ${intakeOutput.locationLabel}
GNSS: lat ${intakeOutput.gnss.latitude}, lng ${intakeOutput.gnss.longitude}, altitude ${intakeOutput.gnss.altitudeM}m
Sensor: ${intakeOutput.sensorType}

Return ONLY valid JSON matching this schema:
{
  "detections": [
    { "label": "person|vehicle|building", "confidence": 0.91, "box_2d": [ymin, xmin, ymax, xmax] }
  ],
  "damageAssessment": {
    "overallSeverity": "CRITICAL|HIGH|MODERATE|LOW",
    "affectedAreaSqM": 15000,
    "multiTemporalChange": "concise multi-temporal/baseline change summary",
    "infrastructureNotes": "specific structural and road damage details"
  },
  "spatialIntelligence": {
    "roadAccessibility": "road status summary",
    "isolatedZones": ["affected zone name"],
    "nearbyFacilities": [
      { "name": "Nearby Hospital", "type": "Hospital", "distanceKm": 2.2, "status": "Operational", "lat": ${intakeOutput.gnss.latitude + 0.01}, "lng": ${intakeOutput.gnss.longitude + 0.01} }
    ]
  },
  "analytics": {
    "sectorExposure": [
      { "sector": "Sector A", "riskScore": 85 },
      { "sector": "Sector B", "riskScore": 62 },
      { "sector": "Sector C", "riskScore": 45 }
    ],
    "damageBreakdown": { "intact": 40, "moderate": 35, "severe": 25 }
  },
  "emergencyResponse": {
    "recommendations": [
      { "priority": "P1 - IMMEDIATE", "zone": "Sector Name", "action": "Rescue/Resource deployment action", "reasoning": "Explainable rationale combining CV detections, damage, and spatial access" }
    ]
  }
}
Important: box_2d values MUST be integers 0..1000 in [ymin, xmin, ymax, xmax] order.`;

  const base64Clean = payload.imageBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: [
      {
        role: 'user',
        parts: [
          { text: prompt },
          { inlineData: { mimeType: payload.mimeType || 'image/jpeg', data: base64Clean } }
        ]
      }
    ],
    config: {
      responseMimeType: 'application/json',
      temperature: 0.2
    }
  });

  const parsed = JSON.parse(response.text);
  const geoOutput = runGeoreferencingAgent(parsed.detections || [], intakeOutput);

  const counts = { people: 0, vehicles: 0, buildings: 0 };
  for (const r of geoOutput.records) {
    const cls = r.objectClass.toLowerCase();
    if (cls.includes('person')) counts.people++;
    else if (cls.includes('vehicle') || cls.includes('car') || cls.includes('boat')) counts.vehicles++;
    else counts.buildings++;
  }

  return {
    simulationBanner:
      intakeOutput.telemetrySource === 'USER_SUPPLIED_METADATA_ESTIMATE'
        ? 'LIVE GEMINI MULTIMODAL INFERENCE + METADATA-ESTIMATED GEOREFERENCING (Requires ground-truth RTK validation)'
        : 'LIVE GEMINI MULTIMODAL INFERENCE + SIMULATED DEFAULT COORDINATES',
    intake: intakeOutput,
    computerVision: {
      agent: 'Computer Vision Agent',
      status: 'completed',
      summary: counts,
      detections: geoOutput.records
    },
    damageAssessment: {
      agent: 'Damage Assessment Agent',
      status: 'completed',
      ...(parsed.damageAssessment || {})
    },
    georeferencing: geoOutput,
    spatialIntelligence: {
      agent: 'Spatial Intelligence Agent',
      status: 'completed',
      ...(parsed.spatialIntelligence || {})
    },
    analytics: parsed.analytics || {
      sectorExposure: [
        { sector: 'Primary Zone', riskScore: 88 },
        { sector: 'Perimeter', riskScore: 54 }
      ],
      damageBreakdown: { intact: 45, moderate: 30, severe: 25 }
    },
    emergencyResponse: {
      agent: 'Emergency Response Agent',
      status: 'completed',
      ...(parsed.emergencyResponse || {})
    }
  };
}

module.exports = {
  runImageryIntakeAgent,
  runGeoreferencingAgent,
  buildSampleSimulationData,
  orchestrateDisasterAssessment
};

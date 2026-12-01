let latestResult = null;
let loadedImage = null;
let mapInstance = null;
let mapLayerGroup = null;

const canvas = document.getElementById('annotatedCanvas');
const ctx = canvas.getContext('2d');

function initMap(lat = 13.0067, lng = 80.2565) {
  if (!mapInstance) {
    mapInstance = L.map('map').setView([lat, lng], 14);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors'
    }).addTo(mapInstance);
    mapLayerGroup = L.layerGroup().addTo(mapInstance);
  } else {
    mapInstance.setView([lat, lng], 14);
    mapLayerGroup.clearLayers();
  }
}

function drawSyntheticScene() {
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#0369a1';
  ctx.fillRect(0, 175, canvas.width, 185);
  ctx.fillStyle = '#475569';
  ctx.fillRect(0, 205, canvas.width, 42);
  ctx.fillStyle = '#64748b';
  ctx.fillRect(85, 62, 180, 102);
  ctx.fillRect(355, 72, 190, 102);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.fillText('SAMPLE UAV TELEMETRY FRAME (SIMULATION MODE)', 14, 24);
}

function renderDetectionsOnCanvas(detections) {
  if (loadedImage) {
    ctx.drawImage(loadedImage, 0, 0, canvas.width, canvas.height);
  } else {
    drawSyntheticScene();
  }

  const colors = { person: '#eab308', vehicle: '#0284c7', building: '#dc2626' };

  (detections || []).forEach((det) => {
    const [ymin, xmin, ymax, xmax] = det.box_2d;
    const x = (xmin / 1000) * canvas.width;
    const y = (ymin / 1000) * canvas.height;
    const w = ((xmax - xmin) / 1000) * canvas.width;
    const h = ((ymax - ymin) / 1000) * canvas.height;

    const key = det.objectClass.toLowerCase();
    const color = key.includes('person') ? colors.person : key.includes('vehicle') ? colors.vehicle : colors.building;

    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(x, y, w, h);

    const tag = `${det.objectClass.toUpperCase()} ${(det.confidence * 100).toFixed(0)}%`;
    ctx.font = 'bold 11px system-ui, sans-serif';
    const textW = ctx.measureText(tag).width + 10;
    ctx.fillStyle = color;
    ctx.fillRect(x, Math.max(y - 18, 0), textW, 18);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(tag, x + 5, Math.max(y - 5, 13));
  });
}

function renderBarChart(containerId, items) {
  const el = document.getElementById(containerId);
  el.innerHTML = '';
  const maxVal = Math.max(...items.map((i) => i.value), 1);

  items.forEach((item) => {
    const pct = Math.min(100, Math.round((item.value / (item.max || maxVal)) * 100));
    const row = document.createElement('div');
    row.className = 'bar-row';
    row.innerHTML = `
      <div class="bar-meta">
        <span>${item.label}</span>
        <span>${item.displayValue || item.value}</span>
      </div>
      <div class="bar-track">
        <div class="bar-fill" style="width:${pct}%; background:${item.color};"></div>
      </div>
    `;
    el.appendChild(row);
  });
}

function animateAgentSteps() {
  const steps = document.querySelectorAll('.agent-step');
  steps.forEach((s) => s.classList.remove('active', 'done'));
  steps.forEach((step, idx) => {
    setTimeout(() => {
      step.classList.add('active');
      setTimeout(() => {
        step.classList.remove('active');
        step.classList.add('done');
      }, 200);
    }, idx * 150);
  });
}

function renderResults(data) {
  latestResult = data;
  animateAgentSteps();

  document.getElementById('transparencyBanner').textContent = data.simulationBanner;
  document.getElementById('kpiPeople').textContent = data.computerVision.summary.people;
  document.getElementById('kpiVehicles').textContent = data.computerVision.summary.vehicles;
  document.getElementById('kpiBuildings').textContent = data.computerVision.summary.buildings;
  document.getElementById('kpiSeverity').textContent = data.damageAssessment.overallSeverity;
  document.getElementById('kpiArea').textContent = `Affected Area: ${data.damageAssessment.affectedAreaSqM} m²`;
  document.getElementById('kpiError').textContent = `±${data.georeferencing.meanPositionalErrorEstimateM}m`;

  renderDetectionsOnCanvas(data.georeferencing.records);

  // Render 3 Quantitative Bar Charts
  renderBarChart('objectBarChart', [
    { label: 'People Detected', value: data.computerVision.summary.people, color: '#eab308' },
    { label: 'Vehicles Detected', value: data.computerVision.summary.vehicles, color: '#0284c7' },
    { label: 'Buildings Assessed', value: data.computerVision.summary.buildings, color: '#dc2626' }
  ]);

  const sectors = (data.analytics && data.analytics.sectorExposure) || [];
  renderBarChart(
    'sectorBarChart',
    sectors.map((s) => ({
      label: s.sector,
      value: s.riskScore,
      max: 100,
      displayValue: `${s.riskScore}/100`,
      color: s.riskScore >= 80 ? '#dc2626' : s.riskScore >= 60 ? '#d97706' : '#0d9488'
    }))
  );

  const dmg = (data.analytics && data.analytics.damageBreakdown) || { intact: 40, moderate: 35, severe: 25 };
  renderBarChart('damageBarChart', [
    { label: 'Intact Structures', value: dmg.intact, max: 100, displayValue: `${dmg.intact}%`, color: '#0d9488' },
    { label: 'Moderate Damage', value: dmg.moderate, max: 100, displayValue: `${dmg.moderate}%`, color: '#d97706' },
    { label: 'Severe / Inundated', value: dmg.severe, max: 100, displayValue: `${dmg.severe}%`, color: '#dc2626' }
  ]);

  // Map Visualization
  const { latitude, longitude } = data.intake.gnss;
  initMap(latitude, longitude);
  document.getElementById('gmapsLink').href = `https://www.google.com/maps?q=${latitude},${longitude}`;

  L.circle([latitude, longitude], {
    radius: 340,
    color: '#dc2626',
    fillColor: '#dc2626',
    fillOpacity: 0.18
  }).addTo(mapLayerGroup).bindPopup('Estimated Affected Disaster Zone');

  data.georeferencing.records.forEach((rec) => {
    L.circleMarker([rec.estimatedLat, rec.estimatedLng], {
      radius: 7,
      color: '#1d4ed8',
      fillOpacity: 0.9
    })
      .addTo(mapLayerGroup)
      .bindPopup(`<strong>${rec.id}: ${rec.objectClass}</strong><br/>Conf: ${(rec.confidence * 100).toFixed(0)}%<br/>Uncertainty: ±${rec.uncertaintyMeters}m`);
  });

  (data.spatialIntelligence.nearbyFacilities || []).forEach((fac) => {
    L.marker([fac.lat, fac.lng])
      .addTo(mapLayerGroup)
      .bindPopup(`<strong>${fac.name}</strong> (${fac.type})<br/>${fac.distanceKm} km &bull; ${fac.status}`);
  });

  document.getElementById('spatialSummary').textContent =
    `Road Access: ${data.spatialIntelligence.roadAccessibility} | Isolated Zones: ${(data.spatialIntelligence.isolatedZones || []).join(', ')}`;

  document.getElementById('damageText').textContent =
    `${data.damageAssessment.multiTemporalChange} (${data.damageAssessment.infrastructureNotes})`;

  const recList = document.getElementById('recommendationsList');
  recList.innerHTML = '';
  (data.emergencyResponse.recommendations || []).forEach((rec) => {
    const div = document.createElement('div');
    div.className = 'rec-item';
    div.innerHTML = `<strong>${rec.priority} — ${rec.zone}</strong><div><b>Action:</b> ${rec.action}</div><div><b>Explainable Rationale:</b> ${rec.reasoning}</div>`;
    recList.appendChild(div);
  });

  const tbody = document.getElementById('recordsBody');
  tbody.innerHTML = '';
  data.georeferencing.records.forEach((rec) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${rec.id}</td>
      <td>${rec.objectClass}</td>
      <td>${(rec.confidence * 100).toFixed(0)}%</td>
      <td>[${rec.box_2d.join(', ')}]</td>
      <td>${rec.estimatedLat}, ${rec.estimatedLng}</td>
      <td>±${rec.uncertaintyMeters}m</td>
      <td>${rec.timestamp}</td>
    `;
    tbody.appendChild(tr);
  });

  document.getElementById('downloadImgBtn').disabled = false;
  document.getElementById('exportGeoJsonBtn').disabled = false;
  document.getElementById('exportCsvBtn').disabled = false;
}

async function runAssessment(isDemoSample = false) {
  const banner = document.getElementById('transparencyBanner');
  banner.textContent = 'Executing 6-Agent Connected Disaster Assessment Pipeline...';

  const payload = {
    isDemoSample,
    scenario: document.getElementById('scenarioSelect').value,
    imageBase64: loadedImage ? canvas.toDataURL('image/jpeg', 0.85) : null,
    mimeType: 'image/jpeg',
    metadata: {
      locationName: document.getElementById('locationName').value,
      sensorType: document.getElementById('sensorType').value,
      latitude: parseFloat(document.getElementById('latitude').value),
      longitude: parseFloat(document.getElementById('longitude').value),
      altitudeM: parseFloat(document.getElementById('altitudeM').value),
      focalLengthMm: parseFloat(document.getElementById('focalLengthMm').value)
    }
  };

  try {
    const res = await fetch('/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const json = await res.json();
    if (!json.ok) throw new Error(json.error);
    renderResults(json.data);
  } catch (err) {
    banner.textContent = `Pipeline Error: ${err.message}`;
  }
}

document.getElementById('mediaInput').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;

  if (file.type.startsWith('video/')) {
    const video = document.createElement('video');
    video.src = URL.createObjectURL(file);
    video.muted = true;
    video.currentTime = 0.5;
    video.onloadeddata = () => {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const frameImg = new Image();
      frameImg.onload = () => { loadedImage = frameImg; };
      frameImg.src = canvas.toDataURL('image/jpeg', 0.85);
    };
    return;
  }

  const reader = new FileReader();
  reader.onload = (ev) => {
    const img = new Image();
    img.onload = () => {
      loadedImage = img;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
});

document.getElementById('missionForm').addEventListener('submit', (e) => {
  e.preventDefault();
  runAssessment(!loadedImage);
});

document.getElementById('demoBtn').addEventListener('click', () => {
  loadedImage = null;
  runAssessment(true);
});

document.getElementById('downloadImgBtn').addEventListener('click', () => {
  const link = document.createElement('a');
  link.download = 'georesq-annotated-detection.png';
  link.href = canvas.toDataURL('image/png');
  link.click();
});

document.getElementById('exportGeoJsonBtn').addEventListener('click', () => {
  if (!latestResult) return;
  const geojson = {
    type: 'FeatureCollection',
    features: latestResult.georeferencing.records.map((r) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [r.estimatedLng, r.estimatedLat] },
      properties: {
        id: r.id,
        class: r.objectClass,
        confidence: r.confidence,
        box_2d: r.box_2d,
        uncertaintyMeters: r.uncertaintyMeters,
        disclaimer: r.coordinateDisclaimer,
        timestamp: r.timestamp
      }
    }))
  };
  downloadBlob(JSON.stringify(geojson, null, 2), 'georesq-detections.geojson', 'application/geo+json');
});

document.getElementById('exportCsvBtn').addEventListener('click', () => {
  if (!latestResult) return;
  const header = 'id,class,confidence,ymin,xmin,ymax,xmax,estimated_lat,estimated_lng,uncertainty_m,timestamp\n';
  const rows = latestResult.georeferencing.records
    .map(
      (r) =>
        `${r.id},${r.objectClass},${r.confidence},${r.box_2d.join(',')},${r.estimatedLat},${r.estimatedLng},${r.uncertaintyMeters},${r.timestamp}`
    )
    .join('\n');
  downloadBlob(header + rows, 'georesq-detections.csv', 'text/csv');
});

function downloadBlob(content, filename, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

initMap();
drawSyntheticScene();
renderBarChart('objectBarChart', [
  { label: 'People Detected', value: 0, max: 10, color: '#eab308' },
  { label: 'Vehicles Detected', value: 0, max: 10, color: '#0284c7' },
  { label: 'Buildings Assessed', value: 0, max: 10, color: '#dc2626' }
]);
renderBarChart('sectorBarChart', [
  { label: 'Sector A', value: 0, max: 100, displayValue: '--', color: '#0d9488' },
  { label: 'Sector B', value: 0, max: 100, displayValue: '--', color: '#0d9488' }
]);
renderBarChart('damageBarChart', [
  { label: 'Intact Structures', value: 0, max: 100, displayValue: '--', color: '#0d9488' },
  { label: 'Moderate Damage', value: 0, max: 100, displayValue: '--', color: '#d97706' },
  { label: 'Severe / Inundated', value: 0, max: 100, displayValue: '--', color: '#dc2626' }
]);

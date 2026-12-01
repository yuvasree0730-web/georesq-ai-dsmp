# GeoResQ AI — Agentic Disaster Assessment & Emergency Response Intelligence Platform

Built for **PromptWars x TechSpark Hackathon**, aligned with **ISRO's Disaster Management Support Programme (DMSP)** and Earth Observation workflows.

## Six Connected AI Agents
1. **Imagery Intake Agent** — Validates media inputs, extracts sensor/GNSS metadata, and explicitly separates live telemetry from simulated sample data.
2. **Computer Vision Agent** — Detects people, vehicles, and damaged/intact buildings with normalized bounding boxes `[ymin, xmin, ymax, xmax]` and confidence scores.
3. **Damage Assessment Agent** — Evaluates structural severity, affected area (sq. meters), and multi-temporal baseline changes.
4. **Georeferencing Agent** — Projects image detections into ground coordinates using GNSS + altitude + camera focal length/pitch and evaluates positional uncertainty against the `<= 10m` target.
5. **Spatial Intelligence Agent** — Assesses road accessibility, nearby hospitals, shelters, population exposure, and isolated zones.
6. **Emergency Response Agent** — Prioritizes rescue sectors and generates explainable resource & team deployment plans.

## Local Setup & Testing
```bash
npm install
cp .env.example .env
# Add your GEMINI_API_KEY inside .env
npm test
npm start
```

# Highway Vehicle Detection — Real-Time Vision & Telemetry Pipeline

This project processes a live traffic stream, records vehicle crossings, and presents detections and aggregate metrics in a browser dashboard. It supports an NVIDIA DeepStream pipeline for GPU deployments and a YOLO/OpenCV pipeline for local CPU development.

## Overview

- Ingests video over RTSP through MediaMTX, with HLS/WebRTC available to the dashboard.
- Detects and tracks vehicles, classifies vehicle color, and records line crossings as inbound or outbound.
- Persists detections in PostgreSQL.
- Serves REST endpoints and live Server-Sent Events (SSE) to a React dashboard.
- Connects to PostgreSQL using `DATABASE_URL` with TLS, or falls back to local `PGHOST`/`PGUSER`/`PGPASSWORD` settings.

## System architecture

```text
FFmpeg -> MediaMTX (RTSP/HLS) -> DeepStream / Vision Pipeline -> PostgreSQL
                                                              |
                                                              v
React Dashboard <- Express SSE API <------ PostgreSQL LISTEN/NOTIFY
```

The CPU pipeline replaces DeepStream on machines without a supported NVIDIA GPU. It consumes the same RTSP stream and writes to the same database schema.

## Project structure

```text
.
├── backend-api/
│   ├── Dockerfile
│   ├── package.json
│   ├── package-lock.json
│   └── server.js
├── database/
│   └── init.sql
├── deepstream-pipeline/
│   ├── analytics_config.txt
│   ├── app.py
│   ├── cpu_pipeline.py
│   ├── Dockerfile
│   ├── Dockerfile.cpu
│   ├── pgie_config.txt
│   ├── requirements-cpu.txt
│   ├── sgie_config.txt
│   └── tracker_config.txt
├── frontend-dashboard/
│   ├── eslint.config.js
│   ├── index.html
│   ├── package.json
│   ├── postcss.config.js
│   ├── tailwind.config.js
│   ├── tsconfig*.json
│   ├── vite.config.ts
│   └── src/
│       ├── App.tsx
│       ├── components/       # Charts, detection table, header, KPIs, stream player
│       ├── hooks/            # useVehicleDetections.ts
│       └── lib/              # API types/client and formatting helpers
├── media/                 # Add traffic.mp4 locally; media files are ignored by Git.
├── mediamtx/
│   └── mediamtx.yml
├── models/
│   ├── color_labels.txt
│   ├── ds_tracker_config.txt
│   └── vehicle_labels.txt
├── scripts/
│   ├── stream_video.bat
│   └── stream_video.sh
├── .env.example
├── .gitignore
└── docker-compose.yml
```

DeepStream TensorRT engine files are hardware-specific and are not included. Generate or provide the engine files expected by the inference configuration before starting the GPU profile.

## Prerequisites

### NVIDIA DeepStream

- Linux host with a supported NVIDIA GPU and driver
- Docker Engine, Docker Compose, and NVIDIA Container Toolkit
- NVIDIA DeepStream 7.1 compatible runtime
- Compatible TensorRT engine files for the primary detector and secondary color classifier

### CPU development

- Windows or Linux
- Python 3.11, Node.js 20+, and npm
- Docker Compose for PostgreSQL, MediaMTX, and the optional containerized CPU pipeline
- An H.264-compatible input video at `media/traffic.mp4`

## Configuration and database initialization

Copy `.env.example` to `.env` in the repository root and set `PGPASSWORD` for the local Compose database. Keep `.env` out of source control. To use a cloud PostgreSQL instance, set `DATABASE_URL` instead; the API and vision pipelines enable TLS for that URL. When `DATABASE_URL` is empty, the services use the individual `PG*` variables.

On the first start with a fresh Docker volume, PostgreSQL runs `database/init.sql` automatically. That script drops and recreates the detections table, installs the notification trigger, and inserts sample rows. It is a development bootstrap script: do not run it against a database containing data you need to keep.

For an existing development database, apply the schema manually with `psql`:

```sh
psql "$DATABASE_URL" -f database/init.sql
```

When using local Compose PostgreSQL, the connection is available at `localhost:5432` with the database, user, and password configured in `.env`.

## Run with NVIDIA DeepStream

1. Add `media/traffic.mp4` and the required TensorRT engine files.
2. Copy `.env.example` to `.env` and set `PGPASSWORD` (or configure `DATABASE_URL`).
3. Start the stack:

   ```sh
   docker compose --profile gpu up -d --build
   docker compose logs -f deepstream backend-api
   ```

Compose starts PostgreSQL, MediaMTX, and the FFmpeg publisher along with the GPU pipeline and API. The DeepStream pipeline reads its inference and analytics settings from `deepstream-pipeline/`.

## Run locally with the CPU pipeline

1. Add `media/traffic.mp4`.
2. Copy `.env.example` to `.env` and set `PGPASSWORD`. On Windows PowerShell, use `Copy-Item .env.example .env`.
3. Start the database, stream server, publisher, and API:

   ```sh
   docker compose up -d postgres mediamtx ffmpeg backend-api
   ```

4. In a separate terminal, install and start the CPU pipeline:

   ```sh
   cd deepstream-pipeline
   python -m venv .venv
   ```

   Activate the virtual environment (`.venv\Scripts\Activate.ps1` in PowerShell, or `source .venv/bin/activate` on Linux), then run:

   ```sh
   python -m pip install -r requirements-cpu.txt
   python cpu_pipeline.py
   ```

   The pipeline loads the repository-root `.env` and reads the RTSP stream at `rtsp://localhost:8554/traffic`.

Alternatively, run the CPU pipeline in Docker instead of installing its Python dependencies on the host:

```sh
docker compose --profile cpu up -d --build
docker compose logs -f cpu-pipeline backend-api
```

## Start the dashboard

In another terminal:

```sh
cd frontend-dashboard
npm install
npm run dev
```

Open `http://localhost:5173`. The dashboard uses `http://localhost:3001` for the API by default. Set `VITE_API_URL` in the frontend environment if the API is hosted elsewhere.

## Design decisions and operational notes

- **Bounded asynchronous writes:** inference callbacks only queue database writes to a bounded thread pool. PostgreSQL latency therefore does not block the GStreamer probe or the CPU frame loop, reducing the chance of dropped frames while keeping queued work constrained.
- **Database notifications and SSE:** a PostgreSQL trigger publishes each inserted detection with `LISTEN/NOTIFY`. The Express API forwards those events over SSE, so the dashboard can update as detections arrive instead of repeatedly polling for new rows.
- **Development bootstrap:** `database/init.sql` contains destructive setup and sample data. Use a migration process for a persistent production database.
- **Production deployment:** configure secret management, HTTPS, and API authentication before exposing the API publicly. The included stack is intended as a runnable reference and local development setup.

## API

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/detections?limit=500` | Recent detections |
| `GET` | `/api/stats` | Totals and color/direction counts |
| `POST` | `/api/detections` | Insert a detection |
| `GET` | `/api/events` | Live Server-Sent Events stream |

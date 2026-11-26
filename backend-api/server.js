const express = require('express');
const cors = require('cors');
const path = require('path');
const { Pool } = require('pg');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const app = express();
const port = Number(process.env.PORT || 3001);

// Prefer the cloud URL when configured; otherwise use the local PG* variables.
const pool = new Pool(
  process.env.DATABASE_URL
    ? {
        connectionString: process.env.DATABASE_URL,
        ssl: { rejectUnauthorized: false },
        max: 10,
        idleTimeoutMillis: 30000,
      }
    : {
        host: process.env.PGHOST || 'localhost',
        port: Number(process.env.PGPORT || 5432),
        database: process.env.PGDATABASE || 'vehicle_analytics',
        user: process.env.PGUSER || 'vehicle',
        password: process.env.PGPASSWORD || 'vehicle',
        max: 10,
        idleTimeoutMillis: 30000,
      }
);

app.use(cors({ origin: true }));
app.use(express.json());

const sseClients = new Set();

function broadcast(row) {
  const message = `data: ${JSON.stringify(row)}\n\n`;
  for (const response of sseClients) response.write(message);
}

app.get('/api/detections', async (req, res, next) => {
  try {
    const limit = Math.min(Math.max(Number(req.query.limit) || 500, 1), 500);
    const result = await pool.query(
      'SELECT id, vehicle_id, color, direction, timestamp FROM vehicle_detections ORDER BY timestamp DESC LIMIT $1',
      [limit]
    );
    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

app.get('/api/stats', async (_req, res, next) => {
  try {
    const [summary, colors, directions] = await Promise.all([
      pool.query(`
        SELECT
          COUNT(*)::int AS total,
          COUNT(*) FILTER (WHERE timestamp >= NOW() - INTERVAL '1 hour')::int AS last_hour
        FROM vehicle_detections
      `),
      pool.query('SELECT color, COUNT(*)::int AS count FROM vehicle_detections GROUP BY color'),
      pool.query('SELECT direction, COUNT(*)::int AS count FROM vehicle_detections GROUP BY direction'),
    ]);
    res.json({
      total: summary.rows[0].total,
      last_hour: summary.rows[0].last_hour,
      colors: colors.rows,
      directions: directions.rows,
    });
  } catch (error) {
    next(error);
  }
});

app.post('/api/detections', async (req, res, next) => {
  try {
    const { vehicle_id, color, direction } = req.body;
    if (!Number.isInteger(vehicle_id) || vehicle_id < 0) {
      return res.status(400).json({ error: 'vehicle_id must be a non-negative integer' });
    }
    if (typeof color !== 'string' || !color.trim()) {
      return res.status(400).json({ error: 'color is required' });
    }
    if (!['Inbound', 'Outbound'].includes(direction)) {
      return res.status(400).json({ error: 'direction must be Inbound or Outbound' });
    }

    const result = await pool.query(
      `INSERT INTO vehicle_detections (vehicle_id, color, direction)
       VALUES ($1, $2, $3)
       RETURNING id, vehicle_id, color, direction, timestamp`,
      [vehicle_id, color.trim(), direction]
    );
    const row = result.rows[0];
    broadcast(row);
    res.status(201).json(row);
  } catch (error) {
    next(error);
  }
});

app.get('/api/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();
  res.write(': connected\n\n');
  sseClients.add(res);
  req.on('close', () => sseClients.delete(res));
});

app.use((error, _req, res, _next) => {
  console.error(error);
  res.status(500).json({ error: 'PostgreSQL API error' });
});

async function subscribeToPostgresNotifications() {
  const notificationClient = await pool.connect();
  await notificationClient.query('LISTEN vehicle_detections_inserted');
  notificationClient.on('notification', (message) => {
    if (!message.payload) return;
    try {
      const row = JSON.parse(message.payload);
      if (typeof row.timestamp === 'string') row.timestamp = new Date(row.timestamp).toISOString();
      broadcast(row);
    } catch (error) {
      console.error('Invalid PostgreSQL notification payload:', error);
    }
  });
  notificationClient.on('error', (error) => {
    console.error('PostgreSQL notification listener error:', error);
  });
}

async function start() {
  await pool.query('SELECT 1');
  await subscribeToPostgresNotifications();
  app.listen(port, '0.0.0.0', () => {
    console.log(`Vehicle analytics API listening on port ${port}`);
  });
}

start().catch((error) => {
  console.error('API startup failed:', error);
  process.exit(1);
});

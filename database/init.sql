DROP TABLE IF EXISTS vehicle_detections;

CREATE TABLE vehicle_detections (
    id SERIAL PRIMARY KEY,
    vehicle_id INT NOT NULL,
    color VARCHAR(50) NOT NULL,
    direction VARCHAR(20) NOT NULL,
    timestamp TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_vehicle_detections_timestamp
    ON vehicle_detections (timestamp DESC);

-- Publish each insert so the API can forward detections to connected SSE clients.
CREATE OR REPLACE FUNCTION notify_vehicle_detection_insert()
RETURNS trigger AS $$
BEGIN
    PERFORM pg_notify(
        'vehicle_detections_inserted',
        json_build_object(
            'id', NEW.id,
            'vehicle_id', NEW.vehicle_id,
            'color', NEW.color,
            'direction', NEW.direction,
            'timestamp', NEW.timestamp
        )::text
    );
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS vehicle_detection_inserted ON vehicle_detections;
CREATE TRIGGER vehicle_detection_inserted
AFTER INSERT ON vehicle_detections
FOR EACH ROW EXECUTE FUNCTION notify_vehicle_detection_insert();

INSERT INTO vehicle_detections (vehicle_id, color, direction, timestamp) VALUES
    (1001, 'White',  'Inbound',  NOW() - INTERVAL '4 minutes'),
    (1002, 'Black',  'Outbound', NOW() - INTERVAL '8 minutes'),
    (1003, 'Red',    'Inbound',  NOW() - INTERVAL '12 minutes'),
    (1004, 'Blue',   'Inbound',  NOW() - INTERVAL '16 minutes'),
    (1005, 'Silver', 'Outbound', NOW() - INTERVAL '21 minutes'),
    (1006, 'White',  'Outbound', NOW() - INTERVAL '26 minutes'),
    (1007, 'Yellow', 'Inbound',  NOW() - INTERVAL '31 minutes'),
    (1008, 'Black',  'Inbound',  NOW() - INTERVAL '36 minutes'),
    (1009, 'Silver', 'Inbound',  NOW() - INTERVAL '42 minutes'),
    (1010, 'Red',    'Outbound', NOW() - INTERVAL '48 minutes'),
    (1011, 'Blue',   'Outbound', NOW() - INTERVAL '54 minutes'),
    (1012, 'White',  'Inbound',  NOW() - INTERVAL '59 minutes'),
    (1013, 'Black',  'Outbound', NOW() - INTERVAL '64 minutes'),
    (1014, 'Silver', 'Inbound',  NOW() - INTERVAL '70 minutes'),
    (1015, 'Yellow', 'Outbound', NOW() - INTERVAL '76 minutes');

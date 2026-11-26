#!/usr/bin/env python3
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import cv2
import numpy as np
import psycopg2
from dotenv import load_dotenv
from psycopg2 import pool as psycopg2_pool
from ultralytics import YOLO

load_dotenv(Path(__file__).resolve().parent.parent / ".env")

RTSP_URL = os.getenv("RTSP_URL", "rtsp://localhost:8554/traffic")
# Cloud URLs require TLS; local connections continue to use individual PG* settings.
DATABASE_URL = os.getenv("DATABASE_URL")
if DATABASE_URL:
    DB_CONFIG = psycopg2.extensions.parse_dsn(DATABASE_URL)
    DB_CONFIG["sslmode"] = "require"
else:
    DB_CONFIG = {
        "host": os.getenv("PGHOST", "localhost"),
        "port": int(os.getenv("PGPORT", "5432")),
        "dbname": os.getenv("PGDATABASE", "vehicle_analytics"),
        "user": os.getenv("PGUSER", "vehicle"),
    }
    if os.getenv("PGPASSWORD") is not None:
        DB_CONFIG["password"] = os.environ["PGPASSWORD"]

LINE_Y = int(os.getenv("COUNTING_LINE_Y", "540"))
VEHICLE_CLASS_IDS = {2, 3, 5, 7}  # COCO: car, motorcycle, bus, truck

DB_WRITERS = ThreadPoolExecutor(max_workers=4, thread_name_prefix="pg-writer")
DB_POOL = psycopg2_pool.ThreadedConnectionPool(
    minconn=1,
    maxconn=8,
    **DB_CONFIG,
)

previous_centroids = {}
crossed_ids = set()


def classify_dominant_color(crop):
    """Classify the largest meaningful vehicle-color family in HSV space."""
    if crop is None or crop.size == 0:
        return "Silver"

    hsv = cv2.cvtColor(crop, cv2.COLOR_BGR2HSV)
    hue, saturation, value = cv2.split(hsv)

    h, w = hsv.shape[:2]
    if h * w == 0:
        return "Silver"

    pixels = hsv.reshape(-1, 3)
    sat = pixels[:, 1]
    val = pixels[:, 2]

    white_mask = (sat < 55) & (val > 175)
    black_mask = val < 55
    silver_mask = (sat < 65) & (val >= 55) & (val <= 175)

    red_mask = ((pixels[:, 0] <= 10) | (pixels[:, 0] >= 170)) & (sat >= 65) & (val >= 55)
    yellow_mask = (pixels[:, 0] >= 15) & (pixels[:, 0] <= 40) & (sat >= 65) & (val >= 55)
    blue_mask = (pixels[:, 0] >= 85) & (pixels[:, 0] <= 135) & (sat >= 65) & (val >= 55)

    counts = {
        "White": int(np.count_nonzero(white_mask)),
        "Black": int(np.count_nonzero(black_mask)),
        "Silver": int(np.count_nonzero(silver_mask)),
        "Red": int(np.count_nonzero(red_mask)),
        "Yellow": int(np.count_nonzero(yellow_mask)),
        "Blue": int(np.count_nonzero(blue_mask)),
    }
    return max(counts, key=counts.get)


def insert_detection(vehicle_id, color, direction):
    """Asynchronous PostgreSQL insert; never run on the OpenCV frame loop."""
    connection = None
    try:
        connection = DB_POOL.getconn()
        with connection:
            with connection.cursor() as cursor:
                cursor.execute(
                    "INSERT INTO vehicle_detections (vehicle_id, color, direction) "
                    "VALUES (%s, %s, %s)",
                    (int(vehicle_id), color, direction),
                )
    except Exception as error:
        print(f"PostgreSQL insert failed: {error}", file=sys.stderr)
    finally:
        if connection:
            DB_POOL.putconn(connection)


def line_direction(tracker_id, centroid_y):
    """Return one direction per unique tracker crossing the horizontal line."""
    if tracker_id in crossed_ids:
        return None

    previous_y = previous_centroids.get(tracker_id)
    previous_centroids[tracker_id] = centroid_y

    if previous_y is None:
        return None

    crossed = (previous_y < LINE_Y <= centroid_y) or (previous_y > LINE_Y >= centroid_y)
    if not crossed:
        return None

    crossed_ids.add(tracker_id)
    return "Inbound" if centroid_y >= LINE_Y and previous_y < LINE_Y else "Outbound"


def open_capture():
    while True:
        capture = cv2.VideoCapture(RTSP_URL, cv2.CAP_FFMPEG)
        capture.set(cv2.CAP_PROP_BUFFERSIZE, 3)
        if capture.isOpened():
            print(f"Connected to RTSP stream: {RTSP_URL}", flush=True)
            return capture
        capture.release()
        print("RTSP stream unavailable; retrying in 5 seconds...", file=sys.stderr, flush=True)
        time.sleep(5)


def main():
    model = YOLO(os.getenv("YOLO_MODEL", "yolov8n.pt"))

    while True:
        capture = open_capture()
        try:
            while True:
                ok, frame = capture.read()
                if not ok:
                    break

                results = model.track(frame, persist=True, verbose=False, classes=list(VEHICLE_CLASS_IDS))

                if results and results[0].boxes is not None:
                    boxes = results[0].boxes
                    for box in boxes:
                        tracker_id = int(box.id.item()) if box.id is not None else None
                        if tracker_id is None:
                            continue

                        x1, y1, x2, y2 = map(int, box.xyxy[0].tolist())
                        centroid_x = (x1 + x2) // 2
                        centroid_y = (y1 + y2) // 2
                        direction = line_direction(tracker_id, centroid_y)

                        if direction:
                            crop = frame[max(0, y1):max(0, y2), max(0, x1):max(0, x2)]
                            color = classify_dominant_color(crop)
                            DB_WRITERS.submit(insert_detection, tracker_id, color, direction)

                        cv2.rectangle(frame, (x1, y1), (x2, y2), (0, 255, 255), 2)
                        cv2.putText(frame, f"ID {tracker_id}", (x1, max(20, y1 - 8)),
                                    cv2.FONT_HERSHEY_SIMPLEX, 0.6, (0, 255, 255), 2)

                cv2.line(frame, (0, LINE_Y), (frame.shape[1], LINE_Y), (0, 255, 0), 2)

                if os.getenv("SHOW_PREVIEW", "0") == "1":
                    cv2.imshow("CPU Vehicle Analytics", frame)
                    if cv2.waitKey(1) & 0xFF == ord("q"):
                        return
        finally:
            capture.release()

        print("RTSP stream disconnected; reconnecting...", file=sys.stderr, flush=True)


if __name__ == "__main__":
    try:
        main()
    finally:
        DB_WRITERS.shutdown(wait=True)
        DB_POOL.closeall()
        cv2.destroyAllWindows()

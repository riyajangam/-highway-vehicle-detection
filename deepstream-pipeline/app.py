#!/usr/bin/env python3
import os
import sys
from pathlib import Path

from dotenv import load_dotenv

import gi
import psycopg2
from psycopg2 import pool as psycopg2_pool
from concurrent.futures import ThreadPoolExecutor
from dotenv import load_dotenv

# pyds is supplied by the NVIDIA DeepStream Python bindings.
import pyds

gi.require_version("Gst", "1.0")
from gi.repository import Gst, GLib

load_dotenv(Path(__file__).resolve().parent.parent / ".env")

RTSP_URL = os.getenv("RTSP_URL", "rtsp://localhost:8554/traffic")
PIPELINE_DIR = os.path.dirname(os.path.abspath(__file__))

# Cloud URLs require TLS; local connections use the individual PG* settings.
DATABASE_URL = os.getenv("DATABASE_URL")
if DATABASE_URL:
    DB_CONFIG = psycopg2.extensions.parse_dsn(DATABASE_URL)
    DB_CONFIG["sslmode"] = "require"
else:
    DB_CONFIG = {
        "host": os.getenv("PGHOST", "localhost"),
        "port": int(os.getenv("PGPORT", "5432"), 10),
        "dbname": os.getenv("PGDATABASE", "vehicle_analytics"),
        "user": os.getenv("PGUSER", "vehicle"),
    }
    if os.getenv("PGPASSWORD") is not None:
        DB_CONFIG["password"] = os.environ["PGPASSWORD"]

# The worker count is deliberately small: inference remains on the GStreamer
# thread, while PostgreSQL writes are isolated on a bounded thread pool.
DB_POOL = ThreadPoolExecutor(max_workers=4, thread_name_prefix="pg-writer")

# A small psycopg2 pool is shared by asynchronous worker threads.
DB_CONNECTION_POOL = psycopg2_pool.ThreadedConnectionPool(
    minconn=1,
    maxconn=8,
    **DB_CONFIG,
)


def insert_detection(vehicle_id, color, direction):
    """Run in a worker thread; never called directly by the probe."""
    conn = None
    try:
        conn = DB_CONNECTION_POOL.getconn()
        with conn:
            with conn.cursor() as cur:
                cur.execute(
                    "INSERT INTO vehicle_detections "
                    "(vehicle_id, color, direction) VALUES (%s, %s, %s)",
                    (vehicle_id, color, direction),
                )
    except Exception as exc:
        print(f"PostgreSQL insert failed: {exc}", file=sys.stderr)
    finally:
        if conn:
            DB_CONNECTION_POOL.putconn(conn)


def make_element(factory, name):
    element = Gst.ElementFactory.make(factory, name)
    if not element:
        raise RuntimeError(f"Could not create GStreamer element: {factory}")
    return element


class Pipeline:
    def __init__(self):
        Gst.init(None)
        self.previous_y = {}
        self.crossed_ids = set()

        self.pipeline = Gst.Pipeline.new("vehicle-analytics")
        self.source = make_element("uridecodebin", "uri-decode-source")
        self.source.set_property("uri", RTSP_URL)

        self.streammux = make_element("nvstreammux", "streammux")
        self.pgie = make_element("nvinfer", "primary-detector")
        self.tracker = make_element("nvtracker", "nvdcf-tracker")
        self.sgie = make_element("nvinfer", "color-classifier")
        self.analytics = make_element("nvdsanalytics", "line-crossing-analytics")
        self.osd = make_element("nvosd", "on-screen-display")

        sink = os.getenv("DEEPSTREAM_SINK", "nveglglessink")
        self.sink = make_element(sink, "sink")

        self.streammux.set_property("batch-size", 1)
        self.streammux.set_property("width", 1920)
        self.streammux.set_property("height", 1080)
        self.streammux.set_property("batched-push-timeout", 40000)

        self.pgie.set_property("config-file-path", os.path.join(PIPELINE_DIR, "pgie_config.txt"))
        self.tracker.set_property("ll-lib-file", "/opt/nvidia/deepstream/deepstream/lib/libnvds_nvmultiobjecttracker.so")
        self.tracker.set_property("tracker-width", 960)
        self.tracker.set_property("tracker-height", 544)
        self.tracker.set_property("gpu-id", 0)
        self.tracker.set_property("ll-config-file", "/opt/models/ds_tracker_config.txt")
        self.sgie.set_property("config-file-path", os.path.join(PIPELINE_DIR, "sgie_config.txt"))
        self.analytics.set_property("config-file-path", os.path.join(PIPELINE_DIR, "analytics_config.txt"))

        for element in (
            self.source, self.streammux, self.pgie, self.tracker, self.sgie, self.analytics,
            self.osd, self.sink,
        ):
            self.pipeline.add(element)

        self.source.connect("pad-added", self.on_rtsp_pad_added)
        self.streammux.link(self.pgie)
        self.pgie.link(self.tracker)
        self.tracker.link(self.sgie)
        self.sgie.link(self.analytics)
        self.analytics.link(self.osd)
        self.osd.link(self.sink)

        analytics_src = self.analytics.get_static_pad("src")
        if analytics_src:
            analytics_src.add_probe(Gst.PadProbeType.BUFFER, self.async_buffer_probe)

    def on_rtsp_pad_added(self, _source, pad):
        if not pad.query_caps(None).to_string().startswith("video/"):
            return

        mux_sink = self.streammux.get_request_pad("sink_0")
        if not mux_sink:
            print("Could not obtain nvstreammux sink pad", file=sys.stderr)
            return
        if pad.link(mux_sink) != Gst.PadLinkReturn.OK:
            print("Failed to link decoded video to nvstreammux", file=sys.stderr)

    @staticmethod
    def secondary_color(obj_meta):
        """Return the strongest classifier result_label attached to a vehicle."""
        meta = obj_meta.classifier_meta_list
        while meta:
            classifier = pyds.NvDsClassifierMeta.cast(meta.data)
            label = classifier.label_info_list
            while label:
                info = pyds.NvDsLabelInfo.cast(label.data)
                if getattr(info, "result_class_id", -1) >= 0:
                    return info.result_label or "unknown"
                label = label.next
            meta = meta.next
        return "unknown"

    def line_direction(self, vehicle_id, center_y):
        """Direction at the analytics line; line is at y=540 in analytics config."""
        line_y = 540.0
        previous_y = self.previous_y.get(vehicle_id)
        self.previous_y[vehicle_id] = center_y

        if previous_y is None:
            return None
        if vehicle_id in self.crossed_ids:
            return None

        # top-to-bottom = Inbound, bottom-to-top = Outbound.
        crossed = (previous_y < line_y <= center_y) or (previous_y > line_y >= center_y)
        if not crossed:
            return None

        self.crossed_ids.add(vehicle_id)
        return "Inbound" if center_y >= line_y and previous_y < line_y else "Outbound"

    def async_buffer_probe(self, _pad, info):
        """Runs in a GStreamer probe; only queues PostgreSQL work."""
        gst_buffer = info.get_buffer()
        if not gst_buffer:
            return Gst.PadProbeReturn.OK

        batch = pyds.gst_buffer_get_nvds_batch_meta(hash(gst_buffer))
        if not batch:
            return Gst.PadProbeReturn.OK

        frame_meta = pyds.NvDsFrameMeta.cast(batch.frame_meta_list.data)
        while frame_meta:
            obj_meta = frame_meta.obj_meta_list
            while obj_meta:
                obj = pyds.NvDsObjectMeta.cast(obj_meta.data)
                vehicle_id = int(obj.object_id)
                if vehicle_id >= 0:
                    center_y = obj.rect_params.top + obj.rect_params.height / 2.0
                    direction = self.line_direction(vehicle_id, center_y)
                    if direction:
                        color = self.secondary_color(obj)
                        DB_POOL.submit(insert_detection, vehicle_id, color, direction)
                obj_meta = obj_meta.next

            frame_meta = frame_meta.next

        return Gst.PadProbeReturn.OK

    def bus_call(self, bus, message, _loop):
        message_type = message.type
        if message_type == Gst.MessageType.EOS:
            print("End of stream")
            _loop.quit()
        elif message_type == Gst.MessageType.ERROR:
            err, debug = message.parse_error()
            print(f"GStreamer error: {err.message}", file=sys.stderr)
            print(debug or "", file=sys.stderr)
            _loop.quit()
        return True

    def run(self):
        bus = self.pipeline.get_bus()
        loop = GLib.MainLoop()
        bus.add_signal_watch()
        bus.connect("message", self.bus_call, loop)

        status = self.pipeline.set_state(Gst.State.PLAYING)
        if status == Gst.StateChangeReturn.FAILURE:
            raise RuntimeError("Unable to set pipeline to PLAYING")

        print(f"Vehicle analytics pipeline started: {RTSP_URL}")
        try:
            loop.run()
        finally:
            self.pipeline.set_state(Gst.State.NULL)
            DB_POOL.shutdown(wait=True)
            DB_CONNECTION_POOL.closeall()


if __name__ == "__main__":
    Pipeline().run()

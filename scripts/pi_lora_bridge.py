#!/usr/bin/env python3
"""
SHORE GUIDE – Raspberry Pi Serial-to-Dashboard Bridge
Reads LoRa telemetry lines from the Shore ESP32 Receiver (USB Serial /dev/ttyUSB0)
and forwards packets to the Raspberry Pi Node.js backend (/api/telemetry).

Usage on Raspberry Pi:
  pip install pyserial requests
  python3 scripts/pi_lora_bridge.py --port /dev/ttyUSB0 --baud 115200 --url http://localhost:3000/api/telemetry
"""

import argparse
import sys
import time
import sqlite3
import os

try:
    import requests
    import serial
except ImportError:
    print("Install dependencies first: pip install pyserial requests", file=sys.stderr)
    sys.exit(1)


def main() -> None:
    parser = argparse.ArgumentParser(description="SHORE GUIDE Pi Serial Bridge")
    parser.add_argument("--port", default="/dev/ttyUSB0", help="Shore ESP32 serial port")
    parser.add_argument("--baud", type=int, default=115200, help="UART baud rate")
    parser.add_argument(
        "--url",
        default="http://localhost:3000/api/telemetry",
        help="Backend telemetry endpoint URL",
    )
    parser.add_argument("--queue", default="shore-guide-queue.sqlite3")
    args = parser.parse_args()
    db = sqlite3.connect(args.queue)
    db.execute("CREATE TABLE IF NOT EXISTS queue (id INTEGER PRIMARY KEY, raw TEXT NOT NULL)")
    db.commit()
    headers = {"Authorization": "Bearer " + os.environ["SHORE_GUIDE_DEVICE_TOKEN"]} if os.environ.get("SHORE_GUIDE_DEVICE_TOKEN") else {}

    print(f"[SHORE GUIDE Pi Bridge] Opening {args.port} @ {args.baud} baud...")
    with serial.Serial(args.port, args.baud, timeout=1) as ser:
        while True:
            try:
                raw_line = ser.readline().decode("utf-8", errors="ignore").strip()
                if raw_line:
                    db.execute("INSERT INTO queue(raw) VALUES (?)", (raw_line,))
                    db.commit()
                pending = db.execute("SELECT id, raw FROM queue ORDER BY id LIMIT 1").fetchone()
                if pending:
                    resp = requests.post(args.url, json={"raw": pending[1]}, headers=headers, timeout=3)
                    if resp.ok:
                        db.execute("DELETE FROM queue WHERE id = ?", (pending[0],))
                        db.commit()
                    else:
                        print(f"[WARN] Packet retained: HTTP {resp.status_code}")
            except KeyboardInterrupt:
                print("\n[SHORE GUIDE Pi Bridge] Stopping.")
                break
            except Exception as exc:
                print(f"[ERR] {exc}")
                time.sleep(1)


if __name__ == "__main__":
    main()

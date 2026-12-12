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
    args = parser.parse_args()

    print(f"[SHORE GUIDE Pi Bridge] Opening {args.port} @ {args.baud} baud...")
    with serial.Serial(args.port, args.baud, timeout=1) as ser:
        while True:
            try:
                raw_line = ser.readline().decode("utf-8", errors="ignore").strip()
                if not raw_line:
                    continue
                print(f"[RX LoRa] {raw_line}")
                resp = requests.post(args.url, json={"raw": raw_line}, timeout=3)
                if resp.status_code != 200:
                    print(f"[WARN] Backend returned {resp.status_code}: {resp.text}")
            except KeyboardInterrupt:
                print("\n[SHORE GUIDE Pi Bridge] Stopping.")
                break
            except Exception as exc:
                print(f"[ERR] {exc}")
                time.sleep(1)


if __name__ == "__main__":
    main()

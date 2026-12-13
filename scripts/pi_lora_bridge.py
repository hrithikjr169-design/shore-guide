#!/usr/bin/env python3
"""Durable USB LoRa receiver. Single bridge process per database."""
import argparse
import logging
import os
import sqlite3
import shutil
import threading
import time
import uuid
from pathlib import Path
from radio_security import load_keys, verify_and_archive

LOG = logging.getLogger("shore-guide")

def connect(path):
    db = sqlite3.connect(path, timeout=10)
    db.execute("PRAGMA journal_mode=WAL")
    db.execute("PRAGMA synchronous=FULL")
    db.execute("""CREATE TABLE IF NOT EXISTS packets (
        seq INTEGER PRIMARY KEY, packet_id TEXT NOT NULL UNIQUE,
        received_at INTEGER NOT NULL, raw TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending', error TEXT)""")
    db.execute("CREATE INDEX IF NOT EXISTS packet_pending ON packets(status,seq)")
    db.commit()
    return db

def enqueue(db, raw):
    with db:
        db.execute("INSERT INTO packets(packet_id,received_at,raw) VALUES(?,?,?)",
                   (str(uuid.uuid4()), time.time_ns() // 1_000_000, raw))

def deliver_one(db, post, url, headers):
    row = db.execute("SELECT seq,packet_id,received_at,raw FROM packets WHERE status='pending' ORDER BY seq LIMIT 1").fetchone()
    if row is None:
        return False
    seq, packet_id, received_at, raw = row
    response = post(url, json={"packetId": packet_id, "receivedAt": received_at, "raw": raw},
                    headers=headers, timeout=5, allow_redirects=False)
    if response.status_code == 200 and response.json().get("ok") is True:
        status, error = "delivered", None
    elif response.status_code == 400:
        status, error = "rejected", response.text[:500]
        LOG.warning("Packet %s rejected; preserved in archive", seq)
    else:
        raise RuntimeError(f"Backend returned HTTP {response.status_code}")
    with db:
        db.execute("UPDATE packets SET status=?,error=? WHERE seq=?", (status,error,seq))
    return True

def sender(path, url, token, stop):
    import requests
    db = connect(path)
    headers = {"Authorization": "Bearer " + token} if token else {}
    with requests.Session() as session:
        delay = 1
        last_check = 0
        try:
            while not stop.is_set():
                try:
                    if time.monotonic()-last_check>=60:
                        last_check=time.monotonic()
                        free=shutil.disk_usage(Path(path).parent).free
                        if free<512*1024*1024: LOG.error("Low station disk space: %s bytes",free)
                        days=int(os.getenv("SHORE_GUIDE_RETENTION_DAYS","0"))
                        if days>0:
                            with db: db.execute("DELETE FROM packets WHERE status='delivered' AND received_at<?",(int(time.time()*1000)-days*86400000,))
                    if not deliver_one(db, session.post, url, headers):
                        stop.wait(0.5)
                    delay = 1
                except Exception as exc:
                    LOG.warning("Delivery paused: %s", type(exc).__name__)
                    stop.wait(delay)
                    delay = min(30, delay * 2)
        finally:
            db.close()

def main():
    import serial
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", default=os.getenv("SHORE_GUIDE_SERIAL_PORT", "/dev/ttyUSB0"))
    parser.add_argument("--baud", type=int, default=int(os.getenv("SHORE_GUIDE_BAUD", "115200")))
    parser.add_argument("--url", default=os.getenv("SHORE_GUIDE_TELEMETRY_URL", "http://127.0.0.1:3000/api/telemetry"))
    parser.add_argument("--db", default=os.getenv("SHORE_GUIDE_QUEUE_FILE", "./shore-guide-packets.sqlite3"))
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    Path(args.db).parent.mkdir(parents=True, exist_ok=True)
    db = connect(args.db)
    require_auth = os.getenv("SHORE_GUIDE_MODE") == "live"
    keys = load_keys(os.environ["SHORE_GUIDE_RADIO_KEYS"]) if require_auth else {}
    stop = threading.Event()
    worker = threading.Thread(target=sender, args=(args.db,args.url,os.getenv("SHORE_GUIDE_INGEST_TOKEN",""),stop), daemon=True)
    worker.start()
    try:
        while worker.is_alive():
            try:
                with serial.Serial(args.port, args.baud, timeout=1) as port:
                    LOG.info("Serial connected: %s", args.port)
                    buf = bytearray()
                    overflow = False
                    while worker.is_alive():
                        chunk = port.read(port.in_waiting or 1)
                        for byte in chunk:
                            if byte == 10:
                                if not overflow and buf:
                                    try:
                                        raw = buf.decode("utf-8").strip()
                                    except UnicodeDecodeError:
                                        LOG.warning("Invalid UTF-8 frame discarded")
                                    else:
                                        if raw:
                                            if require_auth:
                                                try:
                                                    ack = verify_and_archive(db,raw,keys)
                                                except (ValueError,KeyError,TypeError,AttributeError) as exc:
                                                    LOG.warning("Rejected unauthenticated/invalid radio frame: %s",type(exc).__name__)
                                                else:
                                                    port.write(ack.encode("ascii"))
                                            else:
                                                enqueue(db, raw)
                                buf.clear()
                                overflow = False
                            elif not overflow:
                                if len(buf) >= 8192:
                                    overflow = True
                                    buf.clear()
                                    LOG.warning("Oversize serial frame discarded")
                                else:
                                    buf.append(byte)
            except (serial.SerialException, OSError) as exc:
                LOG.warning("Serial unavailable: %s; reconnecting", type(exc).__name__)
                time.sleep(3)
        raise RuntimeError("Sender stopped unexpectedly")
    except KeyboardInterrupt:
        pass
    finally:
        stop.set()
        worker.join(timeout=6)
        db.close()

if __name__ == "__main__":
    main()

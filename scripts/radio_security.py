"""Verify signed ESP32 frames and atomically archive them before issuing an ACK."""
import hashlib
import hmac
import json
import re
import time
import uuid

def load_keys(path):
    with open(path, encoding="utf-8") as f:
        data=json.load(f)
    keys={}
    for device, value in data.items():
        if not re.fullmatch(r"[A-Za-z0-9_-]{1,64}",device) or not isinstance(value,str) or not re.fullmatch(r"[0-9a-fA-F]{64}",value):
            raise ValueError("Invalid radio key configuration")
        keys[device]=bytes.fromhex(value)
    if not keys:
        raise ValueError("No radio keys provisioned")
    return keys

def verify_and_archive(db, line, keys):
    envelope=json.loads(line)
    frame=bytes.fromhex(envelope["radioFrame"])
    if not 25<=len(frame)<=255:
        raise ValueError("Invalid frame size")
    signed,tag=frame[:-16],frame[-16:]
    payload=json.loads(signed[8:])
    device=payload["id"]
    key=keys.get(device)
    if key is None or not hmac.compare_digest(tag,hmac.digest(key,signed,"sha256")[:16]):
        raise ValueError("Unauthenticated packet")
    boot,seq=int.from_bytes(signed[:4],"big"),int.from_bytes(signed[4:8],"big")
    if boot==0 or seq==0:
        raise ValueError("Invalid counter")
    digest=hashlib.sha256(frame).hexdigest()
    for field in ("rssi","snr"):
        value=envelope.get(field)
        if isinstance(value,(int,float)) and not isinstance(value,bool):
            payload[field]=value
    raw=json.dumps(payload,separators=(",",":"),allow_nan=False)
    with db:
        db.execute("CREATE TABLE IF NOT EXISTS radio_counters(device TEXT PRIMARY KEY,boot INTEGER NOT NULL,seq INTEGER NOT NULL,digest TEXT NOT NULL)")
        old=db.execute("SELECT boot,seq,digest FROM radio_counters WHERE device=?",(device,)).fetchone()
        if old and (boot,seq)<(old[0],old[1]):
            raise ValueError("Replay rejected")
        if old and (boot,seq)==(old[0],old[1]):
            if digest!=old[2]:
                raise ValueError("Counter reuse")
        else:
            db.execute("INSERT INTO packets(packet_id,received_at,raw) VALUES(?,?,?)",(str(uuid.uuid4()),time.time_ns()//1_000_000,raw))
            db.execute("INSERT INTO radio_counters VALUES(?,?,?,?) ON CONFLICT(device) DO UPDATE SET boot=excluded.boot,seq=excluded.seq,digest=excluded.digest",(device,boot,seq,digest))
    counter=signed[:8]
    return "ACK "+(counter+hmac.digest(key,b"ACK"+counter,"sha256")[:16]).hex()+"\n"

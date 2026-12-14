import tempfile
import unittest
import json
import hmac
from pathlib import Path
from pi_lora_bridge import connect
from radio_security import verify_and_archive

class RadioTests(unittest.TestCase):
    def test_auth_replay_ack_restart(self):
        key=bytes(range(32))
        keys={"TEST":key}
        def frame(seq):
            raw=(1).to_bytes(4,"big")+seq.to_bytes(4,"big")+b'{"id":"TEST","alert":"SOS"}'
            return json.dumps({"radioFrame":(raw+hmac.digest(key,raw,"sha256")[:16]).hex(),"rssi":-80})
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/"test.db"
            db=connect(path)
            a=verify_and_archive(db,frame(1),keys)
            self.assertEqual(a,verify_and_archive(db,frame(1),keys))
            self.assertEqual(db.execute("select count(*) from packets").fetchone()[0],1)
            verify_and_archive(db,frame(2),keys)
            db.close()
            db=connect(path)
            with self.assertRaises(ValueError): verify_and_archive(db,frame(1),keys)
            with self.assertRaises(ValueError): verify_and_archive(db,frame(3),{"TEST":bytes(32)})
            self.assertEqual(db.execute("select count(*) from packets").fetchone()[0],2)
            counter=bytes.fromhex(a.strip().split()[1])
            self.assertEqual(counter[8:],hmac.digest(key,b"ACK"+counter[:8],"sha256")[:16])
            db.close()

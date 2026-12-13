import tempfile
import unittest
from pathlib import Path
from pi_lora_bridge import connect, enqueue, deliver_one

class Response:
    def __init__(self, code):
        self.status_code = code
        self.text = "invalid packet"
    def json(self):
        return {"ok": self.status_code == 200}

class BridgeTests(unittest.TestCase):
    def test_durable_retry_and_rejection(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "queue.sqlite3"
            db = connect(path)
            enqueue(db, "TEST,8.4,76.9,NONE,CUR,0,3.9,-80")
            enqueue(db, "invalid")
            db.close()
            db = connect(path)
            with self.assertRaises(RuntimeError):
                deliver_one(db, lambda *a, **k: Response(503), "http://localhost", {})
            self.assertEqual(db.execute("SELECT count(*) FROM packets WHERE status='pending'").fetchone()[0], 2)
            deliver_one(db, lambda *a, **k: Response(200), "http://localhost", {})
            deliver_one(db, lambda *a, **k: Response(400), "http://localhost", {})
            self.assertEqual(db.execute("SELECT status FROM packets ORDER BY seq").fetchall(), [("delivered",), ("rejected",)])
            self.assertFalse(deliver_one(db, None, "", {}))
            db.close()

if __name__ == "__main__":
    unittest.main()

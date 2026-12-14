# Shore Guide headless Raspberry Pi station

Prototype for Raspberry Pi 4/5 on 64-bit Raspberry Pi OS Lite. The Pi runs the existing Next.js map, REST API, SSE and persistent station state. USB serial packets are archived in SQLite before forwarding to the local API. No Vercel dependency for telemetry.

## Install
1. Flash OS Lite with SSH enabled, a unique account/password or SSH key, and Wi-Fi or Ethernet. Keep OS patched. Ensure system time is correct.
2. Install Git and a supported Node.js 22 LTS + npm system-wide (available to systemd and the shoreguide service user).
3. Clone this repository using your GitHub access, checkout design/apple-experience and run:
   ```sh
   sudo bash scripts/pi/install.sh
   ```
4. Attach the shore ESP32 by USB. Find the stable device using `ls -l /dev/serial/by-id/`. Edit only the serial port/baud fields using `sudoedit /etc/shore-guide/station.env`; then `sudo systemctl restart shore-guide-bridge`. Do not publish the ingest token.
5. From your laptop on the same network use:
   ```sh
   ssh -L 3000:127.0.0.1:3000 YOUR_USER@raspberrypi.local
   ```
   Open http://localhost:3000. No display attached to the Pi.

## Remote access on iPhone
Use a private VPN such as Tailscale on the Pi and phone. Follow its official installation guide, authenticate both devices and configure private HTTPS proxy access to 127.0.0.1:3000 (Tailscale Serve, NOT Funnel). Restrict tailnet access to trusted operators; alert changes additionally require the separate operator token from station.env; distribute only to authorized operators. Do not expose port 3000 to the public internet or port-forward your router. This is remote access to the Pi, not telemetry replicated into Vercel. The Vercel site remains an independent simulated demo; production cloud synchronization is not implemented. OpenStreetMap tiles require internet; an approximate schematic fallback is provided, not an offline navigational chart. Telemetry and local dashboard API do not require internet.

## Radio provisioning
Configure per-boat keys as documented in firmware/README.md before starting the live bridge. The default empty key registry deliberately refuses radio ingest. Use the new signed firmware; unsigned legacy serial frames are rejected in live mode.

## Operations
```sh
sudo systemctl status shore-guide shore-guide-bridge
sudo journalctl -u shore-guide-bridge -n 100 --no-pager
curl http://127.0.0.1:3000/api/state
sudo -u shoreguide env PYTHONPATH=/opt/shore-guide/scripts /opt/shore-guide/.venv/bin/python -m unittest discover -s /opt/shore-guide/scripts/pi -p 'test_*.py'
```
State: /var/lib/shoreguide/state.json (atomic replacement); complete received frame archive and retry queue: /var/lib/shoreguide/packets.sqlite3 (WAL). Back up the directory using a consistent SQLite backup or while both services are stopped. Monitor free space; optional SHORE_GUIDE_RETENTION_DAYS deletes only delivered packets older than the configured period (default 0, disabled); back up first. Pending/rejected packets and replay counters are retained. Low disk warnings are logged and shown in the dashboard. Check rejected packets using SQLite. Use a reliable power supply and UPS. The setup installer stops services during updates, so perform updates while the prototype is not in use.

## Acceptance tests before sea trials
- Start with empty fleet and simulation disabled. Disconnect serial, reconnect and verify receiver recovers.
- Send real test frames with valid coordinates, NO_FIX, sensor flags and SOS; verify missing/stored position and packet age, alert status and restart persistence.
- Stop backend briefly while receiver remains connected; restart and verify queued frames deliver once with original receipt times.
- Reboot Pi; check both services, logs, local dashboard and private phone access.
- Disconnect internet; verify local telemetry. Basemap tiles may be unavailable.
- Verify actual signed LoRa archive acknowledgement and sensor calibration separately; operator acknowledgement is distinct. The data archive is not yet a full journey playback UI. Prototype only: not certified emergency equipment.

## Test bridge logic
From repo root: `PYTHONPATH=scripts python3 -m unittest discover -s scripts/pi -p 'test_*.py'`. The unit test uses a fake HTTP response and temporary SQLite database, not radio hardware.

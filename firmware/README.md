# Shore Guide GPS firmware (ESP32 + SX127x + UART GNSS)

Reference prototype for ESP32 DevKit, SX1276/78-compatible radio and NMEA UART GNSS (e.g. NEO-M8N). Confirm the actual board pinout, supply voltage, logic levels and antenna before powering. The two sketches use the same radio parameters. RADIO_HZ=0 intentionally disables RF until you configure a frequency permitted for your actual module and jurisdiction. Verify transmit power, duty cycle, bandwidth and antenna gain for your location; 30-second reporting is a starting bench interval, not a legal determination. Do not transmit without a matching antenna.

## Wiring (reference ESP32 DevKit, 3.3 V logic)
| Peripheral | ESP32 |
|---|---|
| SX127x SCK/MISO/MOSI | 18/19/23 |
| SX127x NSS/RESET/DIO0 | 5/14/26 |
| GNSS TX/RX | 16/17 (crossed) |
| SOS switch | GPIO27 to GND |
| Ground | common GND |

Check breakout module voltage requirements separately; never apply 5 V logic to ESP32 or bare LoRa modules. GPS UART default 9600 baud. Change if required.

## Build/flash
Install PlatformIO and run from this directory:
```sh
pio run -e boat
pio run -e shore
pio run -e boat -t upload
pio run -e shore -t upload
```
Connect only the target ESP32 during upload, or specify its upload port. Set unique DEVICE_ID for each boat. Set RADIO_HZ for both builds after compliance checks. Connect shore ESP32 to the Pi USB port, configure the bridge at 115200 baud. Boat USB logs can be inspected without RF. GPS fix may require an outdoor sky view.

The boat reports GNSS position and quality and optional calibrated sensor flags. The radio protocol uses HMAC-SHA256 with a 16-byte tag and persistent boot/sequence counters. The Pi verifies and durably archives before replying with a signed ACK. ACK means archived, not operator acknowledgement or rescue. Frames are authenticated, not encrypted. SOS and suspected damage are latched until reboot, prioritized after a configurable minimum gap, and repeated with randomized report spacing. Verify duty cycle including ACK transmissions before enabling RF.

## Provisioning
Generate a unique 32-byte key for every boat locally, e.g. openssl rand -hex 32. Copy include/radio_secrets.example.h to include/radio_secrets.h and set the key; never commit this file. Set unique DEVICE_ID. On the Pi, use sudoedit /etc/shore-guide/radio-keys.json to enter a JSON object mapping device ID to its corresponding 64-character hex key. Restart the bridge. Do not reset boat NVS or Pi replay counters without controlled re-keying. Back up replay counters with the archive. Shore firmware does not need the boat keys.

Optional sensors: configure WATER_PIN and POWER_FAIL_PIN only for isolated, level-safe active-low dry-contact inputs; leave -1 when absent. ENABLE_MPU6050 uses address 0x68 on GPIO21/22, +Z upright; calibrate thresholds and orientation on the actual boat. Tilt/impact are prototype heuristics, not proof of capsizing. Power voltage telemetry is not implemented without a selected measurement circuit.

## Acceptance checks
1. No sky fix: dashboard shows NO_FIX, no invented marker.
2. Outdoors: compare actual coordinates to a reference GNSS receiver.
3. Move boat device in a controlled land test: verify new positions/trail and speed/course.
4. Block GPS: last known location, not current; stop radio: stale after 60 s.
5. Stop Pi backend while bridge stays running; restore and verify old samples do not appear freshly collected.
6. Test multiple unique IDs, radio loss and range; verify actual packet interval.

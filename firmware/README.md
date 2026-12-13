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

The boat reports actual GNSS position, fix age, speed/course where valid, satellites and HDOP. Missing GPS is explicit; last known is not presented as current. The shore firmware attaches measured radio RSSI/SNR. SOS is latched until boat reboot and repeated at the normal reporting interval; no RF acknowledgement, encryption, authentication or collision scheduling is provided yet. This is not a distress-certified radio system. Other safety sensor firmware is not included. Do not deploy for real rescue reliance before security and sea trials.

## Acceptance checks
1. No sky fix: dashboard shows NO_FIX, no invented marker.
2. Outdoors: compare actual coordinates to a reference GNSS receiver.
3. Move boat device in a controlled land test: verify new positions/trail and speed/course.
4. Block GPS: last known location, not current; stop radio: stale after 60 s.
5. Stop Pi backend while bridge stays running; restore and verify old samples do not appear freshly collected.
6. Test multiple unique IDs, radio loss and range; verify actual packet interval.

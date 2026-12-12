# SHORE GUIDE – Fishermen Rescue and Safety System

A responsive web dashboard, Raspberry Pi central monitoring server, and interactive hardware/navigation simulator for the final-year B.Tech ECE project **SHORE GUIDE – Fishermen Rescue and Safety System** (*Phase 1 Report – October 2026*).

## Academic & Project Details

- **Institution:** Department of Electronics & Communication Engineering, College of Engineering Muttathara (CAPE Kerala), affiliated with APJ Abdul Kalam Technological University (2026–2027)
- **Team Members:** Afthab S S (`CEM23EC004`), Hrithik Raj D R (`CEM23EC017`), Neha B (`CEM23EC025`), Muhammed Yasin S (`CEM23EC024`)
- **Mentors:** Project Guide: Biju P | Project Coordinator: Saji Justus | HOD: Dr. Biju Kumar R
- **Estimated Prototype Cost:** ~₹5,000 per prototype setup
- **Phase 1 Status:** Defines system architecture, firmware/navigation/alert logic, pinouts, and test protocols. Experimental sea trials and over-water RF range measurements are planned and marked to be verified.

## Repository Structure

```text
├── public/
│   ├── report-assets/          # Reference diagrams & report assets
│   └── theme-assets/           # Local typography & WebGL horizon textures
├── scripts/
│   └── pi_lora_bridge.py       # Raspberry Pi USB serial → HTTP telemetry bridge
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── alerts/         # Operator alert acknowledgement & rescue status API
│   │   │   ├── simulate/       # Live Demo Mode simulation trigger endpoint
│   │   │   ├── state/          # Raspberry Pi state snapshot endpoint
│   │   │   ├── stream/         # Server-Sent Events (SSE) real-time push stream
│   │   │   └── telemetry/      # Live LoRa telemetry ingestion endpoint
│   │   ├── globals.css
│   │   ├── layout.tsx
│   │   └── page.tsx
│   ├── components/             # Map, fleet list, modal, OLED/nav simulator, specs, overview
│   ├── data/                   # Coastline waypoints, hardware pinouts, BOM, project metadata
│   ├── lib/                    # Navigation math, packet parser, Pi state store, alarm audio
│   └── types/                  # Shared telemetry & controller TypeScript types
├── next.config.ts
├── package.json
├── postcss.config.mjs
└── tsconfig.json
```

## Running Locally / On Raspberry Pi

```bash
npm install
npm run dev
```

Open http://localhost:3000 (or `http://<raspberry-pi-ip>:3000` on the coastal LAN).

### Production Build

```bash
npm run build
npm run start
```

### Connecting a Physical Shore ESP32 Receiver (Raspberry Pi)

```bash
pip install pyserial requests
python3 scripts/pi_lora_bridge.py --port /dev/ttyUSB0 --baud 115200 --url http://localhost:3000/api/telemetry
```

## Hardware Summary

### Wearable Fisherman Unit (`ESP32 DevKit V1`)
- **NEO-6M GPS (`UART2`):** `TXD → GPIO16 / RX2`, `RXD → GPIO17 / TX2`
- **Shared `I2C` (`SDA = GPIO21`, `SCL = GPIO22`):** `QMC5883L` compass (`0x0D`), `MPU6050` IMU (`0x68`), `0.96"` OLED (`0x3C`)
- **SX1278 LoRa (`3.3V ONLY` — never `5V`):** `SCK = GPIO18`, `MISO = GPIO19`, `MOSI = GPIO23`, `SS = GPIO5`, `RST = GPIO4`, `DIO0 = GPIO27`
- **User I/O & Indicators:** SOS Button `GPIO32` to `GND`, Buzzer `GPIO26` (corrected from input-only `GPIO36`), LED `GPIO25`
- **Power Stage:** `3.7V` Li-ion cell + `TP4056` + `MT3608` boost converter (verify `5.0V` before connecting ESP32)

### Shore Station & Raspberry Pi Controller
- **SX1278 LoRa Receiver** (`3.3V ONLY`) + external antenna → **ESP32 DevKit V1** (`GPIO25` LED, `GPIO26` Buzzer) → **Raspberry Pi** USB serial (`/dev/ttyUSB0` @ `115200` baud) running the central Next.js dashboard & SSE telemetry server.

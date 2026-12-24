# TapTrust ESP32 Reader Firmware

> **Status:** Firmware source, BLE GATT protocol, and native unit tests are complete. **Firmware was not compiled in this environment** because PlatformIO (`pio`) is not installed locally. See CI job `firmware` and `docs/TODO_FOR_HUMAN.md` to build and flash.

## Bill of Materials (BOM)
| Part | Qty | Notes |
|---|---|---|
| ESP32 DevKit v1 (`esp32dev`) | 1 | Wi-Fi + BLE 4.2/5.0 |
| 5V Single-Channel Relay Module | 1 | Optocoupled, active-HIGH trigger |
| Green/Red Status LED + 220Ω resistor | 1 | Door unlock indicator |
| Piezo Buzzer (optional) | 1 | Grant/deny chime |
| Tactile Push Button (optional) | 1 | Uses GPIO0 BOOT button to end metered session |
| ACS712 / SCT-013 Current Sensor (optional) | 1 | ADC on GPIO34 for EV charger metering |
| Breadboard + Jumper Wires | 1 set | Prototype assembly |

## Wiring Diagram (ASCII)

```
                    +-----------------------+
                    |     ESP32 DevKit      |
                    |                       |
   Relay IN  <------+ GPIO26         GPIO2  +------> Status LED (via 220Ω) -> GND
   Buzzer +  <------+ GPIO27         GPIO0  +------> End-Session Button -> GND
   Sensor    >------+ GPIO34 (ADC)   5V/VIN +------> Relay VCC
                    |                GND    +------> Relay GND / Buzzer -
                    +-----------------------+
```

## Safety Note
> **DEMO SAFETY:** Drive a **low-voltage load (LED, 5V/12V solenoid lock, or USB lamp)** for hackathon demos. Do **not** wire AC mains voltage to a breadboard relay module without proper enclosure, isolation, and a qualified electrician.

## BLE GATT Profile
- Service UUID: `7a1c0001-5b7e-4d2a-9c1e-0a7a57c0de01`
- `CHALLENGE` (`7a1c0002-...`): READ, NOTIFY — signed `ttch1` challenge
- `PASS` (`7a1c0003-...`): WRITE — chunked `ttp1` pass `[seq:1][flags:1 (0x01 first, 0x02 last)][payload <= MTU-5]`
- `RESULT` (`7a1c0004-...`): NOTIFY — `{ "ok": true|false, "reason": "OK|ERR_..." }`

## Build, Test & Flash
```bash
pip install platformio
cd firmware/taptrust-reader

# Native verification logic tests
pio test -e native

# Compile and flash to ESP32
pio run -t upload
pio device monitor -b 115200
```

## Provisioning Over Serial
Once booted, open the serial monitor at 115200 baud and send:
```
provision <WIFI_SSID> <WIFI_PASS> <SERVER_URL> <PAIRING_CODE>
```
Example:
```
provision HostelWiFi secret123 https://taptrust.vercel.app GATEA001
```

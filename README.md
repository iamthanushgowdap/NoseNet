<div align="center">

<img src="public/icon-192.png" alt="NoseNet Logo" width="84" />

# NoseNet

### Non-Destructive IoT Cake Freshness & Spoilage Screening Platform

**An embedded Bosch BME688 + ESP32 electronic nose paired over W3C Web Bluetooth Low Energy with a reactive Next.js diagnostic dashboard.**

[![Next.js](https://img.shields.io/badge/Next.js-16.4.3-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19.3-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-0F172A?style=for-the-badge&logo=tailwindcss&logoColor=38BDF8)](https://tailwindcss.com/)
[![Web Bluetooth](https://img.shields.io/badge/Web_Bluetooth-BLE_4.2_GATT-0082FC?style=for-the-badge&logo=bluetooth&logoColor=white)](https://webbluetoothcg.github.io/web-bluetooth/)
[![Vitest](https://img.shields.io/badge/Vitest-35%2F35_Passed-10B981?style=for-the-badge&logo=vitest&logoColor=white)](https://vitest.dev/)
[![Published](https://img.shields.io/badge/IJSART-Vol_12_Issue_12_(Dec_2026)-07518A?style=for-the-badge)](https://ijsart.com/nosenet-iot-based-cake-freshness-and-detection-device-106159)

[Overview](#-overview) · [System Architecture](#-system-architecture) · [Physics & Math](#-chemisorption-physics--signal-pipeline) · [4-Tier Matrix](#-4-tier-freshness-classification-matrix) · [7-Day Validation](#-7-day-empirical-validation-n--53) · [Hardware & BOM](#%EF%B8%8F-hardware-architecture--prototype-bom) · [Quick Start](#-quick-start) · [Published Paper](#-published-research--citation)

</div>

---

> [!NOTE]
> **Published Research Paper (Dec 2026):** *NoseNet - IoT-Based Cake Freshness and Detection Device*, published in **IJSART Vol. 12, Issue 12** (`Paper ID: IJSARTV12I12106159`, `ISSN [ONLINE]: 2395-1052`).
> Read online: [Live Article Page](https://ijsart.com/nosenet-iot-based-cake-freshness-and-detection-device-106159) · [Official Paper PDF](https://ijsart.com/public/storage/paper/pdf/IJSARTV12I12106159.pdf)

---

## 📌 Overview

Static best-before dates stamped on bakery boxes ignore real storage stressors—a dairy cream pastry left on a warm counter degrades far faster than a plain sponge cake kept refrigerated. Standard verification via total viable bacterial plate counts (`CFU/g`) or headspace gas chromatography-mass spectrometry (`GC-MS`) destroys the specimen and requires 24 to 72 hours per batch.

**NoseNet** provides rapid, non-destructive cake headspace screening for **INR 2,580** in prototype parts:

- **Zero Sample Contamination:** A food-grade `650 mL` airtight polypropylene jar with an inverted `48 mm` ABS mounting dome suspends a **Bosch BME688** MOX gas sensor `45 mm` above the specimen—analyzing VOC diffusion purely through the headspace.
- **Native Browser Telemetry:** An **ESP32-WROOM-32** streams gas resistance (`kΩ`), chamber temperature (`°C`), relative humidity (`% RH`), and barometric pressure (`hPa`) every **2.5 s** over the BLE Nordic UART Service directly into **Chrome / Edge** via the **W3C Web Bluetooth API**—no mobile app installation needed.
- **Physics-Backed Scoring:** Combines a **5 s thermal burn-off calibration (`320 °C`)**, **5-point Simple Moving Average (`SMA₅`)**, **environmental drift compensation (`R_comp`)**, and dimensionless baseline shift (`ΔR / R₀`) to grade cakes into four operational retail tiers.

---

## 🧭 System Architecture

```mermaid
flowchart LR
    A["Sealed 650 mL Headspace Chamber\n(45 mm Sensor Standoff)"] --> B["ESP32 + SmartElex BME688\nI2C 0x76 @ 400 kHz | 320°C / 150 ms"]
    B -->|"5s Pre-Heat + 2.5s Cycle\nBLE GATT Nordic UART"| C["Next.js Web Dashboard\nW3C Web Bluetooth Telemetry"]
    C --> D["Signal Conditioning\nSMA₅ + ΔAH / ΔT / P Compensation"]
    D --> E["Normalized Shift ΔR / R₀\nAnchors: −5% / −15% / −35%"]
    E --> F["Diagnostic Output\n4-Tier Verdict + Freshness Index %"]
    F --> G["Persistence & Export\nSVG Curve, Recent Tests & CSV Ledger"]
```

### End-to-End Execution Flow
1. **Specimen Profile Binding:** Select one of four calibrated storage profiles—`Normal Cake` (`Sponge Base`) or `Pastry Cake` (`Cream Filled`), under `Refrigerated` or `Unrefrigerated (Room Temp)`.
2. **Wireless Handshake & 5 s Pre-Heat:** Connect directly over Web Bluetooth and run a 5-second `320 °C` micro-hotplate pulse to desorb residual vapors before capture.
3. **Environmental Deconvolution & Shift Scoring:** Filter jitter (`SMA₅`), isolate water-vapor and ambient thermal drift (`R_comp`), compute `ΔR / R₀`, and render a live Bézier SVG response curve.
4. **Verdict & Audit Archival:** Present the 4-tier freshness card alongside the Quantitative Freshness Index (`0–100%`), save to local/cloud test history, and inspect or export the 7-day dataset via `/api/dataset`.

---

## 🔬 Chemisorption Physics & Signal Pipeline

NoseNet operates on n-type Tin Dioxide ($\text{SnO}_2$) surface chemisorption heated to $320^\circ\text{C}$ inside the Bosch BME688 MEMS hotplate:

1. **Clean-Air Baseline Equilibrium:** Adsorbed atmospheric oxygen extracts conduction electrons from $\text{SnO}_2$ grain boundaries, widening the depletion barrier so baseline resistance $R_0$ stays high ($36\text{–}47\text{ k}\Omega$ inside the sealed jar):

   $$\text{O}_{2\text{ (gas)}} + 2e^- \longrightarrow 2\text{O}^-_{\text{(ads)}}$$

2. **Reducing VOC Spoilage Reaction:** Microbial glycolysis and lipid breakdown release reducing gases (ethanol, acetic acid, diacetyl, aldehydes, and ammonia) that inject electrons back into the sensing film per Clifford–Tuma power-law kinetics:

   $$\text{VOC} + \text{O}^-_{\text{(ads)}} \longrightarrow \text{VOC-O} + e^- \qquad \Longrightarrow \qquad \frac{R_{\text{comp}}(t)}{R_0} = \left[1 + a \cdot C_{\text{VOC}}(t)\right]^{-\beta}$$

3. **Moving-Average & Environmental Compensation:** Raw resistance ($R_{\text{gas}} = R_{\text{raw}} / 1000\text{ k}\Omega$) is smoothed with a 5-point moving average ($R_{\text{avg}}$) and decoupled from chamber absolute humidity deviation ($\Delta AH$), temperature delta ($\Delta T$), and barometric ratio ($P_0 / P$ around Bengaluru $\sim 714\text{ hPa}$):

   $$R_{\text{comp}} = R_{\text{avg}} \cdot \exp(k_H \cdot \Delta AH(T, \text{RH})) \cdot [1 + \alpha_T \cdot \Delta T] \cdot \left(\frac{P_0}{P}\right)^{\gamma}$$

4. **Normalized Resistance Shift ($S$):**

   $$S\text{ (\%)} = \left[\frac{R_{\text{comp}} - R_0}{R_0}\right] \times 100\%$$

---

## 📊 4-Tier Freshness Classification Matrix

Threshold bounds separate the BME688 electronic noise floor ($\pm 3\sigma \approx \pm 4.5\%$ around Bosch's $\sim 1.5\%$ RMS gas noise) from documented bakery staling and souring inflections:

| Verdict Tier | Resistance Shift ($S = \Delta R / R_0$) | Freshness Index | Empirical & Bakery Basis | Operational Guidance |
| :--- | :--- | :--- | :--- | :--- |
| **Fresh** | $S \ge -5.0\%$ | **90% – 100%** | Inside $\pm 3\sigma$ sensor noise floor & Day-0 clean equilibrium | Safe for normal retail display |
| **Fairly Fresh** | $-15.0\% \le S < -5.0\%$ | **70% – 89%** | Captures 24 h unrefrigerated pastry (`-8.11%`) & Day-7 cold sponge (`-11.32%`) | Same-day retail / short consumption window |
| **Stale** | $-35.0\% \le S < -15.0\%$ | **40% – 69%** | Matches Day 2–5 sensory staling & cream separation (`-16.4%` to `-28.3%`) | Secondary check / discounted use |
| **Spoiled Risk** | $S < -35.0\%$ | **< 40%** | Captures Day 3–7 sour fermentation & visible mold collapse (`-44.1%` to `-80.3%`) | Quarantine lot / Do not serve |

---

## 📈 7-Day Empirical Validation (`n = 53`)

Across **13 intervals (`0 h` to `168 h`)** pairing direct BME688 hardware captures (`CAKE_EXP_001/002/003`, `210` cycles / `420 s` Day-0 plateaus) with empirically calibrated checkpoints (`53` total dataset entries in [`src/lib/data/longitudinal-dataset.ts`](src/lib/data/longitudinal-dataset.ts)):

| Specimen Configuration | Calibrated $R_0$ | `0 h` ($R_{\text{gas}}$) | `24 h` ($\Delta R\%$) | `72 h` ($\Delta R\%$) | `168 h` ($\Delta R\%$ / Freshness Index) | Day-7 Verdict |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Normal Cake — Unrefrigerated** | `36.80 kΩ` | `36.80 kΩ` | `38.50 kΩ` (`+4.6%`) | `36.50 kΩ` (`-0.8%`) | `16.80 kΩ` (**`-54.3%`** / `21.5%`) | **Spoiled** |
| **Normal Cake — Refrigerated** | `46.80 kΩ` | `46.50 kΩ` | `47.50 kΩ` (`+1.5%`) | `44.80 kΩ` (`-4.3%`) | `41.50 kΩ` (**`-11.3%`** / `79.0%`) | **Fairly Fresh** |
| **Pastry Cake — Unrefrigerated** | `40.05 kΩ` | `40.80 kΩ` | `36.80 kΩ` (`-8.1%`) | `22.40 kΩ` (`-44.1%`) | `7.90 kΩ` (**`-80.3%`** / `3.2%`) | **Spoiled** |
| **Pastry Cake — Refrigerated** | `40.62 kΩ` | `40.20 kΩ` | `44.50 kΩ` (`+9.6%`) | `47.80 kΩ` (`+17.7%`) | `41.60 kΩ` (**`+2.4%`** / `77.4%`) | **Fairly Fresh** |

### Key Validation Metrics
- **Clean-Air Repeatability (`ROOM`):** Coefficient of variation $\text{CV} < 2.8\%$ across **20 consecutive clean-air trials**.
- **Linear Correlation:** Overall Pearson **$r = 0.8907$ ($R^2 = 0.7933$)** across all `53` records; Unrefrigerated Pastry decay tracked storage hours linearly at **$r = -0.9868$ ($R^2 = 0.9738$)** and Freshness Index at **$r = 0.9699$**.
- **Classification Concordance & Humidity Spike Proof:** Raw threshold concordance reached **`47/53` (`88.7%`)**, improving to **`48/53` (`90.6%`)** with `0` missed spoiled/mold samples after $R_{\text{comp}}$ corrected record `NN-NCU-015` (a `74.15% RH` chamber moisture surge at `15 h`).
- **Scope Note:** Because the current study uses a single comparative batch at a single `320 °C` hotplate temperature without parallel laboratory `CFU/g` plate counts or `GC-MS`, NoseNet functions as an empirical spoilage screening aid rather than a microbiological certification meter.

---

## 🛠️ Hardware Architecture & Prototype BOM

| Component | Specification | Qty | Cost (INR) |
| :--- | :--- | :---: | :---: |
| **ESP32-WROOM-32** | 30-pin Dev Board (240 MHz dual-core LX6, 520 KB SRAM, BLE 4.2) | 1 | `450.00` |
| **Bosch BME688 Module** | SmartElex MOX Gas / Temp / RH / Pressure Breakout (`I2C 0x76`) | 1 | `1,850.00` |
| **Testing Chamber** | Food-grade polypropylene cylindrical jar (`120 × 75 mm`, `650 mL`) | 1 | `85.00` |
| **Mounting Dome & Seal** | Inverted `48 mm` ABS lid sensor dome (`45 mm` sample clearance) | 1 | `60.00` |
| **4-Wire I²C Harness** | 28 AWG shielded ribbon (`SDA`, `SCL`, `3V3`, `GND`) | 1 | `40.00` |
| **Fasteners & USB Lead** | M2 stainless hardware + 5 V USB power cable | 1 set | `95.00` |
| **Total Prototype BOM** | **Complete field-ready hardware unit** | — | **`INR 2,580.00`** |

### Pin Mapping & BLE GATT Profile
| ESP32 Pin | Function / Bus | BME688 Pin | Signal Detail |
| :--- | :--- | :--- | :--- |
| **`3V3` (Pin 1)** | Regulated Power | `VCC / 3V3` | `+3.3 V` DC supply for logic & MOX heater |
| **`GND` (Pin 2)** | Common Ground | `GND` | `0 V` return reference |
| **`GPIO 21` (Pin 23)** | I²C Data | `SDA` | Bidirectional serial data (`400 kHz` fast mode) |
| **`GPIO 22` (Pin 26)** | I²C Clock | `SCL` | Master clock line |
| **`GPIO 2` (Pin 24)** | Status Indicator | — | Onboard LED flashing on each `2.5 s` packet |
| `SDO` Jumper | Address Select | `GND` | Locks 7-bit I²C address to `0x76` |

- **BLE Nordic UART Service UUID:** `6E400001-B5A3-F393-E0A9-E50E24DCCA9E`
- **Notify Characteristic UUID:** `6E400003-B5A3-F393-E0A9-E50E24DCCA9E` (`{"r":...,"t":...,"h":...,"p":...}` every `2.5 s`)

<details>
<summary><b>📄 View ESP32 Arduino C++ Firmware Loop</b></summary>

```cpp
#include <Wire.h>
#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLE2902.h>
#include <bme68xLibrary.h>

#define SDA_PIN 21
#define SCL_PIN 22
#define SERVICE_UUID        "6E400001-B5A3-F393-E0A9-E50E24DCCA9E"
#define CHARACTERISTIC_UUID "6E400003-B5A3-F393-E0A9-E50E24DCCA9E"

Bme68x bme;
BLECharacteristic* pTxCharacteristic = nullptr;
bool deviceConnected = false, isTestActive = false;

void setup() {
  Wire.begin(SDA_PIN, SCL_PIN, 400000);
  bme.begin(0x76, Wire);
  bme.setHeaterProf(320, 150); // 320 °C micro-hotplate, 150 ms duration
  BLEDevice::init("NoseNet-ESP32");
  BLEServer* pServer = BLEDevice::createServer();
  BLEService* pService = pServer->createService(SERVICE_UUID);
  pTxCharacteristic = pService->createCharacteristic(
    CHARACTERISTIC_UUID, BLECharacteristic::PROPERTY_NOTIFY
  );
  pTxCharacteristic->addDescriptor(new BLE2902());
  pService->start();
  pServer->getAdvertising()->start();
}

void loop() {
  if (deviceConnected && isTestActive) {
    bme68xData data;
    bme.setOpMode(BME68X_FORCED_MODE);
    delay(160);
    if (bme.fetchData()) {
      bme.getData(data);
      char payload[128];
      snprintf(payload, sizeof(payload),
        "{\"r\":%.2f,\"t\":%.1f,\"h\":%.0f,\"p\":%.0f}",
        data.gas_resistance / 1000.0, data.temperature, data.humidity, data.pressure / 100.0);
      pTxCharacteristic->setValue(payload);
      pTxCharacteristic->notify();
    }
    delay(2500);
  }
}
```

</details>

---

## 💻 Web Application & UI Stack

- **Design System:** High-contrast **Warm Creme (`#FFF0D5`) + Deep Blue (`#07518A`) + Electric Yellow (`#F5E500`)** palette with dark-mode toggle (`ThemeToggle`), responsive bento cards, and Vercel Geist typography.
- **Interactive Visualization:** Smooth SVG Bézier VOC curve scrubber with pointer crosshair (`SensorResponseSparkline` & `ArchitecturalOutputBento`).
- **Validation & Persistence:** Runtime schema validation with **Zod (`v4`)**, local persistence normalization, **Supabase PostgreSQL** test logs, **`RecentTestsLog`**, and CSV export via `/api/dataset`.
- **Automated Verification:** **9 Vitest test files (`35/35` unit & React Testing Library component tests passing)**.

---

## 📁 Repository Structure

```text
NoseNet/
├── public/                        # App icons (SVG, PNG, multi-res ICO)
└── src/
    ├── app/                       # Next.js 16 App Router pages & REST API routes
    │   ├── page.tsx               # Primary live telemetry & diagnostic dashboard
    │   ├── api/dataset/           # 7-day empirical CSV/JSON dataset endpoint
    │   ├── experiments/, samples/ # Experiment, sample, run-test, history & export views
    │   └── layout.tsx, globals.css# Geist typography & Warm Creme / Deep Blue theme
    ├── components/                # Auth gate, charts, bento result view, dialogs & UI primitives
    ├── lib/
    │   ├── data/                  # 53-record longitudinal-dataset.ts
    │   ├── schemas/               # Zod validation schemas (sensor, CSV, experiment, test-run)
    │   ├── server/ & supabase/    # Live test store & PostgreSQL client integration
    │   └── wireless/              # W3C Web Bluetooth GATT manager (esp32-wireless.ts)
    ├── services/                  # CSV export, backup/restore, sensor & report services
    └── test/                      # 9 Vitest suites (35 passing tests)
```

---

## 🚀 Quick Start

### Prerequisites
- **Node.js `18+`** (`npm`)
- **Google Chrome** or **Microsoft Edge** *(Web Bluetooth requires a Chromium browser over `localhost` or `HTTPS`)*
- **ESP32-WROOM-32 + SmartElex BME688** flashed with the BLE NUS firmware

### Installation & Commands
```bash
git clone https://github.com/iamthanushgowdap/NoseNet.git
cd NoseNet
npm install

npm run dev     # Start local dashboard at http://localhost:3000
npm test        # Run all 9 Vitest suites (35/35 tests)
npm run build   # Production build verification
```

---

## 👥 Authors & Academic Credits

| Role | Name | Affiliation |
| :--- | :--- | :--- |
| **Project Lead & Developer** | **Thanush Gowda P** (`1AP23IS056`) | Dept. of ISE, A.P.S. College of Engineering, Bengaluru |
| **Project Co-Author** | **Dhanush Gowda H P** (`1AP23IS017`) | Dept. of ISE, A.P.S. College of Engineering, Bengaluru |
| **Project Co-Author** | **T Mythri** (`1AP23IS054`) | Dept. of ISE, A.P.S. College of Engineering, Bengaluru |
| **Project Co-Author** | **Tanushree K S** (`1AP23IS055`) | Dept. of ISE, A.P.S. College of Engineering, Bengaluru |
| **Project Guide** | **Prof. Lohit J K** | Assistant Professor, Dept. of ISE, APSCE |
| **Coordinator & HOD** | **Dr. Mithun B N** | Professor & Head, Dept. of ISE, APSCE |
| **Principal** | **Dr. D. G. Anand** | Principal, A.P.S. College of Engineering, Bengaluru |

*Visvesvaraya Technological University (VTU), Belagavi · Academic Year 2026–2027*

---

## 📄 Published Research & Citation

```bibtex
@article{ijsart_106159,
  title   = {NoseNet - IoT-Based Cake Freshness And Detection Device},
  author  = {Thanush Gowda P and Lohit J K and Dhanush Gowda H P and T Mythri and Tanushree K S},
  journal = {International Journal for Science and Advance Research In Technology (IJSART)},
  volume  = {12},
  number  = {12},
  pages   = {106159},
  month   = dec,
  year    = {2026},
  issn    = {2395-1052},
  url     = {https://ijsart.com/nosenet-iot-based-cake-freshness-and-detection-device-106159}
}
```

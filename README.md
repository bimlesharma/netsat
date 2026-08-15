# Netsat 🛰️

Netsat is a self-hosted, real-time home network monitoring and telemetry dashboard. It helps you keep track of your network's health, discover connected devices, monitor internet speed, and track DNS traffic in one unified interface.

![Netsat Dashboard](https://github.com/user-attachments/assets/placeholder) <!-- Add screenshot here -->

## Features

- **Real-time Ping Monitor**: Continuous ICMP polling of your routers and access points with latency charting.
- **Outage Detection**: Automatic tracking and logging of UP/DOWN transitions with exact timestamps.
- **Device Discovery**: ARP scanning and DHCP scraping to automatically discover devices on your LAN.
- **Scheduled Speed Tests**: Built-in Ookla Speedtest CLI integration to monitor bandwidth trends over time.
- **DNS Traffic Logs**: Deep integration with AdGuard Home to sync and filter DNS query logs.
- **Network Topology**: Visual graph of how your devices are connected (if supported by your router).
- **Discord Alerts**: Optional webhook integration to notify you of outages, speed drops, or new devices.

## Getting Started

The recommended way to run Netsat is via Docker Compose.

### Prerequisites

- Docker and Docker Compose
- A host machine connected to the subnet you want to monitor (e.g. `192.168.0.x`)

### Installation

1. **Clone the repository:**
   ```bash
   git clone https://github.com/yourusername/netsat.git
   cd netsat
   ```

2. **Configure Environment:**
   Copy the example environment file and adjust if necessary.
   ```bash
   cp .env.example .env
   ```
   *(Note: You can leave the defaults in `.env` for the initial run, and configure everything else via the UI later).*

3. **Start the stack:**
   ```bash
   docker compose up -d
   ```

4. **Complete Setup:**
   Open [http://localhost:3000](http://localhost:3000) in your browser. Since it's your first run, you'll be greeted by the Setup Wizard.
   - Enter your subnet (e.g., `192.168.0`).
   - Add the routers or access points you want to monitor (e.g., `192.168.0.1`).
   - (Optional) Configure AdGuard Home and Discord alerts.

## AdGuard Home (Optional)

Netsat includes AdGuard Home in its `docker-compose.yml` by default. It runs on ports `53`, `80`, `443`, and its admin UI is exposed on port `3002`.

If you already have a DNS server (like Pi-hole or an existing AdGuard instance), you can remove the `adguardhome` service from `docker-compose.yml` before starting the stack, or use Docker profiles if configured.

## Architecture

- **Frontend/Backend**: Next.js (App Router), React, Tailwind CSS
- **Database**: ClickHouse (optimized for time-series telemetry)
- **Worker**: Node.js background process for cron jobs (pings, speedtests, ARP scans)
- **Networking Tools**: `arp-scan`, `ping`, Ookla `speedtest` CLI

## License

MIT

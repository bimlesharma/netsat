# Netsat 🛰️

Netsat is a powerful, self-hosted home network monitoring and telemetry dashboard. It acts as the mission control for your home LAN, providing real-time uptime tracking, device discovery, scheduled bandwidth testing, and DNS traffic analytics via a sleek, modern UI.

![Netsat Dashboard](https://github.com/user-attachments/assets/placeholder) <!-- Add a screenshot of the dashboard here -->

---

## ✨ Features

- **Real-time Ping Monitor**: Continuously polls your target routers and access points (ICMP) and graphs latency dynamically.
- **Outage Detection**: Automatic tracking and logging of UP/DOWN transitions with exact timestamps.
- **Automated Device Discovery**: Uses ARP scanning and DHCP table scraping to automatically discover devices on your LAN and map your topology.
- **Scheduled Speed Tests**: Built-in Ookla Speedtest CLI integration to monitor download/upload trends over time.
- **DNS Traffic Logs**: Deep integration with AdGuard Home to sync and filter DNS query logs securely.
- **Discord Alerts**: Optional webhook integration to notify you instantly of network outages, severe speed drops, or unrecognized devices joining your network.
- **Onboarding Wizard**: Frictionless UI-driven setup wizard that automatically discovers your subnet on the first run. No config file editing is required to add routers!

---

## 🏗️ Architecture

Netsat is built with a modern, high-performance stack tailored for rapid time-series data handling:

- **Frontend/Backend APIs**: Next.js 16 (App Router), React 19, Tailwind CSS v4, and Recharts.
- **Database**: ClickHouse — optimized heavily for time-series telemetry and lightning-fast analytical queries.
- **Background Worker**: A standalone Node.js process that handles asynchronous cron jobs (pings, speedtests, ARP scans) inside the internal Docker bridge network.
- **Core Networking Tools**: Native integrations with `arp-scan`, `ping`, and the Ookla `speedtest` CLI.

---

## 🚀 Getting Started

The recommended and easiest way to run Netsat is via Docker Compose.

### Prerequisites

- Docker and Docker Compose installed.
- A host machine connected to the subnet you want to monitor (e.g., `192.168.0.x`).
- Port `31420` (Netsat Dashboard) and Port `53` (DNS) available on the host machine.

### Installation

1. **Clone the repository:**
   ```bash
   git clone https://github.com/yourusername/netsat.git
   cd netsat
   ```

2. **Configure Environment:**
   Copy the example environment file. The default values are perfectly fine for an initial run.
   ```bash
   cp .env.example .env
   ```

3. **Start the application:**
   ```bash
   docker compose up -d
   ```

4. **Run the Setup Wizard:**
   Open [http://localhost:31420](http://localhost:31420) in your web browser. 
   
   Because this is your first time starting Netsat, you will be automatically redirected to the **Setup Wizard**. The wizard will guide you through:
   - Defining your subnet prefix (e.g., `192.168.0`).
   - Adding your gateway router and secondary access points to the monitor list.
   - Configuring optional integrations like Discord webhooks and AdGuard credentials.

Once finished, the background worker will instantly begin pinging your targets and mapping your network!

---

## 🛡️ AdGuard Home Integration

Netsat includes AdGuard Home bundled in its `docker-compose.yml` to provide DNS traffic analytics and query logs.

**⚠️ CRITICAL REQUIREMENT:** For the DNS server to function, port `53` (TCP/UDP) MUST be available on your host machine. If you are already running another DNS service (like `systemd-resolved` or `dnsmasq`) bound to `0.0.0.0:53`, the container will fail to start.

Netsat uses an internal Docker bridge network for enhanced security and minimal host exposure. If you already use your own standalone AdGuard Home instance elsewhere, you can link it by providing the correct `ADGUARD_URL` in the environment variables and configuring it via the Settings UI.

---

## 🛠️ Configuration & Environment Variables

While almost all configuration happens dynamically inside the Web UI Settings panel, a few core backend parameters remain in `.env`:

| Variable | Default | Description |
|----------|---------|-------------|
| `CLICKHOUSE_HOST` | `http://clickhouse:8123` | Internal Docker hostname for the database. |
| `CLICKHOUSE_USER` | `netsat` | Database user. |
| `CLICKHOUSE_PASSWORD`| `netsat123` | Database password. |
| `ADGUARD_URL` | `http://adguardhome:80` | Internal URL for AdGuard Home API access. |
| `TZ` | *(System Local)* | Optional timezone override for logs (e.g., `America/New_York`). |

---

## 👨‍💻 Development & Testing

If you want to contribute or modify the codebase, you can run the development server locally. 

### Start the dependencies
Spin up the ClickHouse database and background worker:
```bash
docker compose up clickhouse worker -d
```

### Start the Next.js Dev Server
```bash
npm install
npm run dev
```

### Running Automated Tests
Netsat uses **Playwright** for End-to-End testing. The test suite automatically truncates the database and rapidly runs through the First-time Setup Wizard, verifying UI rendering and state management across all pages.

```bash
# Clear the test database
curl -X POST -u netsat:netsat123 "http://localhost:8123/" -d 'TRUNCATE TABLE routers'

# Run the test suite
npx playwright test

# Or run with a visible browser
npx playwright test --headed
```

---

## 📝 License

This project is licensed under the MIT License.

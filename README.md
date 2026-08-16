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

Two commands. That's it.

```bash
curl -fsSL https://raw.githubusercontent.com/bimlesharma/netsat/main/docker-compose.prod.yml -o docker-compose.yml && touch .env
docker compose up -d
```

Then open **[http://localhost:31420](http://localhost:31420)** — the setup wizard will guide you through everything.

> **Don't have `curl`?** Just create a `docker-compose.yml` manually — see the full file below.

### Prerequisites

- **Docker** and **Docker Compose** installed on the machine you want to monitor.
- Port `31420` open for the dashboard. Port `53` open if you want AdGuard DNS.
- The machine should be connected to your home/office network (wired or Wi-Fi).

### What happens automatically

| What | How |
|------|-----|
| Your device's LAN IP | Detected automatically during the setup wizard — no config needed |
| Device discovery | ARP scanning + DHCP scraping every 2 minutes |
| Speed tests | Scheduled every 2 hours via Ookla Speedtest CLI |
| DNS logs | Synced from AdGuard Home if configured |

### Full `docker-compose.yml` (if you prefer manual setup)

```yaml
services:
  web:
    image: bimlesharma/netsat:latest
    ports:
      - "31420:3000"
    env_file:
      - .env
    environment:
      - NODE_ENV=production
      - CLICKHOUSE_HOST=http://clickhouse:8123
    depends_on:
      - clickhouse
    restart: unless-stopped
    networks:
      - netsat-network

  worker:
    image: bimlesharma/netsat:latest
    env_file:
      - .env
    environment:
      - NODE_ENV=production
      - CLICKHOUSE_HOST=http://clickhouse:8123
      - ADGUARD_URL=http://adguardhome:80
      - NODE_TLS_REJECT_UNAUTHORIZED=0
    depends_on:
      - clickhouse
    restart: unless-stopped
    user: root
    cap_add:
      - NET_RAW
    command: sh -c "sh /app/scripts/detect-host-ip.sh && node dist/worker/index.js"
    networks:
      - netsat-network

  clickhouse:
    image: clickhouse/clickhouse-server:latest
    restart: unless-stopped
    environment:
      - CLICKHOUSE_USER=${CLICKHOUSE_USER:-netsat}
      - CLICKHOUSE_PASSWORD=${CLICKHOUSE_PASSWORD:-netsat123}
      - CLICKHOUSE_DB=${CLICKHOUSE_DB:-default}
    volumes:
      - clickhouse-data:/var/lib/clickhouse
    ulimits:
      nofile:
        soft: 262144
        hard: 262144
    networks:
      - netsat-network

  adguardhome:
    image: bimlesharma/netsat-adguard:latest
    container_name: adguardhome
    restart: unless-stopped
    volumes:
      - adguard-work:/opt/adguardhome/work
      - adguard-conf:/opt/adguardhome/conf
    ports:
      - "53:53/tcp"
      - "53:53/udp"
    networks:
      - netsat-network

volumes:
  clickhouse-data:
  adguard-work:
  adguard-conf:

networks:
  netsat-network:
    driver: bridge
```

### Setup Wizard

On first launch you'll be redirected to the **Setup Wizard** automatically. It will:
- Let you create an admin username and password
- Detect your network subnet (e.g. `192.168.0`)
- Add your router(s) to monitor
- Configure optional integrations (Discord alerts, AdGuard)

Once finished, monitoring starts immediately.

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

If you want to contribute or modify the codebase, the entire development environment is containerized. The `docker-compose.yml` file in this repository is designed specifically for development—it mounts your local source code into the containers and runs `npm run dev` with hot-reloading.

### Start the Development Environment
```bash
docker compose up -d
```
Your changes to the Next.js frontend or backend APIs will hot-reload automatically at `http://localhost:31420`.

### Running Automated Tests
Netsat uses **Playwright** for End-to-End testing. Since the database is on an internal Docker network, you must execute the database truncation command from *inside* a container.

```bash
# Clear the test database (run from inside the web container)
docker compose exec web curl -X POST -u netsat:netsat123 "http://clickhouse:8123/" -d 'TRUNCATE TABLE routers'

# Run the test suite on your host machine
npx playwright test

# Or run with a visible browser
npx playwright test --headed
```

---

## 📝 License

This project is licensed under the MIT License.

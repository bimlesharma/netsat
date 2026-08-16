# Netsat 🛰️

Netsat is a powerful, self-hosted home network monitoring and telemetry dashboard. It acts as the mission control for your home LAN, providing real-time uptime tracking, device discovery, scheduled bandwidth testing, and DNS traffic analytics via a sleek, modern UI.

---

## ✨ Key Features

- **Real-time Ping Monitor**: Continuously polls target routers and access points (ICMP) and graphs latency dynamically.
- **Outage Detection**: Automatic tracking and logging of UP/DOWN state transitions with precise timestamps.
- **Automated Device Discovery**: Combines ARP scanning and DHCP table scraping to automatically discover LAN devices and map network topology.
- **Scheduled Speed Tests**: Integrated Ookla Speedtest CLI to track download, upload, and ping trends over time.
- **DNS Traffic Analytics**: Deep integration with AdGuard Home to sync and filter DNS query logs securely.
- **Discord Alerts**: Optional webhook integration for real-time notifications on network outages, speed drops, or new devices joining your network.
- **Zero-Config Onboarding Wizard**: Guided first-run wizard that auto-detects your subnet and router settings with no manual config file editing required.

---

## 🏗️ Architecture & Tech Stack

Netsat is built with a high-performance stack tailored for rapid time-series data handling:

```mermaid
flowchart TB
    subgraph External["External Services & Clients"]
        Browser["User Browser"]
        LAN["LAN Routers & Devices"]
        Discord["Discord Webhook API"]
        UpstreamDNS["Quad9 DoH Server"]
        SpeedServers["Ookla Speedtest CDN"]
    end

    subgraph DockerNet["Netsat Docker Environment (netsat-network)"]
        subgraph WebService["Web Service (Next.js 16)"]
            Dashboard["Web UI / Dashboard (:31420)"]
            APIRoutes["Next.js API Routes"]
            Dashboard --- APIRoutes
        end

        subgraph WorkerService["Background Worker (Node.js)"]
            CronJobs["Cron Scheduler"]
            PingPoller["ICMP Ping Poller"]
            NetScanner["ARP Scanner & DHCP Scraper"]
            SpeedTester["Ookla Speedtest CLI"]
            DnsSync["AdGuard DNS Sync Worker"]
            AlertService["Discord Alert Service"]

            CronJobs --> PingPoller
            CronJobs --> NetScanner
            CronJobs --> SpeedTester
            CronJobs --> DnsSync
            CronJobs --> AlertService
        end

        subgraph AdGuardService["AdGuard Home DNS"]
            DnsEngine["DNS Server Engine (:53)"]
            AdGuardAPI["AdGuard HTTP API (:80 / :31421)"]
            AdGuardConf[("Config & Work Storage")]
            DnsEngine --- AdGuardAPI
            AdGuardAPI --- AdGuardConf
        end

        subgraph DBService["ClickHouse Database"]
            CHServer["ClickHouse Server (:8123)"]
            CHVolume[("clickhouse-data Volume")]
            CHServer --- CHVolume
        end
    end

    %% External Interactions
    Browser -->|"HTTP (:31420)"| Dashboard
    Browser -->|"HTTP (:31421)"| AdGuardAPI
    LAN -->|"DNS Queries (:53 UDP/TCP)"| DnsEngine
    DnsEngine -->|"Encrypted DoH (:443)"| UpstreamDNS
    SpeedTester -->|"Bandwidth Test"| SpeedServers
    AlertService -->|"Alert Notifications"| Discord
    PingPoller -->|"ICMP Ping"| LAN
    NetScanner -->|"ARP Scan"| LAN

    %% Internal Communications
    APIRoutes -->|"SQL Queries"| CHServer
    APIRoutes -->|"Status & Stats"| AdGuardAPI
    PingPoller -->|"Insert Telemetry"| CHServer
    NetScanner -->|"Insert Devices"| CHServer
    SpeedTester -->|"Insert Speed Records"| CHServer
    DnsSync -->|"Fetch Query Logs"| AdGuardAPI
    DnsSync -->|"Insert DNS Logs"| CHServer
    AlertService -->|"Read Thresholds & State"| CHServer
```

- **Frontend & APIs**: Next.js 16 (App Router), React 19, Tailwind CSS v4, and Recharts.
- **Database**: ClickHouse — optimized for high-throughput time-series telemetry and analytical queries.
- **Background Worker**: Standalone Node.js process executing scheduled jobs (pings, speedtests, ARP scans) inside the internal Docker network.
- **Core Networking Tools**: Integrations with `arp-scan`, `ping`, and the Ookla `speedtest` CLI.
- **DNS & Ad Blocking**: Embedded AdGuard Home instance with Quad9 DoH upstream resolution.

---

## 🚀 Quick Start (Production)

Deploy Netsat with a single command:

```bash
curl -fsSL https://raw.githubusercontent.com/bimlesharma/netsat/main/docker-compose.prod.yml -o docker-compose.yml
docker compose up -d
```

Once running, open **[http://localhost:31420](http://localhost:31420)** in your web browser. The setup wizard will guide you through the initial configuration.

---

## 🔌 Port Mapping & Service Endpoints

| Port | Protocol | Service | Description | Default Credentials |
|:---|:---|:---|:---|:---|
| **`31420`** | TCP | **Netsat Dashboard** | Web UI & Setup Wizard | Configured in Setup Wizard |
| **`31421`** | TCP | **AdGuard Home UI** | AdGuard Control Panel | `admin` / `admin1089` |
| **`53`** | TCP / UDP | **AdGuard DNS** | DNS & Ad-Blocking Server | — |

---

## 📋 Prerequisites

- **Docker Engine** (v24.0+) & **Docker Compose** (v2.20+).
- Connected to your local network (LAN / Wi-Fi).
- Ports **53** (TCP/UDP), **31420** (TCP), and **31421** (TCP) free on the host.

### ⚠️ Resolving Port 53 Conflicts (Ubuntu / Debian `systemd-resolved`)

If port 53 is already in use by Ubuntu's `systemd-resolved` stub listener, disable the stub listener so AdGuard can bind to port 53:

```bash
# 1. Disable the systemd-resolved DNS stub listener
sudo mkdir -p /etc/systemd/resolved.conf.d/
echo -e "[Resolve]\nDNSStubListener=no" | sudo tee /etc/systemd/resolved.conf.d/disable-stub.conf

# 2. Link /etc/resolv.conf to the resolved upstream configuration
sudo ln -sf /run/systemd/resolve/resolv.conf /etc/resolv.conf

# 3. Restart systemd-resolved
sudo systemctl restart systemd-resolved
```

---

## 📦 Production `docker-compose.yml`

If you prefer to configure the production compose file manually:

```yaml
services:
  clickhouse:
    image: clickhouse/clickhouse-server:latest
    restart: unless-stopped
    environment:
      - CLICKHOUSE_USER=netsat
      - CLICKHOUSE_PASSWORD=netsat123
      - CLICKHOUSE_DB=default
    volumes:
      - clickhouse-data:/var/lib/clickhouse
    ulimits:
      nofile:
        soft: 262144
        hard: 262144
    networks:
      - netsat-network

  web:
    image: bimlesharma/netsat:latest
    ports:
      - "31420:3000"
    environment:
      - NODE_ENV=production
      - CLICKHOUSE_HOST=http://clickhouse:8123
      - CLICKHOUSE_USER=netsat
      - CLICKHOUSE_PASSWORD=netsat123
      - CLICKHOUSE_DB=default
    depends_on:
      - clickhouse
    restart: unless-stopped
    networks:
      - netsat-network

  worker:
    image: bimlesharma/netsat:latest
    environment:
      - NODE_ENV=production
      - CLICKHOUSE_HOST=http://clickhouse:8123
      - CLICKHOUSE_USER=netsat
      - CLICKHOUSE_PASSWORD=netsat123
      - CLICKHOUSE_DB=default
      - ADGUARD_URL=http://adguardhome:80
      - NODE_TLS_REJECT_UNAUTHORIZED=0
    depends_on:
      - clickhouse
    restart: unless-stopped
    user: root
    cap_add:
      - NET_RAW
    command: node dist/worker/index.js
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
      - "31421:80"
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

---

## 🛡️ Router & DNS Configuration

To route network traffic through Netsat's ad-blocking DNS:

1. Open your router's admin interface (e.g. `http://192.168.0.1` or `http://192.168.1.1`).
2. Navigate to **LAN / DHCP Server Settings**.
3. Set **Primary DNS Server** to your Netsat host machine's LAN IP (detected during the setup wizard).
4. *(Optional)* Set **Secondary DNS Server** to `1.1.1.1` or leave it empty.
5. Save settings and reconnect your devices (or reboot the router).

---

## 🛠️ Configuration & Persistence

All configuration data (credentials, monitored router targets, speed thresholds, Discord webhook URLs, and AdGuard credentials) is stored persistently in **ClickHouse**.

No `.env` file management is required. Settings can be updated dynamically anytime via the **Web UI Settings Panel** (`/settings`).

---

## 👨‍💻 Local Development & Testing

The repository contains a containerized development environment with live hot-reloading.

### 1. Start Development Stack

```bash
# Clone the repository
git clone https://github.com/bimlesharma/netsat.git
cd netsat

# Start all services with hot reload
docker compose up -d
```

- Web Dashboard: **[http://localhost:31420](http://localhost:31420)** (auto-reloads on source edits)
- AdGuard UI: **[http://localhost:31421](http://localhost:31421)**

> **Note on Permissions**: The development `docker-compose.yml` runs AdGuard Home under `user: "${UID:-1000}:${GID:-1000}"` with `CAP_NET_BIND_SERVICE`, ensuring bind-mounted configuration files remain owned by your host user for seamless Git operations.

### 2. Run End-to-End Tests (Playwright)

```bash
# Clear the routers table for clean test execution
docker compose exec web curl -X POST -u netsat:netsat123 "http://clickhouse:8123/" -d 'TRUNCATE TABLE routers'

# Run Playwright test suite
npx playwright test

# Run tests with a visible browser UI
npx playwright test --headed
```

---

## 📝 License

This project is licensed under the [MIT License](LICENSE).

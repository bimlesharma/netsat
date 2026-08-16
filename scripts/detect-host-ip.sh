#!/bin/sh
# detect-host-ip.sh — Auto-detects host machine's real LAN IP from inside Docker.
# Called by the worker container before starting tsx.

HOST_IP_FILE="/app/.host_ip"

# ── 0. If already set via env, validate and write it ─────────────────────────
if [ -n "$HOST_LAN_IP" ]; then
  echo "[detect-host-ip] Using HOST_LAN_IP from environment: $HOST_LAN_IP"
  printf '{"ip":"%s","mac":""}' "$HOST_LAN_IP" > "$HOST_IP_FILE"
  exit 0
fi

# ── 1. Try arp-scan to find our own MAC on the real LAN ──────────────────────
echo "[detect-host-ip] Running arp-scan to discover host LAN IP..."
SCAN=$(arp-scan -l --retry=1 --timeout=400 2>/dev/null || true)

# Collect all non-loopback MAC addresses from this container
OUR_MACS=$(ip link show | awk '/link\/ether/{print tolower($2)}')

FOUND_IP=""
FOUND_MAC=""

echo "$SCAN" | while IFS= read -r line; do
  IP=$(echo "$line" | grep -oE '^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+' || true)
  MAC=$(echo "$line" | grep -oE '[0-9a-f]{2}(:[0-9a-f]{2}){5}' || true)
  [ -z "$IP" ] || [ -z "$MAC" ] && continue

  # Only accept genuine LAN IPs (not 172.x Docker bridge)
  case "$IP" in
    192.168.*|10.*)
      for CMAC in $OUR_MACS; do
        if [ "$MAC" = "$CMAC" ]; then
          printf '{"ip":"%s","mac":"%s"}' "$IP" "$MAC" > "$HOST_IP_FILE"
          echo "[detect-host-ip] Found host LAN IP via ARP: $IP ($MAC)"
          exit 0
        fi
      done
      ;;
  esac
done

# ── 2. Fallback: gateway from SUBNET env var ──────────────────────────────────
if grep -q '"ip":"192\.168\.' "$HOST_IP_FILE" 2>/dev/null; then
  echo "[detect-host-ip] .host_ip already has a valid LAN IP."
  exit 0
fi

if [ -n "$SUBNET" ]; then
  GATEWAY_IP="${SUBNET}.1"
  echo "[detect-host-ip] Fallback: using $GATEWAY_IP (set HOST_LAN_IP in .env for accuracy)"
  printf '{"ip":"%s","mac":""}' "$GATEWAY_IP" > "$HOST_IP_FILE"
  exit 0
fi

echo "[detect-host-ip] WARNING: Could not auto-detect host LAN IP. Set HOST_LAN_IP=x.x.x.x in .env"

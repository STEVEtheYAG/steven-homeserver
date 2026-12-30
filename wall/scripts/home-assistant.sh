#!/usr/bin/env bash
# Installs Home Assistant beside the wall. Safe to run again: it updates Home Assistant and keeps your setup.
set -euo pipefail
[ "$(id -u)" -ne 0 ] || { echo "Run this as your normal user, not with sudo."; exit 1; }
docker info >/dev/null 2>&1 || { echo "Your user can't use Docker."; exit 1; }
dir="$HOME/home-assistant"; image="${HA_IMAGE:-ghcr.io/home-assistant/home-assistant:stable}"
mine=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project.working_dir"}}' homeassistant 2>/dev/null || true)
if docker inspect homeassistant >/dev/null 2>&1 && [ "$mine" != "$dir" ]; then echo "You already have Home Assistant on this server, so I left it alone. Tell Claude."; exit 1; fi
if [ -z "$mine" ] && ss -ltn 2>/dev/null | grep -q ':8123 '; then echo "Something else is already using port 8123. Tell Claude."; exit 1; fi
free=$(df -Pk "$HOME" | awk 'NR==2{print $4}'); root=$(docker info -f '{{.DockerRootDir}}'); r=$(df -Pk "$root" 2>/dev/null | awk 'NR==2{print $4}' || true); [ -n "$r" ] && [ "$r" -lt "$free" ] && free=$r
[ "$free" -gt 6000000 ] || { echo "Home Assistant needs about 6 GB free and there isn't enough space."; exit 1; }

mkdir -p "$dir/config"
# Host networking lets it find devices at home. The extra system access in the standard file is only for Bluetooth and USB sticks, so it's left out.
cat > "$dir/compose.yaml" <<C
name: home-assistant
services:
  homeassistant:
    container_name: homeassistant
    image: $image
    network_mode: host
    volumes: ["./config:/config", "/etc/localtime:/etc/localtime:ro"]
    environment: { TZ: Australia/Melbourne }
    restart: unless-stopped
    stop_grace_period: 60s
    logging: { driver: json-file, options: { max-size: 10m, max-file: "3" } }
C
cd "$dir"
echo "Downloading Home Assistant. It's big, so this can take a few minutes."
docker compose pull; docker compose up -d
echo "Starting it for the first time..."
for _ in $(seq 90); do
  docker exec homeassistant curl -fsS -o /dev/null http://localhost:8123/manifest.json 2>/dev/null && { echo; echo "Home Assistant is running. Open this on your PC now and make your account: http://$(hostname -I | awk '{print $1}'):8123"; exit 0; }
  sleep 2
done
echo "Home Assistant didn't start in time. Copy this and send it to Claude:"; docker logs --tail 20 homeassistant; exit 1

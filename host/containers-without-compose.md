# Containers started without compose (environment names only)

## family-ears
image: family-ears
restart: unless-stopped
network: family-wall_default
ports: 
mounts: 
env names: PATH, LANG, GPG_KEY, PYTHON_VERSION, PYTHON_SHA256

## eufy-bridge
image: ghcr.io/mega-yfue/ha-eufy-sdk-bridge:0.8.0
restart: unless-stopped
network: family-wall_default
ports: 
mounts: /home/setlr/eufy-cameras/data:/app/data
env names: EUFY_EMAIL, EUFY_PASSWORD, EUFY_COUNTRY, HOME, TZ, PATH, NODE_VERSION, YARN_VERSION, BRIDGE_APP_DIR, BRIDGE_PORT, BRIDGE_HOST, GO2RTC_CONFIG, EUFY_SESSION

## portainer
image: portainer/portainer-ce:latest
restart: always
network: bridge
ports: *:9443->9443/tcp
mounts: /var/lib/docker/volumes/portainer_data/_data:/data, /var/run/docker.sock:/var/run/docker.sock
env names: PATH


# StrangerChat Production Deployment Runbook

1. Provision a Linux VM (4 vCPU, 8 GB RAM) with Docker Engine 26+ and Docker Compose v2.
2. Open only inbound ports: 22/tcp, 80/tcp, 443/tcp, 3478/tcp, 3478/udp, 5349/tcp, 49152:49352/udp.
3. Copy .env.prod.example to .env.prod, populate 32-byte random hex secrets, and run chmod 600 .env.prod.
4. Issue Let's Encrypt TLS certificates under certbot/conf/live/strangerchat/ for both main and TURN domains.
5. Validate and launch:

    docker compose --env-file .env.prod -f docker-compose.prod.yml config -q
    docker compose --env-file .env.prod -f docker-compose.prod.yml up -d --build
    curl -fsS https://strangerchat.example.com/api/health
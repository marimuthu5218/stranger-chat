# StrangerChat

Production-oriented, adults-only (18+) anonymous real-time text and peer-to-peer WebRTC video platform built on the MEAN stack (MongoDB, Express.js, Angular 20+, Node.js), Socket.IO, Redis, Coturn, and Nginx.

## Quick Start on Windows (PowerShell)

1. Start MongoDB and Redis via Docker:

    cd C:\Users\globa\practice\stranger-chat
    docker compose up -d mongo redis

2. Install and run Backend (Terminal 1):

    cd C:\Users\globa\practice\stranger-chat\stranger-chat-backend
    npm install
    npm run typecheck
    npm test
    npm run dev

3. Install and run Frontend (Terminal 2):

    cd C:\Users\globa\practice\stranger-chat\stranger-chat-frontend
    npm install
    npm start

4. Open http://localhost:4200 (Backend health: http://localhost:4000/api/health).

## Promote an Admin or Moderator (CLI Only)

    cd C:\Users\globa\practice\stranger-chat\stranger-chat-backend
    npx tsx src/scripts/promote-admin.ts <guestId> admin

See docs/DEPLOYMENT.md for production TLS/Coturn deployment and docs/MONITORING.md for observability.
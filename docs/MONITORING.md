# StrangerChat Monitoring, Logging & Incident Playbook

- Backend Logging: Pino outputs redacted single-line JSON (tokens, cookies, and private chat message content are stripped automatically).
- Nginx Logging: json_combined logs track $request_time, $upstream_response_time, and $upstream_http_x_request_id.
- Health & Capacity Checks:
  - GET /api/health (MongoDB + Redis live probes)
  - GET /api/admin/dashboard (online users, queue depth, open reports, pending appeals)
  - redis-cli INFO memory kept under 70% of the 512 MB ceiling (noeviction policy)
# 2027 3D Wall Magazine

An interactive 3D wall magazine web application built with Bun, TypeScript, and Three.js. A matte slate 3D board floats in front of a midnight sky with sparkling GPU fireworks behind it.

## Features

- **Lightweight Three.js 3D scene**: matte slate-linen 3D board, curled sticky notes with silver pushpins, 4-way zoom panning, drag-to-tilt, two-finger pinch/pan, and sparkling GPU fireworks + starfield.
- **Bilingual (`ID` / `EN`)**: live Indonesian and English switcher across HUD, modals, drawer, and 3D board textures.
- **Unique usernames and Anonymous mode**: custom usernames are enforced case-insensitively with a database `UNIQUE` index. Leaving the username blank posts as `Anonim` / `Anonymous` with a generated unique handle (e.g. `anon-4f2a1`).
- **Username search (`?username=<handle>`)**: highlights the matched 3D sticky note, swoops the 3D camera directly to it, and updates the URL for direct sharing.
- **Fast document database**: uses Bun's embedded SQLite JSON document store (WAL mode) by default, with optional MongoDB support via `MONGODB_URI`.

## Run locally

```bash
bun install
bun run build
bun run start
```

Open `http://localhost:3000`. Run tests with `bun test`.

## Deploy with Docker Compose + cloudflared

The app container binds strictly to `127.0.0.1:3500` on the host so `cloudflared` can tunnel traffic from your domain without exposing the port publicly.

```bash
docker compose up -d --build
```

Verify locally on the server:

```bash
curl http://127.0.0.1:3500/api/health
```

Point your Cloudflare Tunnel ingress rule to `http://127.0.0.1:3500`:

```yaml
ingress:
  - hostname: your-domain.example
    service: http://127.0.0.1:3500
  - service: http_status:404
```

Sticky notes persist in the `wall_notes_data` Docker volume (`/app/data/notes.sqlite`). To use MongoDB instead, set `MONGODB_URI=mongodb://mongo:27017/wall_magazine_2027` in `.env` and start with:

```bash
docker compose --profile mongo up -d --build
```

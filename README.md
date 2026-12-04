# ◈ SidBoard

**Think it. Draw it. Build it.**

SidBoard is a modern online whiteboard where users can draw, brainstorm, visualize ideas, organize concepts, and create freely.

## Features

- **Infinite Canvas Engine**: Smooth 10%–500% zoom, cursor-centered wheel zoom, spacebar/middle-mouse panning, fit-to-screen, adaptive dot/line grids, and snap-to-grid.
- **Drawing & Diagramming Tools**: Freehand pencil, path-splitting eraser, rectangle, ellipse, diamond, line, arrow, and rich multi-line inline text tool.
- **Selection & Layer Management**: Single/marquee/shift selection, resize handles, copy/paste, duplicate, undo/redo history, grouping/ungrouping, element locking, z-order controls, and custom stroke/fill/opacity properties.
- **Local Persistence & Autosave**: Automatic IndexedDB board storage, offline recovery, multi-board dashboard, search/sort, rename, duplicate, and `.sidboard.json` import/export.
- **Export System**: High-resolution PNG (1x/2x/3x), clean SVG vector export, and `.sidboard.json` scene export for full boards or selected objects.
- **Responsive Design**: Adaptive workspace layout for desktop, tablet, and mobile viewports with dark/light themes.

## Project Architecture

- **Frontend Root (`.`):** React + Vite + JavaScript + Tailwind CSS (`npm run build` outputs to `dist/`, configured for Vercel via `vercel.json`).
- **Backend Root (`backend/`):** Lightweight Node.js + Express server (`npm start` runs `node src/server.js`, configured for Render via `render.yaml`).

## Tech Stack

- **Frontend**: React, Vite, JavaScript, Tailwind CSS, React Router, Lucide React, HTML5 Canvas API, IndexedDB
- **Backend**: Node.js (`>=20`), Express.js, Helmet, CORS, Express Rate Limit

## Local Development

1. Install dependencies for both frontend and backend:
   ```bash
   npm install
   npm --prefix backend install
   ```
2. Copy the example environment files if customizing local ports/origins:
   - Root `.env` from `.env.example`
   - `backend/.env` from `backend/.env.example`
3. Start development servers (frontend on port `3000`, backend on port `5000`):
   ```bash
   npm run dev
   ```

## Scripts

- `npm run dev` — Run frontend and backend dev servers together
- `npm run build` — Build frontend production bundle into `dist/`
- `npm test` — Run frontend utility and deployment config tests
- `npm run lint` — Syntax check frontend modules
- `npm --prefix backend start` — Start production Express API server
- `npm --prefix backend test` — Run backend API tests
- `npm --prefix backend run lint` — Syntax check backend modules

---

## Environment Variables Reference

Never commit `.env` files or real credentials to Git. Configure production values directly in the **Vercel** and **Render** dashboards.

### Frontend Environment Variables (Vercel)

| Variable | Required | Where Set | Format / Example | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `VITE_API_BASE_URL` | Optional | Vercel Project Settings | `https://sidboard-api.onrender.com` | Public HTTPS base URL of the deployed Render backend API (no trailing slash). Leave unset or `http://localhost:5000` in local dev. |

### Backend Environment Variables (Render)

| Variable | Required | Where Set | Format / Example | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `NODE_ENV` | **Yes** | Render | `production` | Enables production security defaults, disables localhost CORS origins, and hides internal error details. |
| `PORT` | Auto / Yes | Render | `10000` | Port Express binds to (`0.0.0.0`). Render automatically provides `PORT` at runtime. |
| `CLIENT_URL` | **Yes** | Render | `https://sidboard.vercel.app` | Primary deployed Vercel frontend origin allowed by CORS (no trailing slash). |
| `ALLOWED_ORIGINS` | Optional | Render | `https://sidboard.vercel.app,https://app.yourdomain.com` | Comma-separated list of additional allowed CORS origins (e.g., custom domains). |

---

## Production Deployment Guide

### A. Render Backend Deployment
1. Push your SidBoard repository to GitHub (confirm `.env` files are ignored by `.gitignore`).
2. In the [Render Dashboard](https://dashboard.render.com/), either:
   - Click **New -> Blueprint** and select the repo (uses `/render.yaml`), **or**
   - Click **New -> Web Service**, select the repo, and configure:
     - **Root Directory**: `backend`
     - **Runtime**: `Node`
     - **Build Command**: `npm install`
     - **Start Command**: `npm start`
     - **Health Check Path**: `/api/health`
3. Add the required backend environment variables (`NODE_ENV`, `CLIENT_URL`, and optional `ALLOWED_ORIGINS`).
4. Deploy and wait until `https://<your-render-service>.onrender.com/api/health` returns HTTP `200` with `"ok": true`.

### B. Vercel Frontend Deployment
1. In the [Vercel Dashboard](https://vercel.com/), click **Add New -> Project** and import your GitHub repository.
2. Verify project settings (automatically backed by `/vercel.json`):
   - **Root Directory**: `.` (repository root)
   - **Framework Preset**: `Vite`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
3. Optionally add `VITE_API_BASE_URL` under **Environment Variables** if connecting to the Render backend.
4. Click **Deploy** and note your production URL (for example, `https://sidboard.vercel.app`).

# EcoVision AI deployment guide

## Recommended topology

- **Vercel:** the Vite/React frontend only.
- **Docker-capable backend host:** FastAPI, PyTorch, Prisma, and the four model checkpoints.
- **Managed PostgreSQL:** prediction telemetry.

The backend is not recommended for Vercel Functions: inference requires PyTorch and local checkpoint files, the runtime can cold-start, and Vercel Functions limit request/response payloads to 4.5 MB. The frontend accepts files up to 10 MB, so host the API on a Docker-capable service instead.

## 1. Prepare Git

From the repository root, confirm no secret is staged:

```bash
git status
git add .gitignore .dockerignore backend/Dockerfile backend/Procfile frontend/vercel.json docs/deployment.md
git add backend frontend models/production
git commit -m "Add deployment configuration"
git push
```

Never commit `backend/.env`, API credentials, database passwords, or local virtual environments.

For local development, copy `backend/.env.example` to `backend/.env` and set your own values. Vercel variables prefixed with `VITE_` are public in the browser; never put backend secrets in them.

## 2. Deploy the backend

Create a Docker service using the repository root as the build context and this Dockerfile:

```text
backend/Dockerfile
```

The image command reads the platform-provided `PORT` automatically. Configure these backend environment variables in the hosting dashboard:

```env
DATABASE_URL=postgresql://...
ADMIN_SECRET_KEY=choose-a-strong-admin-password
CORS_ORIGINS=https://your-vercel-project.vercel.app
CLOUDINARY_CLOUD_NAME=...
CLOUDINARY_API_KEY=...
CLOUDINARY_API_SECRET=...
```

Before the first production deploy, apply the committed database migration against the production database from a trusted CI job or one-off shell (never use `migrate reset` in production):

```bash
cd backend
python -m prisma migrate deploy --schema prisma/schema.prisma
```

Use the same production `DATABASE_URL` for that command. The service can then start normally from the Docker image.

After deployment, verify:

```text
https://YOUR-BACKEND-DOMAIN/health
```

It must return `status: healthy`, `models_loaded: true`, and `audit_contract_version: 2026-08-audit-v1` before deploying the frontend.

## 3. Deploy the frontend to Vercel

1. In Vercel choose **New Project**, import the Git repository, and set **Root Directory** to `frontend`.
2. Vercel detects Vite; the committed `vercel.json` sets `npm run build` and `dist` explicitly.
3. Add this environment variable for Production and Preview:

   ```env
   VITE_API_BASE_URL=https://YOUR-BACKEND-DOMAIN
   ```

4. Deploy and hard-refresh the generated Vercel URL.

## 4. Release checks

1. Open `https://YOUR-BACKEND-DOMAIN/health`.
2. Use a real image and a synthetic test sample from the Vercel frontend.
3. Confirm the response has `inference-config-v1`, `audit_contract_version`, source, and checkpoint identity.
4. Confirm History and read-only Analytics load from the deployed API.
5. Set `ADMIN_SECRET_KEY`, restart/redeploy the backend, then sign in for protected admin controls.

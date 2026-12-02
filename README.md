# RAINAKSH GAMING SYSTEM (RGS) — Social Gaming, Typing Rainaksh & Reward Hub

**RAINAKSH GAMING SYSTEM (RGS)** is a responsive React + TypeScript + Firebase Progressive Web App featuring 3D/4D party voice rooms, multiplayer party games, bilingual English & Hindi Typing Rainaksh, customizable 3D avatars, a Social Link Hub, Admin Analytics + Google Sheets sync, and a 7-slide home showcase.

---

## Automatic Live Deployment on GitHub Pages (Push & Live)

This repository is pre-configured so pushing to `main` (or `master`) goes live cleanly on GitHub Pages:

### Option 1: GitHub Actions (Recommended — Automatic on Every `git push`)
1. Push this repository to GitHub (`main` or `master` branch).
2. Open your repository on GitHub: **Settings → Pages → Build and deployment**.
3. Under **Source**, choose **GitHub Actions**.
4. Every time you push to `main` or `master`, `.github/workflows/deploy.yml` automatically runs `npm run lint` + `npm run build:pages`, creates `404.html` and `.nojekyll`, and publishes your live website.

### Option 2: Deploy from `/docs` Folder (`Branch: main -> /docs`)
1. Run `npm run build:docs` before committing (a compiled `docs/` bundle is already included).
2. In GitHub **Settings → Pages → Build and deployment**, set **Source** to **Deploy from a branch**, select **`main`** and folder **`/docs`**, and save.

> **Important Firebase Settings for Live GitHub Pages:**  
> 1. In **Firebase Console → Authentication → Sign-in method**, ensure **Email/Password** is **Enabled (ON)** so member registration, User ID/Email login, and `RAINAKSH` Admin unlock work live.  
> 2. In **Firebase Console → Authentication → Settings → Authorized domains**, add `<your-github-username>.github.io` (and any custom domain) so live web auth and Admin Google Sheets sync popups run seamlessly.

---

## Repository Structure

- `.github/workflows/deploy.yml` — Automatic build & deploy to GitHub Pages on push
- `.github/workflows/ci.yml` — Pull Request TypeScript & Vite build verification
- `.github/ISSUE_TEMPLATE/` & `.github/pull_request_template.md` — GitHub templates
- `docs/` — Pre-built static bundle for `/docs` GitHub Pages hosting
- `public/.nojekyll` — Disables Jekyll processing so all Vite assets serve cleanly
- `src/` — React + TypeScript application source

## Local Development & Scripts

```bash
npm install --legacy-peer-deps
npm run dev          # Start local dev server on port 3000
npm run lint         # Run TypeScript type check
npm run build        # Build dist/
npm run build:pages  # Build dist/ + 404.html SPA fallback
npm run build:docs   # Build docs/ + .nojekyll + 404.html for /docs Pages mode
```

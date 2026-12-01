# RAINAKSH GAMING SYSTEM (RGS) — Social Gaming, Typing Arena & Reward Hub (Web + Mobile PWA)

**RAINAKSH GAMING SYSTEM (RGS)** is a responsive React + TypeScript + Firebase Progressive Web App combining party voice rooms, customizable 3D avatars, multiplayer casual games, a bilingual (English & Hindi) gamified Typing Arena, a 16-platform Social Link Hub, daily missions, and a free in-app reward economy.

## Core Modules

- **Social Profile & Link Hub:** Public Linktree-style profile supporting 16 sanitized social platforms (`https://` / `http://`), shareable Typing & Party Identity Card, Gift Wall, BFF Pairing, and Guard rankings.
- **Typing Arena (`EN` & `हिंदी`):** Guided touch-typing lessons, Live Nitro Typing Race (single-player bots + Firebase co-op rooms), and falling-word Meteor Boss Defense.
- **Party Games & Voice Rooms:** Who's the Spy, Space Werewolf, Draw & Guess, 3D Spatial Ring Toss, Mic Grab, Bingo, Ludo, Oh My Card, Hide & Seek, and Word Chain & Rapid Trivia.
- **Daily Missions & Free Reward Economy:** Daily, Growth, and Family tasks, 7-day login streak, Profile Themes, Chat Badges, Avatar Frames, and Weekly Giveaway Tickets using strictly free in-app Gold Coins, Blue/Orange Coins, and Rare Shards.
- **Mobile & Desktop PWA:** Responsive bottom-dock shell with safe-area support, offline fallback caching via `vite-plugin-pwa`, Web App Manifest, and install prompts.

## Local Setup & GitHub Deployment

```bash
npm install
npm run dev
```

### Build & Type Check

```bash
npm run lint
npm run build
```

Deploy `firestore.rules` to your Firebase project before hosting the `dist/` bundle on Vercel, Netlify, Firebase Hosting, or GitHub Pages.

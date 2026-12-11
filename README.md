# WAR AGAIN — Offline 3D Battle Royale

**THE WAR NEVER ENDS**  
**POWERED BY UMAR ART**

WAR AGAIN is an offline-first 3D battle royale project for desktop and mobile browsers. It uses the project's custom WebGL2 renderer and Web Audio engine.

## Game modes
- Solo Battle Royale with configurable AI opponents, deployment and shrinking safe zone.
- Squad Battle Royale (4 vs 4) with AI teammates and squad commands.
- Team Deathmatch (4 vs 4) with respawns and loadouts.

## Run on Windows
1. Install Node.js (LTS).
2. Open this folder in Terminal / Command Prompt.
3. Run `npm install`.
4. Run `npm start`.
5. Open `http://127.0.0.1:4173`.

For development, run `npm run dev`.

## Mobile build
Open `MOBILE_BUILD` and run `START_MOBILE_SERVER.bat`. The mobile build is served at port 4174. It includes a service worker for offline caching after the first successful load.

## Custom 3D character
Put your licensed GLB character file in `assets/characters/` (for example, `Athletic_man.glb`). Keep any textures and animation files referenced by the model in the same asset folder structure. The project currently renders its built-in operators through its custom WebGL renderer; a GLB runtime adapter is a separate integration step and is not yet wired into combat rendering.

## Offline and costs
- No fal.ai integration.
- No API key or paid generation service is required.
- Three.js is retained as a local project dependency for the planned GLB runtime work; no remote CDN is used.

## Branding
- Game: WAR AGAIN
- Subtitle: BATTLE ROYALE
- Tagline: THE WAR NEVER ENDS
- Credit: POWERED BY UMAR ART

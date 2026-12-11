# VANGUARD ZERO: DROPZONE

Complete, original, **100% offline** 3D Battle Royale shooting game built on a custom modular WebGL2 + Web Audio 3D engine with zero external dependencies or network requests.

## How to Play Offline
- **Desktop / Browser Direct Offline**: Double-click `index.html` to open directly in Chrome or Microsoft Edge.
- **Desktop Local Server**: Run `PLAY_OFFLINE.bat` or `node server.mjs` and open `http://127.0.0.1:4173/`.
- **Mobile Build (`MOBILE_BUILD/`)**: Open `MOBILE_BUILD/index.html` directly, run `MOBILE_BUILD/START_MOBILE_SERVER.bat` (port `4174`) from mobile Chrome over LAN/localhost, or follow [MOBILE_BUILD/ANDROID_PACKAGING.md](MOBILE_BUILD/ANDROID_PACKAGING.md) for Capacitor / Android Studio WebView APK packaging.

## Game Modes
1. **Solo Battle Royale**: 1 human + 30–50 configurable AI bots, airplane deployment, parachuting, 10 named POI locations, loot/inventory, vehicles, and shrinking Safe Zone.
2. **Squad Battle Royale (4 vs 4)**: Team Blue (You + 3 AI Teammates) vs Team Red (4 AI Enemies), airplane & parachute deployment, Squad Commands (`[T]` / HUD buttons), teammate health bars, knockdown & revive, and spectator camera.
3. **Team Deathmatch (4 vs 4)**: Dedicated Crossfire Depot arena, configurable kill target & match timer, loadouts, respawns with spawn protection, and team scoreboard.

## Mobile Touch & Desktop Controls
- **Input Mode**: Auto-detects touchscreen vs desktop, or switch manually (`Auto` / `Touch` / `Desktop`) in **Settings** or **Controls**.
- **Mobile Touch HUD**: Bottom-left dynamic virtual joystick (push fully forward or use Sprint button), left secondary Fire button, right-side drag camera look, and circular SVG action buttons (**Fire**, **Aim**, **Scope**, **Jump**, **Crouch**, **Prone**, **Reload**, **Grenade**, **Interact**, and primary/secondary **Weapon Switch**).
- **Touch Layout Customizer**: Open **Customize Touch Layout** from Settings/Pause/Controls to drag button positions, resize, adjust opacity, toggle buttons on/off, save locally, or reset defaults.
- **Mobile Camera & Aim Assist**: Separate Camera, Aim (ADS), and Scope sensitivities plus toggleable AI Aim Assist.

### Desktop Keyboard & Mouse (Rebindable in Controls Menu)
- `W A S D`: Move / Steer Parachute & Vehicles
- `Mouse`: Camera Look | `Left Click`: Fire | `Right Click`: Aim / Scope
- `Space`: Jump / Airplane Eject / Parachute Deploy / Vehicle Brake
- `Shift`: Sprint | `C`: Crouch | `Z`: Prone
- `R`: Reload | `F`: Interact (Loot / Vehicle / Hold to Revive)
- `G`: Throw Grenade | `H`: Quick Heal
- `1 2 3 4` / Scroll: Switch Weapons | `Tab`: Inventory | `M`: Tactical Map | `T`: Squad Commands | `Esc`: Pause

## Operators, Visuals & Optimization
- **6 Original Operators**: 4 Male (`Striker`, `Specter`, `Titan`, `Nomad`) and 2 Female (`Valkyrie`, `Nova`) with tactical vests, helmets, backpacks, gloves, boots, multiple outfit variations, and blended skeletal animations.
- **Graphics & Performance Presets**: `Mobile`, `Low`, `Medium`, `High`, and `Ultra` presets with PBR-style Fresnel lighting, 9-tap soft shadows (scaled by preset), adaptive resolution scaling, particle caps, and foliage LOD culling.

## Optional fal.ai 3D character generation (server-side only)

The game still runs offline without fal.ai. fal.ai generation requires an internet connection and may consume paid fal.ai credits when a generation request is submitted.

1. Copy `.env.example` to `.env` in this project root (the same folder as `package.json` and `server.mjs`).
2. Put your private key after `FAL_KEY=` in `.env`. Never put the key in `index.html`, JavaScript under `src/`, or any mobile/browser file, and never share the `.env` file.
3. Run `npm install` once to install the optional `@fal-ai/client` package.
4. Start the desktop server with `PLAY_OFFLINE.bat` or `npm start`. The mobile build server can use the same project-root `.env`.

The server exposes a protected-from-browser-key API proxy:
- `POST /api/fal/character` — queues a Meshy 7.1 humanoid character generation request.
- `GET /api/fal/character/{requestId}/status` — checks queue status.
- `GET /api/fal/character/{requestId}/result` — retrieves the generated model URLs when complete.

The configured generation uses a textured, PBR, quad-topology A-pose humanoid and requests automatic rigging with Mixamo-compatible skeleton plus basic walk/run rig data. No paid generation is automatically started on server launch. Review fal.ai pricing before submitting a generation.

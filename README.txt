OCTAGON MMA — Android/Web prototype

Files:
- index.html
- style.css
- game.js
- assets/Character.glb
- assets/Ring.glb
- assets/animations/ (your extracted animation files, if present)

Run:
1. Keep the folder structure unchanged.
2. Upload the complete folder to a static host (GitHub Pages / Netlify) OR run it using a local web server.
3. Do not open index.html directly as file:// because ES modules and GLB loading require a web server.
4. The 3D character and arena load from the assets folder.

Important limitations:
- This is a playable visual prototype with movement buttons, basic hit feedback, health bars, timer and pause/restart.
- The independent animation GLBs are included as assets but are NOT automatically retargeted to Character.glb. The character's skeleton and animation rigs must be checked and retargeted before those clips can play on this model.
- The opponent currently uses a clone of the same character model.
- Online multiplayer, career progression, and real motion-captured combat require additional backend and animation integration.

# OCTAGON MMA 3D — asset-integrated build
Files: index.html, style.css, game.js
Assets: fighter.glb and seven supplied animation GLBs.

## Run / publish
Upload the three files and the complete `assets/` folder to the same GitHub Pages repository, preserving names and capitalization. Open the GitHub Pages URL over HTTPS. This uses Three.js modules from jsDelivr, so an internet connection is required.

## Asset compatibility note
The supplied fighter rig uses short bone names (Hips, Spine, Chest, LeftUpperArm, etc.). The animation files use Mixamo-style names. `game.js` includes a best-effort name retargeter for the shared major bones. Finger bones and some helper bones are not mapped; animation quality must be checked in the browser. The animation GLBs are loaded separately from `assets/`.

## Multiplayer
This build is local single-player versus a local AI-style opponent prototype. It does not claim working online multiplayer. The Render Socket.IO server needs a separate, tested room/state protocol integration before online 1v1 can be called complete.

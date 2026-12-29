# Tungsten Glow Capsten

An atmospheric 2D HTML5 Canvas arcade-skill game built around incandescent tungsten filaments, a rotating brass capstan drum, and crisp tension-snap mechanics. Zero external dependencies—runs directly in any modern browser.

## How to Run

Open [`index.html`](index.html) directly in a browser (works over both `file://` and local HTTP servers).

If you prefer a local server:

```bash
python -m http.server 8000
```

Then visit `http://localhost:8000`.

## Controls

- **Move / Steer**: `WASD`, `Arrow Keys`, or move the **Mouse / Touch pointer**
- **Tension & Snap**: Hold `Space`, `Shift`, or **Left Mouse Button** to crank tension on the brass capstan, then release to fire a filament snap pulse
- **Pause / Resume**: `P` or `Esc`
- **Quick Restart**: `R`
- **Mute / Unmute Audio**: `M`

## Gameplay Loop

- Guide the incandescent carrier from the central **Brass Capstan** across unlit **Glass Bulb Terminals** to heat and ignite them.
- Hold tension to tighten the glowing filament wire, then release in the **sweet spot (55%–90%)** to unleash a high-energy **Snap Pulse** that:
  - Slices and shatters **Cold Oxide Wisps** along the line
  - Rapidly ignites bulbs and gathers floating **Lumen Motes**
  - Triggers **Brass Relay Posts** (Wave 2+) to chain secondary arcs across the chamber
- Avoid pushing tension to `100%` (**Overload**), which trips a fuse and costs one coil integrity charge.
- Light every bulb in the chamber to complete the circuit and advance to the next wave.

## Project Structure

- `index.html` — Page shell, canvas element, HUD, and title/pause/game-over overlays
- `style.css` — Vintage brass & smoked-glass responsive styling
- `src/config.js` — World dimensions, tuning constants, blackbody tungsten color ramp, and wave generator
- `src/audio.js` — Procedural Web Audio synthesizer (filament hum, ratchet ticks, pentatonic chimes, snap discharge)
- `src/entities.js` — Geometry helpers and entity factories
- `src/renderer.js` — DPR-aware 2D Canvas renderer (chamber frame, dynamic illumination pools, dust motes, catenary/vibrating filament bloom)
- `src/game.js` — Fixed/clamped game loop, input handling, tension-snap physics, wave progression, scoring, and `localStorage` high score
- `src/main.js` — Application bootstrap and UI event wiring

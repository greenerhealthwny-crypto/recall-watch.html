# Dopamine & ADHD: interactive 3D explainer

This folder has two pages. There is no build step.

- `index.html`: a jigsaw puzzle of a face photo (`face.jpg`). When it's finished, the page zooms into the explainer. A "Skip to the site" link goes straight there.
- `explainer.html`: the Dopamine & ADHD 3D explainer itself.

## How to open it
1. Open `index.html` through a web server or GitHub Pages (the puzzle needs to read its photo, which browsers block on `file://`).
2. Or open `explainer.html` directly: double-click it to open it in a current browser (Chrome, Edge, Firefox or Safari), on a desktop or a phone.
   - You need an internet connection: Three.js loads from `cdn.jsdelivr.net`.
   - If your browser blocks modules on `file://`, run a local server from this folder and open http://localhost:8000:

```bash
python3 -m http.server 8000
```

## What's inside
1. **How it flows**: the substantia nigra and the VTA, plus the nigrostriatal, mesolimbic and mesocortical pathways. Labels are clickable, and there is a synapse view (simplified model).
2. **ADHD toggle**: a qualitative comparison of a typical brain and an ADHD brain.
3. **Medication**: an effect-over-the-day timeline with play/pause and a time scrubber. Only sourced durations are treated as firm; everything else is marked "varies by person".
4. **Food × meds**: a 2×2 grid of fed/fasted and medicated/unmedicated scenes, with a compare-all view and a source popover for each scene.

Sources are listed at the bottom of the page.

*Educational illustration, simplified. Not medical advice. Timing, dosing, and food questions belong with your prescriber or pharmacist.*

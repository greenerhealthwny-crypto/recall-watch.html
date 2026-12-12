# Dopamine & ADHD: interactive 3D explainer

`index.html` is a single, self-contained page. There is no build step.

## How to open it
1. Download or copy `index.html`.
2. Double-click it to open it in a current browser (Chrome, Edge, Firefox or Safari), on a desktop or a phone.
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

---
name: Value-stream health bands
description: How the /api/value-streams/dashboard health color is derived and why the thresholds are what they are.
---

# Value-stream health bands (green/amber/red)

Health for each value stream on `/api/value-streams/dashboard` is derived from its
projects: average PI predictability, on-track ratio, and at-risk count.

**Rule (current):**
- red if `avgPredictability < 60` OR `onTrackRatio < 0.5` OR `atRiskCount >= 4`
- green if `(avgPredictability null or >= 70)` AND `onTrackRatio >= 0.7` AND `atRiskCount <= 1`
- else amber

**Why:** the original bands (green needed ≥85% predictability, red below 75%) forced
EVERY stream to red, because real SAFe PI predictability sits in the ~60–80% range —
so the color stopped carrying signal. Bands must be calibrated against the actual data
range, not the textbook 80–100% ideal.

**How to apply:** if you touch this health logic (or add similar threshold-colored
rollups elsewhere), sanity-check the thresholds against the real distribution of the
underlying values first — if a single dimension pushes everything into one band, the
band is miscalibrated, not the data. Predictability values are real stored project
fields; never fabricate to hit a band.

Do not alter source percentages merely to make streams look different.
**Why:** two distinct saved-project averages can round to the same integer; this
was mistaken for a duplicated prediction in the demo.
**How to apply:** inspect the contributing projects and display enough precision
to retain meaningful differences. Calculate the percentage from the selected
group's projects, not from a different grouping. Genuine ties should remain ties.

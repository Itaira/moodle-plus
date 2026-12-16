# Compliance: round 2

Back to [brief](brief.md). Round 1's findings still apply ([../compliance.md](../compliance.md)); changes:

| Topic | Round 2 |
|---|---|
| Accessibility | Still build to WCAG 2.2 AA in both themes (contrast, focus, labels, 44pt targets, reduced motion). **Known, client-requested exception:** zoom is disabled (`user-scalable=no`), which fails WCAG 1.4.4 / axe `meta-viewport`; keep it documented, don't "fix" it silently. |
| "Moodle" name | Unchanged: the product name stays **מעגל**; "Moodle" only descriptively. |
| TAU branding | No longer used at all (client dropped the TAU flavour), so the logo/endorsement risk disappears. |
| Apple look | Resembling iOS conventions is fine; **don't copy Apple's assets**: no SF Symbols glyph files, no Apple icons or screenshots, no SF Pro font files bundled (SF is only used through the device's own `system-ui`, which is licensed to the device). Draw our own icons. |
| Privacy / cookies | Unchanged: single necessary session cookie, no trackers, no banner. |

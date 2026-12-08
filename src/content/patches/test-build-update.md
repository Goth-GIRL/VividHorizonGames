---
title: "Test build update"
date: 2025-11-05
game: legend-of-krigz
summary: "Flare Gun Fix"
---
### Changelog

**Flare Gun Fix**

- Fixed an issue where the Flare Gun was incorrectly tied to the **Secondary Pistol Ammo** pool.
- The Flare Gun now uses its **own dedicated ammo type** as intended.

**Primary Weapon Balance**

- Reduced the **Primary Weapon Ammo Stock capacity** from **320 to 120** to better match the game’s survival pacing.

**Pistol Relocation**

- The pistol is no longer located in the gun locker at base.
- It can now be found **inside an abandoned house**, encouraging more exploration and early-game tension.

**Flare Gun Relocation**

- The Flare Gun has also been moved **to an abandoned house**, near the new pistol location.
- Intended to create a more natural discovery path for secondary items.

---

### Notes

This update is part of ongoing balance testing for the **test_build** branch.

---

### Changelog

**Power System Fix**

- Fixed a bug where charging all power boxes would activate **every light** in the world instead of just the **lamp posts**.
- The issue was caused by the global power event referencing the entire lighting network rather than the outdoor subset.
- This has been corrected by updating the **Light Master Blueprint**: an additional **gate guard and event filter** now ensure that only the **lamp posts outside** receive power when all boxes are charged.

**Krigz Animation Overhaul**

- Added new animations for Krigz: **Idle**, **Walk**, **Run**, **Sprint**, **Attack**, and **Roar**.
- These new cycles have been redesigned to **better represent Krigz’s true size** and physical presence.
- The previous animation set had him slightly slumped forward; he has now been **repositioned to stand taller** across all states.
- This gives him a more natural weight, improved silhouette, and overall more intimidating movement style.
- Updated Krigz’s **hitbox** to accurately match his new posture and animation spacing.

**Gameplay and Environment Updates**

- **Pistol ammo** now spawns at multiple points across the map for improved resource distribution.
- Added **two rugs** to the base interior to make the space feel more lived-in and grounded.
- Repositioned various **notes and small objects** that were unintentionally placed upside-down or clipping through surfaces.
- **Hunger Replenishing** is now easier. Increased from 1% for every food consumption to 15%.

**Upcoming Consideration**

- Currently exploring options to **move the Workshop** to a new room in the base, or potentially rework it into a **buildable structure** that must be constructed before use.
This change is not yet active but may appear in a future test update for player feedback.

---

### Notes

This update primarily refines presentation, environmental detail, and logic flow behind power distribution.
All changes are part of ongoing balancing and immersion improvements aimed at tightening the test build’s gameplay feel.

Please continue reporting issues or suggestions in the **Steam Discussions** under “Beta Feedback,” including `[test_build]` in your post title.

---

*Originally posted on [Steam](https://store.steampowered.com/news/app/3580050/view/1815580768238437).*

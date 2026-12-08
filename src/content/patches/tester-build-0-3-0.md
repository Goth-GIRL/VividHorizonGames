---
title: "New tester build live (0.3.0)"
version: "0.3.0 test"
date: 2026-10-16
game: legend-of-krigz
summary: "This is one of our biggest updates yet, introducing three-player co-op, improved Krigz AI, new character appearances, expanded crafting, surveillance…"
---
## Legend of Krigz — Updated Tester Build

This is one of our biggest updates yet, introducing **three-player co-op, improved Krigz AI, new character appearances, expanded crafting, surveillance equipment, campaign progression, wristwatch messaging and extraction mechanics**.

We've also made significant improvements to performance, multiplayer stability, inventory management and overall gameplay.

Updated Tester Builds are available for Windows and Linux.

**TEST BUILD WILL ONLY BE AVAILABLE FOR 3 DAYS**

---

## NEW FEATURES

### Co-op Multiplayer

- Added **three-player online co-op** through Steam.
- Create private lobbies, browse available sessions or join friends using lobby codes.
- Steam profile names and pictures are displayed in multiplayer lobbies.
- Choose your agent, ready up and select a difficulty before starting.
- Hosts can kick players and control the lobby's difficulty.
- Added shared cutscene controls, including pausing and unanimous skip voting.
- Added loading screens displaying how many players have finished loading.

### Characters and Equipment

- Introduced **six multiplayer character appearances**, featuring three male and three female soldiers with different outfits.
- Added full-body multiplayer animations, including walking, jogging, crouching, weapon handling and death.
- Other players can now see your equipped weapons and weapon animations.
- Jackson now uses the **Viper Sidearm**.
- Taylor now uses the **Hardballer** and is available in single-player.
- Updated character abilities and passives, including Penny's Common Sense ability.

### Krigz AI Overhaul

Krigz is now more reactive, unpredictable and dangerous.

- Improved stalking and ambush behaviour based on player movement and visibility.
- Krigz now favours cover and attempts to approach outside the player's field of view.
- Improved target switching when multiple players are nearby.
- Krigz revisits frequently explored locations and investigates suspicious activity.
- Active electronics can strengthen Krigz and increase its aggression.
- Krigz now actively hunts down and destroys powered generators at night.
- Newly activated generators can attract Krigz away from its previous target.
- Improved roaming, hiding and investigation behaviour.

### Day and Night Cycle

- Daytime now runs from **7:00 AM to 8:00 PM**.
- Nighttime runs from **8:00 PM to 7:00 AM**.
- Added gradual lighting transitions at sunrise and sunset.
- Added optional moving sunlight and dynamic shadow direction.
- Restored time-speed and moving-shadow settings.
- The in-game clock is synchronised across co-op players.

### Downing and Capturing Krigz

- Krigz can now be temporarily downed when its remaining health falls below **25%**.
- Downed Krigz can be dragged by holding **E**.
- Dragging reduces movement speed by **30%**.
- Added containment cages at the safe house.
- Players can drag Krigz into a cage to capture it.
- Explosions can temporarily incapacitate Krigz.
- If Krigz escapes, it retreats, regroups and resumes hunting.

### Campaign and Extraction

- Campaigns now have a **seven-day limit**.
- Killing or capturing Krigz triggers the extraction sequence.
- Daylight returns and the extraction van drives back to the safe house.
- All surviving players must board the extraction van to complete a co-op mission.
- Added campaign completion and difficulty statistics.
- Added separate single-player and multiplayer Professional progression.
- Expanded single-player saving, including automatic recovery saves and saving when exiting.

### Combat and Weapons

- Improved multiplayer combat synchronisation and damage handling.
- Explosive barrels now deal synchronised explosion and fire damage to players and Krigz.
- Updated ammunition pickups:
  - Primary: 12 or 24 rounds.
  - Secondary: 6 or 12 rounds.
- The flare gun can now only be carried by one player at a time and can be dropped for another player.
- Added craftable flares.

### Loot and Inventory

- Increased the maximum normal loot population from **200 to 300**, depending on available spawn locations.
- Added new crafting materials:
  - Metal Salvage.
  - Electrical Cable.
  - Salvaged Electronics.
- Added daytime loot restocking.
- Added right-click item dropping.
- Improved loot spawning to prevent items appearing inside scenery or inaccessible locations.

### Crafting Overhaul 2.0

- Redesigned the crafting interface with improved visuals and categories.
- Added ingredient requirements, assembly times and crafting progress indicators.
- Added recipes for cameras, Camera Lights, traps, monitors, gun sights and flares.
- Crafting materials are only consumed when an item is successfully completed.
- Multiple players can craft at the same workbench simultaneously.
- Crafting now hides the HUD and prevents weapon switching while the workbench is open.

### Equipment Placement and Traps

- Added holographic placement previews for cameras, monitors and traps.
- Rotate equipment using **R** before placing it.
- Cancel placement without consuming the item.
- Equipment placement is visible to other players.
- Unused traps can be recovered and returned to the inventory.
- Triggered traps become spent and are dismantled when collected.

### Surveillance Cameras

- Added deployable surveillance cameras and monitors.
- Connect cameras to monitors to view live footage.
- Cameras and monitors can be moved without losing their connections.
- Camera settings and monitor connections are saved.
- Added animated signal interference that increases when Krigz approaches a camera.
- Improved night vision for dark environments.

### Camera Light

An upgraded camera is available through crafting.

- Switch between night vision and a light-assisted regular view.
- Press **F** while looking at the connected monitor to change modes.

**Crafting Requirements:**

- 6 Parts.
- 2 Salvaged Electronics.
- 2 Electrical Cables.
- 2 Batteries.

### Wristwatch Messaging and Objectives

- Added **Commander Adrian Voss**, who guides players through mission objectives using the wristwatch.
- Added story messages and reactive notifications based on player actions.
- Added new mission progression and objective guidance.
- Redesigned message conversations with improved readability.
- Added customisable contact icons and message bubbles.
- Added message notification sounds and wristwatch vibration effects.

### Player Titles

- Added selectable, coloured player titles displayed in multiplayer lobbies.
- Player titles are saved and visible to other players.
- Added support for granting exclusive titles through Steam Inventory.

**The First Responders — Early Access Exclusive**

Awarded to players who own Legend of Krigz before its official 1.0 release. This title will no longer be obtainable by new owners after the full release.

**Founding Benefactor — Supporter Pack Exclusive**

Reserved for owners of the upcoming Supporter Pack DLC.

**Developer — Development Team Exclusive**

Reserved for verified developers and displayed in pink.

## Experimental Linux Support

- Added a native **Linux x86-64 build** alongside Windows.
- Linux includes the same game content and multiplayer systems.

Linux remains experimental and has not yet been verified for Steam Deck.

---

## BUG FIXES AND IMPROVEMENTS

### Multiplayer

- Reduced multiplayer rubberbanding and improved movement synchronisation.
- Fixed players being able to select the same agent.
- Fixed difficulty selections not updating correctly for connected players.
- Improved lobby joining, leaving and session handling.
- Improved loading and cutscene transitions.
- Fixed multiplayer network messages occasionally arriving out of order.

### Krigz and World

- Fixed Krigz getting stuck when approaching unreachable generators.
- Improved Krigz's generator target switching.
- Fixed issues with containment cage doors.
- Fixed exploded barrels returning to their unexploded state after loading.
- Improved world-state saving and restoration.

### Cameras and Surveillance

- Fixed Camera Light illumination not displaying correctly through monitors.
- Improved camera exposure and night vision.
- Fixed monitor footage alignment.
- Fixed camera connections failing to restore correctly after loading.
- Reduced monitor highlighting that obscured live footage.
- Improved signal interference behaviour.

### Inventory and Crafting

- Fixed loot pickups not appearing correctly in the inventory.
- Fixed crafting interfaces immediately closing after opening.
- Improved crafting camera transitions.
- Fixed issues when switching from inventory or stats menus to equipment placement.
- Improved crafting menu scrolling and navigation.
- Restored existing loot and fuel pickup sounds.
- Added dedicated placement and pickup sounds for cameras and monitors.
- Improved server-controlled cooking and ingredient consumption.

### Interface and Controls

- Fixed the mouse cursor not appearing when opening the pause menu.
- Fixed the game pausing for everyone when a player opened the pause menu.
- Fixed wristwatch compass and hunger-display updates.
- Fixed stamina depletion and regeneration.
- Fixed the four-hit player-health display.
- Fixed flare-gun HUD icons and ownership visibility.
- Replaced the ability text display with a radial HUD indicator.
- Fixed mouse sensitivity, audio volume and display mode settings.
- Fixed looping world audio not restarting when players returned to its audible range.
- Removed duplicate lobby-search messages.
- Added scrolling credits.

---

## TESTER NOTES

This is still an **Early Access Tester Build**, and some features may require further adjustments before full release.

Please report issues involving multiplayer connectivity, Krigz's AI, camera mode switching, saved equipment connections, crafting, campaign loading, cutscene voting and co-op extraction.

Temporary test inventories, forced nighttime starts and permanently downed Krigz setups are not enabled during normal gameplay.

The Supporter Pack is not yet available. The **Founding Benefactor** title will remain locked until the DLC is released.

Linux support remains experimental, and Steam Deck compatibility has not yet been verified.

---

## THANK YOU FOR SUPPORTING LEGEND OF KRIGZ!

As we approach the full release of Legend of Krigz, your feedback continues to help shape the game.

This update marks a major step forward, introducing new ways to survive, investigate, cooperate and confront Krigz.

Thank you for being part of the journey.

**— Vivid Horizon Games**

---

*Originally posted on [Steam](https://store.steampowered.com/news/app/3580050/view/1846651706682048).*

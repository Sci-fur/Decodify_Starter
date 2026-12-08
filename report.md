# Decodify Docs — Summary Report

What the `docs/` folder tells you, file by file. This is the documentation for
the **Decode December Online Preliminary Hackathon** starter kit: a Phaser 3 +
TypeScript + Vite 2D platformer you expand in **5 hours**. Top 50 teams advance
to an onsite final.

## The contest (Decodify_Problem_Statement.pdf)

- **Task:** turn the working 2-level starter into an original, polished game.
- **Must keep the name "Decodify"** on the title screen, browser tab,
  `package.json`, and `README.md`.
- **Core requirements (R1–R7):** boot cleanly end-to-end; at least two new or
  substantially reworked levels; at least one custom entity/hazard/mechanic;
  polish (feel, sound, HUD, progression); document everything in README;
  pass `npm run check` and submit a clean repo plus a 2–5 minute demo video.
- **Scoring:** Gameplay 30%, Technical 25%, Creativity/Identity 25%, Craft 20%,
  plus up to **+15% optional AI bonus**.
- **Rules:** AI assistants allowed; no hardcoded keys or committed `.env.local`;
  the game must never stall if the AI server is offline; copying the
  `Bouncer`/`Gem` walkthrough examples unchanged only hits the minimum bar —
  originality is rewarded.
- **Deliverables:** repo, green `npm run check`, updated README, demo video
  (~40% gameplay / 30% architecture / 20% AI proof / 10% close), optional live
  URL. **Pressing `U` on Level Select must keep working** — it's the judge
  shortcut that unlocks all levels.

## The guides

| File | What it covers |
| --- | --- |
| `CHALLENGES.md` | The main path: 12 challenges from "add an NPC via JSON only" (no code) through custom enemies, levels, hero art, jump tuning, collectibles, themes, double-jump subclassing, a custom cast, audio, and the optional AI track. Ends with a troubleshooting table and a definition-of-done checklist. |
| `EXTENDING.md` | The "seams" reference — what to touch for each kind of change (NPCs, enemies, hero movement, pickups, themes, levels, audio, AI) and the rules the entity registry relies on (e.g. enemies must join `scene.groups.enemies` or they fall through the world). |
| `LEVEL_FORMAT.md` | The level JSON schema: ASCII tile map + object list, built-in tile kinds (`solid`, `oneway`, `spike`, `spring`), built-in object types (`coin`, `goal`, `enemy.walker`, `npc.keeper`, `platform.moving`), and how `npm run validate` + `registerLevel()` work for file and runtime-generated levels. |
| `CHARACTERS.md` | How to replace art: Path A (edit the Canvas draw functions in `src/core/textures.ts`) vs Path B (PNG in `public/assets/`, preload in `PreloadScene`, point `PLAYER_SPEC.texture` / level `"texture"` at the new key). Includes the 8-frame hero-sheet contract, demo assets, collision-box tuning, and a full troubleshooting table. |
| `ASSETS.md` | Asset policy: zero external assets ship — everything is generated at boot, so no licenses to audit. Lists every texture key/size, pixel-art rules, license-safe sources (Kenney CC0, OpenGameArt, etc.), and why audio is deliberately left as a challenge. |
| `TUNING.md` | Game feel lives in one `TUNING` object (`src/config/physics.ts`), live-editable via the `~` panel with `localStorage` persistence. Documents every knob, the jump-height formula (`v²/2g`), three preset recipes, and how to add new tunables. |
| `AI.md` | The optional +15% track in depth: setup for FreeLLMAPI or any OpenAI-compatible `/v1` endpoint via `.env.local` + the `/llm` Vite proxy, the `ask`/`askJson`/`askLines` client, three demo patterns (dynamic NPC dialogue, generated levels validated by `validateLevel`, generated casts), prompting rules, mandatory offline-fallback behavior, and shipping/security notes. |
| `ISSUES.md` | *(added during our audit)* Six verified issues found in the starter code plus a list of suspected issues that turned out to be handled correctly. |

## The short version

The docs are a complete "how to hack this starter" kit: the PDF defines the
contest and judging rubric; `CHALLENGES.md` is the guided build path;
`EXTENDING.md`/`LEVEL_FORMAT.md`/`CHARACTERS.md`/`ASSETS.md`/`TUNING.md` are the
reference manuals for each subsystem; and `AI.md` is the optional bonus-track
guide. The recurring theme: **everything is a seam** — data-driven levels,
aentity registry, a live tuning panel, and an AI client that must always
degrade gracefully offline.

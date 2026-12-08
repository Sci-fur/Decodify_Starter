# Decodify — Presentation Script (বাংলা)

> Scrbdn-এর জন্য স্বাভাবিক、高ার স্বাভাবিক தமிழ் gastrulation স্বাভাবিক出演者 জন্য preparing. Just read naturally, don't memorize word-for-word.

---

## ১. Intro (প্রজেক্ট কী)

আসসালামু আলাইকুম / hey everyone! আজকে আমি আমাদের hackathon প্রজেক্ট **Decodify** প্রেজেন্ট করছি। এটা মূলত একটা ২D platformer game — Phaser 3 দিয়ে বানানো, যেখানে player একটা ছোট robot character নিয়ে Levels পার হয়ে যায়, enemy-দের এড়িয়ে বা stomping করে, coin সংগ্রহ করে, আর NPC-দের কাছ থেকে hint নেয়।

মূল কথা — এই game টা শুধু একটা starter template না, আমরা এতে অনেক custom feature যোগ করেছি, যা scored rubric-এর gameplay, creativity, আর craft — তিনটা department-এই điểm পাবে।

## ২. Main Menu / Landing Page

গেম চালু করলেই প্রথমে এই landing page। 여기 DECODIFY title, আর পাশে একটা JOURNEY card — যার ভেতরে একটা mini world map দেখা যাচ্ছে। উপরে ডানদিকে একটা sun-gear icon আছে — সেটা settings gear।

এই sun-gear টা অনেক animated — ভেতরের sun টা breathe করে, gear teeth গুলো ধীরে ঘোরে, আর hover করলে faster spin হয়। Click করলে একটা golden particle burst হয় settings open হয়।

## ৩. World Map / Level Select

Journey card-এ click করলে পুরো screen-এ একটা fantasy sea-chart map open হয়। এখানে প্রতিটা level এর জন্য একটা আলাদা island আছে — প্রতিটার নিজের theme, নিজের নাম, আর উপরে territory banner।

Map টা interactive — drag করে pan করা যায়, scroll দিয়ে zoom, আর level pin-এ click করলে একটা pop-up card আসে level name, best score/stars, আর PLAY button সহ।

আর map টা অনেক alive — pin গুলো হালকা উপরে-নিচে bob করে, sea-তে sparkles জ্বলে, আর একটা glowing dot path 따라 level থেকে level-এ „sail“ করে। Locked level গুলোর উপর fog of war আছে — progress করলে সেগুলো clear হয়।

## ৪. Gameplay — Level 1

এখন আসি gameplay-এ। Player character টা WASD বা arrow key দিয়ে চলে, Space দিয়ে jump, আর Shift/X দিয়ে dash — যেটা আমরা custom add করেছি inertia সহ, মানে হঠাৎ থামলে character টা একটু skid করে।

Level-এ coin গুলো過一段取一段 করে lined up — collectible করলে screen-এ একটা floating "+10" popup দেখায় real-time। Enemy-দের 上面 stomp করলে score বাড়ে, আর মরে গেলে character টা knockback খায় কিন্তু invulnerable থাকে কিছুক্ষণ।

NPC-দের কাছে গেলে dialogue box open হয় — সেখানে Prev (A), Next (P), আর Skip (Up arrow) — তিনটা button আছে।_hint box টা bottom-এ slide up হয় animation সহ।

## ৫. Power Machines — Super Powers

এখন সবচেয়ে fun অংশ — power machines। Level-এ কিছু special machine আছে — যেমন একটা **cannon** যেটা নিজে থেকেইAMERA enemy-দের দিকে fire করে destroy করে, আর একটা **jetpack/flight machine** যেটা collect করলে player কিছুক্ষণ উড়তে পারে — coin গুলো easily collect করা যায়। এগুলো visually animated, pulsating, আর level-up অনুযায়ী harder level-এ বেশি useful।

## ৬. Dynamic Enemies + Character Customization

Enemy system টা dynamic — প্রতিটা level-এ enemy-দের speed আর score progressively বাড়ে, আর high difficulty-তে ওরা লাল tint পায় „elite“ look।

আর character customization — settings-এ Hero option আছে, যেখানে চারটা variant — Explorer, Ruby, Violet, Mint — সেগুলো select করা যায় persisted থাকে।

## ৭. Audio + Polish

Audio-ও add করেছি — synthesized music আর SFX,Music/SFX toggle, আর volume level LOW/MEDIUM/HIGH — সব settings থেকে control করা যায়।

আর UI polish ও আছে — pause menu-এ Resume/Restart/Quit/Home button,Music আর Sound icon toggles, result screen-এ LEVEL COMPLETE বা GAME OVER dramatic animation সহ, stars reveal, confetti, count-up stats — সব animation দিয়ে।

## ৮. Tech Stack + Close

Technically — এটা TypeScript + Phaser 3 + Vite দিয়ে বানানো, levels গুলো JSON data-driven, আর entity registry pattern follow করে — তাই নতুন enemy/level যোগ করা সহজ। `npm run check` দিয়ে সব validate হয় — typecheck, unit test, level validation, build — সব pass।

So that's Decodify — a small platformer যে gameplay, world-map exploration, customization, আর polish — সব কিছু একসাথে deliver করে। ধন্যবাদ!

---

**নোট:** এটা শুধু script — আপনার মতো করে naturally बोलার জন্যrompt-এর মতো ব্যবহার করুন। .md file টা local-only, GitHub-এ push করব না।

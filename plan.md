# VET SIMULATOR
## Game Design Document, PRD, UI/UX & AI Agent Implementation Plan
**Version:** 1.0 | **Status:** Proposed design | **Platform:** Browser (desktop + mobile landscape)

> Target: ship a genuinely playable, lightweight pet-shop simulator first, then expand into grooming, vet clinic and animal hospital. Do not build the whole endgame before the retail loop is fun.

## 1. Product vision
- Working title: **Vet Simulator — From Pet Shop to Animal Hospital**.
- Genre: cozy first-person business/life simulation, stylized low-poly 3D, 2D HUD.
- Language: Bahasa Indonesia; English localization can follow. Currency: integer IDR. Fictional shop, brands, clients and medical scenarios.
- Player is business owner/manager, not automatically a licensed vet. Later clinical gameplay is performed through fictional licensed vet staff and abstract decisions. No real medical dosage, diagnosis instructions or procedural treatment advice.
- Reference: Warung Life Simulator (shop loop, phone ordering, physical service, visible upgrades); build original layouts, assets, characters and mechanics, not a clone.
- Scope: single-player, no server/account/payment/ad/multiplayer dependency. No open world, vehicles or complex physics in MVP.
- Visual target: small warm Indonesian neighborhood storefront, cream walls, sage green accents, light wood, friendly stylized pets. No photorealism, excessive UI panels or generic SaaS dashboard.

## 2. Success criteria and pillars
1. Tangible work: walk, pick products, place on counter, restock shelves and complete sales.
2. Meaningful business growth: cash, reputation, skill XP, new rooms and activities.
3. Cozy variety: customers have simple personalities; pets have individual names, moods and needs.
4. Lightweight and reliable: static deployment, offline-capable local saves (offline asset caching optional later), mobile landscape controls.
5. A player understands first interaction in 60 seconds and can complete first sale in 3 minutes (playtest target).

## 3. Core loop and daily state machine
`PREP → OPEN (including SERVICE) → CLOSING → REPORT → PREP` (next day). SERVICE is an activity within OPEN, not a separate persisted phase; NEXT_DAY is a command.
- PREP: review inventory, order stock via smartphone, receive delivery, stock shelves, set prices; clock frozen by default.
- OPEN: tap door sign. Sim time 08:00–18:00; 1 real second = 1 simulated minute (10-minute full shift); tutorial may be shorter. Customer spawn interval 30–55 real seconds, max 3 active clients initially; seeded RNG optional for tests.
- SERVICE: client enters, walks to counter queue; asks for SKU(s) and quantities; player picks shelf items into carry slots, places them in checkout, confirms correct order, collects payment. Show patience bar and order icons. Wrong items can be returned before checkout; expired clients leave and reputation drops lightly.
- CLOSING: no new clients after 18:00; complete active queues or end shift after a 45-second grace period, return unserved cart items. No loss of stock due to cancelled sale.
- REPORT: sales revenue, COGS, expenses, net profit, cash, fulfilled/missed orders, XP, rep, goals. Confirm next day resets day stats and opens PREP. No real-time offline earnings.
- Pause: explicit pause, phone modal, help, and browser hidden pause simulation (including patience, deliveries and movement). No wall-clock catch-up; supplier timers advance in active PREP/OPEN only, independent from frozen PREP shop clock.
- Weekly loop: supplier prices/events, rent, upgrades, regular clients, new service license/equipment purchases; optional long-term goal of building a trusted neighborhood animal hospital.

## 4. Progression (all numbers proposed balancing values)
Cumulative XP thresholds; all requirements ANDed. Level raises automatically when conditions hold; room purchase is separate, paid only after confirmation. Initial Level 1, cash Rp1,000,000, 50/100 rep. XP never spent; lifetime sales exclude cancellations. Level unlocks do not waive required room/equipment/staff. Higher-level rooms may be unlocked but not built if cash is insufficient. For each clinical feature require fictional license/qualified staff flag. Levels 3–10 are roadmap, not MVP acceptance.

| Lv | Name | XP | Additional gate | Unlock / purchase cost |
|---|---|---:|---|---|
| 1 | Pet Shop Pemula | 0 | New game | 6 SKUs, starter counter + shelves |
| 2 | Pet Shop Berkembang | 120 | 15 sales, rep 55 | Extra shelf Rp200k, 6 additional SKUs |
| 3 | Basic Grooming | 350 | 40 sales, rep 60 | Grooming room + kit Rp450k |
| 4 | Pet Care Center | 700 | 20 grooming jobs, rep 65 | Daycare + assistant station Rp700k |
| 5 | Mini Vet Clinic | 1200 | 35 grooming jobs, rep 70 | Consultation room Rp1.5m, vet hire |
| 6 | Veterinary Clinic | 2000 | 30 completed clinic visits, rep 75 | Exam room Rp1.8m |
| 7 | Advanced Vet Clinic | 3200 | 65 clinic visits, rep 80 | Abstract lab/ward Rp2.5m |
| 8 | Animal Hospital | 4800 | 120 clinic visits, rep 85 | Hospital wing Rp4m |
| 9 | Pet Wellness Center | 6500 | 180 visits, 80 grooming jobs, rep 88 | Boarding/wellness wing Rp5m |
| 10 | Pet Care Empire | 9000 | 250 visits, 150 grooming jobs, rep 92 | Full shop expansion Rp8m |

XP: successful retail transaction +8, grooming +18, clinic case +25, milestone rewards (only once, data-driven). Reputation: correct completed order +0.5 (clamp 0–100), abandoned order -1, wrong checkout prohibited; service quality later ±1–2. XP, currency and reputation are separate. Avoid irreversible bankruptcy: when cash < Rp30k and inventory empty, once per day offer optional free emergency starter order with limited stock, no exploitation (once per day, bound to truly empty inventory); no loans in MVP.

## 5. Retail systems (MVP)
### 5.1 Starter catalog (fictional)
| SKU | Product | Unit cost | Default price | Start units | Shelf |
|---|---|---:|---:|---:|---|
| CAT_DRY | Dry food kucing | 16000 | 22000 | 8 | A |
| CAT_WET | Wet food kucing | 7000 | 10000 | 10 | A |
| DOG_DRY | Dry food anjing | 20000 | 28000 | 6 | B |
| LITTER | Pasir kucing | 18000 | 25000 | 6 | B |
| TREAT | Snack hewan | 5000 | 8000 | 8 | C |
| TOY | Mainan hewan | 10000 | 15000 | 4 | C |

Starting stock is a grant, with cost basis as listed; opening cash excludes purchase of starter stock. Level 2: shampoo, bowl, leash, collar, brush, carrier. Use item IDs everywhere; icons and meshes data-driven. Each shelf slot has capacity 12 units, each SKU assigned one visible slot initially. Reserve storage capacity 120 units; delivery boxes retain overflow (don't accept supplier order beyond combined available capacity + expected incoming reservations).
- Inventory buckets: warehouse, shelf, carry, checkout; ordered incoming stock separate. All stock moves conserve unit counts. Carry capacity 4 units initially. Returns go to original shelf or warehouse; no negative quantities. Restock via E interaction, choose SKU and quantity, then transfer.
- Phone supplier: choose quantities, cart, total, ETA (20–35 active seconds), confirm debit once, delivery box spawns outside, receive into warehouse. Delivery fee Rp5k per order. Use weighted average landed unit cost (allocate fee proportionally, preserve integer total via rounding remainder on last unit; keep per-SKU total cost and derive unit basis when selling). Persist pending order IDs, remaining time and fulfillment status.
- Price: default values editable per SKU, valid integer between 80% and 200% of reference cost; customer willingness uses a simple deterministic check based on market reference and generated budget. Show margin preview. Order quoted price fixed when spawned; if stock absent, optional substitution is out of MVP.
- Customer FSM: `spawn → enter → queue → request → checkout → leave`, abandonment path if patience 0. First client guaranteed to request in-stock item; later orders draw from unlocked SKUs, 1–2 distinct SKUs, total <= 4 units. Patience begins when front of queue (45 seconds), other waiting clients may have separate 90-second timer; tutorial patience paused while instructions open.
- Checkout: show SKU quantity required and supplied, snapshot prices, total; finalize only exact match, active customer, valid stock. Cash auto collection in MVP. Cashier change minigame optional later. Transaction atomic: remove checkout units, update cash/COGS/reputation/XP, mark order completed, prevent double submit.
- Daily fixed cost Rp20k at report; deduct once, if cash insufficient store unpaid amount and settle future cash before optional upgrades (no negative cash). Net profit = revenue - COGS - fixed expense - other operating expenses; purchases/upgrade cash outflows separate, do not double count inventory purchases. Upgrades treated as capital cash outflow, no depreciation in game. Round display to integer Rupiah.

## 6. Grooming expansion (Phase 3)
- Book walk-in appointment, see pet card (name, species, temperament, cleanliness, stress, owner request).
- Pick service package: basic Rp45k, full Rp85k, fictional supply cost Rp8k/Rp15k; no real-world care claims.
- Gameplay: drag bubbles over coat silhouette, rinse as abstract progress, dry via gentle timed target, brush along highlighted paths. 15–35 seconds each; keyboard alternative single action with held progress; pause allowed. Stress increases on rushed actions, decreases during calm/rest. Stop/refer if distressed; no punishment of animals, no injury depiction.
- Result: cleanliness, comfort, owner satisfaction, payment/XP. Station cleanup and supply consumption before next pet. Grooming room required, one pet at a time initially. Daycare later with feed/play/rest abstract meters, no medical simulation.

## 7. Clinic and hospital expansion (Phase 4+)
- Hire fictional qualified vet, pay daily wages (e.g. Rp60k); player schedules and manages clinical stations. Consultation Rp100k, standard fictional supply cost Rp20k. Owner can roleplay vet tasks only as guided abstract actions under vet staff mode.
- Queue: reception → owner history card → observation cards → abstract fictional case match → qualified vet resolves or refers → invoice → record → follow-up notification in game.
- Case definitions contain invented labels (e.g. Routine Wellness, Mild Comfort Concern, Requires Referral), not real treatment protocols. Never give real drug doses, clinical procedures or diagnose a player's real pet. More complex cases are handled by staff/referred off-screen. No death, blood, graphic procedures or coercive monetization.
- Higher tiers add appointment calendar, staff shifts, lab as timer-based station, abstract ward comfort checks and service capacity. Clinic record: fictional pet ID, client ID, date, category, outcome, charge, follow-up day. No real personal data collection.
- Staff: role, daily pay, station, shift, skill rating, fatigue; initially at most 1 staff per station, simple queue auto-service, not full NPC AI. Player can still serve shop customers. Add capacity, not idle-only game.

## 8. Variety, missions, retention
- Day 1 tutorial: pick dry food, checkout, receive delivery, open next shift. Use guided arrows, one instruction at a time, skip/replay option. Day 2 price and restock. Day 3 goals and upgrade preview.
- Daily rotating goals e.g. 3 sales, 2 restocks, 1 happy repeat client. Rewards claim once, no streak penalties. Level objectives show XP and gates.
- Events: rainy quiet day, payday rush, supplier discount, kitten adoption fair (future). Event seeded per day, visible before opening; no surprise impossible demands. Reputation influences demand mildly, never exponential.
- Regular clients and pet names: small pool of modular NPCs; simple dialogue variations, recurring pet profile. No generative API required.
- Long term: visible renovation, collectibles, shop name and decorations, achievements. No loot boxes or real-money system.

## 9. World, scene and art direction
### 9.1 Map (top view; coordinates indicative)
```
 NORTH / back wall
 +--------------------+-------------+-------------+
 | storage / supplier | GROOMING L3 | CLINIC L5   |
 | A/B/C product racks| sink/table  | exam/recept.|
 |                    +-------------+-------------+
 | display   aisle    | DAYCARE L4  | LAB/WARD L7 |
 | shelf              |             | HOSPITAL L8+|
 | cashier + queue    +-------------+-------------+
 | door/sign  spawn   | expansion corridor       |
 +-------- entrance --+---------------------------+
 SOUTH / street (small decorative facade + delivery point)
```
MVP only retail room 8m × 10m, warehouse corner and short sidewalk; locked future doors show level gates, no loaded unused meshes. Camera eye height 1.65m, FOV 65–75°, walk 2.5m/s, no jump; axis-aligned collider boxes and sliding collision, no rigid-body physics. Doors and counter interaction within 2.2m. NPC use waypoint graphs, not navigation meshes initially. Pets use idle/tail/walk loops, no complex physics. Color-coded shelves A/B/C, readable icon labels.
- Low-poly meshes: boxes, cylinders, simple bevels; reusable product silhouettes with original labels. GLB only where valuable; primitive fallback. Ambient + directional light, contact shadow blobs, no real-time shadows on low quality. Warm daylight, light wood, matte mint accents, uncluttered scene.
- Palette: cream #F5F1E6, sage #759C85, dark ink #213B34, gold #EAC17A, muted red #C66B61. HUD cream/white translucent panels, not neon; use locally available system font. Rounded 12–16px, consistent icons.
- Asset sources: original primitives or licensed CC0 assets; track license, attribution, source URL in `ASSET_LICENSES.md`; no hotlinking, no extracted reference-game art.

## 10. UI/UX specification
See `ui-ux-preview.html` for standalone clickable layout mockup (not the actual game renderer) and `gameplay-preview.png` for its main-screen screenshot. Main gameplay should leave 65–80% of view unobstructed. Keep menus inside game, not sidebar dashboard.

### 10.1 Main gameplay HUD
```
 [ DAY 03 • 09:25 ] [ Rp 845.000 ] [ ★ 58 ]         [ LV 1 • XP bar ] [⚙]
 [ Misi hari ini ]                              [ Pesanan Rina ]
 [ 2/5 transaksi ]                              [ dry food ×1  ]
                                                [ wet food ×2  ]
                     3D WORLD                   [ patience bar ]
                         + crosshair
                   [ E  Ambil produk ]
 [controls hint]           [1][2][3][4]             [ HP ] [ tas ]
```
- Top left time and cash, top right level/XP and pause. Reputation compact. Objective collapsed by default after tutorial. Right order card only when serving. Center interaction prompt contextual; hidden outside valid range. Crosshair only in first-person play. Four bottom slots show quantity/SKU icon and selected slot.
- Desktop WASD move; mouse look (pointer lock), E interact, 1–4 select, Q return held item, H phone, Tab inventory, Esc pause/release mouse. Arrow keys alternative look/move with clearly labeled help. Click prompt and UI buttons as alternatives. On pointer lock loss pause, show click-to-resume. Do not bind typing in input fields to gameplay.
- Mobile landscape: left virtual joystick, drag right world region to look, interact button right, bottom item slots, phone button. Pointer capture + touch-action none only on game zones; UI scroll works. Tap object as alternative if in range. Portrait shows rotate overlay; menus accessible. No hover-only action. Use safe-area insets, min 44px touch target, text readable at 844×390. Reduced motion and audio sliders.

### 10.2 Phone
Modal shaped like phone on desktop, full-height sheet on mobile; pauses sim. Tabs: Home, Supplier, Harga, Upgrade, Buku, Jadwal (L3+). Supplier rows show stock, cost, +/- quantity, subtotal, checkout. Upgrade cards show locked reason and cost; require confirm on purchases. Back/close consistently returns to world; no nested modal stacking. Phone home shows today's report and new unlocks. Prices accept numeric input + validation. Ledger shows transactions and day summaries. Future bookings and staff app locked until eligible.

### 10.3 Other screens
- Title: shop facade, Vet Simulator branding, Continue (only valid save), New Game (confirm overwrite), Settings, Credits. New game: shop name, start tutorial. Save error recover/export/import.
- Cashier: order checklist, cart contents, total, clear/return action, confirm enabled only exact match; error inline. No confirm twice.
- Grooming: pet portrait/model, request, cleanliness and stress meters with text, task checklist, big action area; results summary, comfort first. Mobile one-hand-friendly.
- Clinic: case card, fictional observation tiles, vet staff availability, refer button, invoice and case record; clear fiction notice. No diagnosis/treatment instruction.
- Day report: revenue, COGS, cost, net profit, cash, customer satisfaction, XP, goals; button Next Day. Show cash outflows separately.
- Level-up: short overlay with level, unlocked features, room cost, go to upgrades; skip animation. Locked doors show level and missing gate.
- Settings: quality Low/Medium/High, sensitivity, sound/music, accessibility, controls, save export/import, restart confirmation. All critical info uses labels, not color only; keyboard focus visible; Esc closes modal before pausing.

## 11. Technical architecture (recommended)
- Vite + TypeScript + Three.js (WebGL2) + plain HTML/CSS HUD; avoid React or heavy game engines unless explicitly needed. Use dependency versions compatible with chosen Node LTS, commit package-lock.json, document Node version. No CDN runtime dependencies. Bundle all assets under relative paths.
- Renderer and simulation separate. Pure simulation functions for economy, stock, progression, time, customers; fixed timestep 1/30 or 1/20 s, capped catch-up; rendering requestAnimationFrame interpolated. Pause only simulation, not UI. UI subscribes to store snapshots (do not re-render DOM every frame). All actions through commands with validation and result codes.
- Input manager switches contexts gameplay/modal/pause, supports keyboard/mouse/touch. Raycast only registered interactables, select nearest within range and line of sight. Object IDs stable; meshes are views of state, not source of truth.
- No network API, backend, database or secrets for MVP. Build static files; STB only serves them. Rendering happens on player device, not STB (unless user actually plays directly on STB).
- WebGL2 unavailable: show clear compatibility screen, no blank canvas; optional later 2D fallback, not MVP. Browser audio resumes only after user gesture.

### 11.1 Repository layout
```
vet-simulator/
  plan.md
  ui-ux-preview.html
  README.md
  ASSET_LICENSES.md
  index.html
  package.json
  package-lock.json
  vite.config.ts
  tsconfig.json
  .github/workflows/deploy.yml
  public/assets/{models,textures,audio,icons}/
  src/
    main.ts
    core/{Game,Clock,Store,Commands,Events,Rng}.ts
    data/{products,levels,customers,upgrades,missions,services}.ts
    systems/{Inventory,Economy,Customers,Progression,Delivery,Save,DayCycle}.ts
    world/{Scene,Shop,Player,Interaction,Npc,Assets}.ts
    input/{InputManager,TouchControls}.ts
    ui/{HUD,Phone,Checkout,Report,Settings,Title,Tutorial}.ts
    styles/{tokens,game,phone,mobile}.css
    types.ts
  tests/{inventory,economy,progression,save,daycycle}.test.ts
  e2e/{retail,save,mobile}.spec.ts
```
Add grooming/clinic modules only after MVP; use interfaces for stations, service definitions and save extensions. Do not create empty architectural layers just for the tree.

### 11.2 State contract (illustrative)
```ts
type Phase = 'PREP'|'OPEN'|'CLOSING'|'REPORT';
type Stock = Record<string, number>;
interface SaveV1 {
  schemaVersion: 1; revision: number; savedAt: string;
  shopName: string; day: number; minute: number; phase: Phase;
  cash: number; xp: number; level: number; reputation: number;
  lifetime: { sales: number; grooming: number; clinic: number };
  inventory: { warehouse: Stock; shelf: Stock; carry: Stock; checkout: Stock; costBasis: Record<string, number> };
  prices: Record<string, number>; upgrades: string[];
  deliveries: { id: string; items: Stock; landedCost: number; remainingSec: number; status: 'pending'|'ready'|'received' }[];
  customers: CustomerState[]; activeOrderId: string|null;
  dayStats: DayStats; ledger: LedgerEntry[]; reportChargedDay: number|null;
  unpaidExpense: number; missionClaims: string[]; emergencyStockDay: number|null;
  tutorial: { step: number; complete: boolean }; rngState: number;
  player: { x: number; z: number; yaw: number; pitch: number };
  settings: { quality: 'low'|'medium'|'high'; volume: number; sensitivity: number; reducedMotion: boolean };
}
```
CustomerState contains id, state, order SKU/count/price snapshots, patience, waypoint progress; DayStats includes revenue, COGS, operating expenses, capital/purchase cash outflow, sales/missed, opening cash. Ledger entries unique transaction ID, integer amount and day, category. Persist only serializable data; recompute scene from save. Extend schemas with migration functions; reject future versions gracefully. Never trust imported JSON without schema validation (including bounds, SKU IDs, allowed states, duplicate IDs, stock/cash consistency). No external file paths in saves.
- Save localStorage key `vet-simulator.save.v1`, backup `.backup`; autosave after atomic transactions, phase change, upgrades and every 30 active seconds; save on visibility hidden best effort. Write new validated serialized data, retain prior valid backup; handle storage quota/private mode gracefully. No save on each frame. Single-tab play (warn second tab and block writes or use revision conflict check). Export/import JSON via file/download; explicit confirmation before import overwrite. GitHub Pages and STB are different origins; migrate manually through export/import. Browser clearing storage loses saves unless exported.
- Commands: `openShop`, `pickup(sku)`, `placeCheckout`, `returnItem`, `restock(sku,n)`, `setPrice`, `orderStock`, `receiveDelivery`, `completeSale(orderId)`, `closeShop`, `nextDay`, `purchaseUpgrade`, `claimMission`. Validate phase, proximity where relevant, capacity, funds, unlocks and unique IDs. Atomic apply or reject without mutation. Use stable events `SALE_COMPLETED`, `LEVEL_UP`, `DELIVERY_READY`, `DAY_ENDED`.

## 12. Performance budget and responsive constraints
Proposed targets, not benchmark results:
- First playable retail load <= 5 MB compressed, JS <= 600 KB compressed, avoid large texture files. Prefer texture atlas 512/1024; lazy load future rooms. Use InstancedMesh for repeated product props, shared geometry/materials, dispose assets when removed.
- Retail scene <= 80k visible triangles, <= 100 draw calls (measure renderer.info), <= 5 NPCs, <= 1 active light with shadows on high only. Low quality DPR 1 or below if needed; medium cap 1.25, high 1.5; cap pixel buffer, disable expensive postprocessing. Measure before optimizing.
- Aim 60 FPS on mainstream desktop and 30 FPS on modest mobile (test actual devices; no guarantee for STB GPU). Avoid per-frame allocations; stop rendering or throttle when hidden. No heavy physics, SSAO, bloom or realtime reflections. Pause audio on hide.
- Test 1366×768, 1920×1080, 844×390 and 390×844 (rotate prompt); Chromium, Safari, Firefox where supported. Verify no clipping, horizontal scroll or accidental page zoom in game. HUD accessible by keyboard.

## 13. Delivery milestones (agent execution order)
| Phase | Deliverable | Exit gate |
|---|---|---|
| P0 | Repo + Vite + TS + scene + input + HUD | walk, look, collision, interact prompt; build works |
| P1 | Retail vertical slice Level 1 | one customer, correct sale, cash/XP, restock and delivery |
| P2 | MVP polish Level 1–2 | full day cycle, goals, level/upgrade, prices, save, touch, deployment |
| P3 | Grooming L3–4 | station, pet UI, service, reward, staff/daycare minimal |
| P4 | Clinic L5–6 | qualified vet hire, abstract case, record, invoice/referral |
| P5 | L7–10 expansions | lab/ward, staff capacity, additional rooms, balancing |

### MVP acceptance tests (must pass before P3)
- [ ] New game starts with Rp1,000,000 and starter stock; level 1 and valid HUD.
- [ ] Player walks around room, cannot walk through counter/walls; desktop and touch interactions work.
- [ ] Client spawns after opening, asks SKU/count, correct checkout earns quoted price once and 8 XP; wrong/incomplete checkout rejected without mutation.
- [ ] Return cart/abandoned customer returns items without loss; no negative stock.
- [ ] Supplier checkout charges once, timer pauses in modal, receive once, restock updates visible stock; insufficient funds rejected.
- [ ] Price edit validated; already spawned order retains quote. Daily report net profit and cash reconciliation correct, fixed expense charged once even on reload.
- [ ] Level 2 only when all gates met; upgrade charges once, unlocks shelf/catalog; future rooms visibly locked.
- [ ] Save reload restores inventory, cash, day phase, active customer, delivery timer; no duplicate sale/expense. Import rejects bad/future schema, backup recovery and export/import tested.
- [ ] Phone and pause freeze time, patience, delivery and movement. Browser tab hide freezes state. Keyboard focus and touch controls work, no pointer lock required on mobile.
- [ ] `npm ci`, `npm run typecheck`, `npm test`, `npm run build` succeed; e2e tests cover retail flow and mobile at least in Chromium. GitHub Pages path /vet-simulator/ loads with no missing asset/console error. Test on STB served path before final production.
- [ ] No runtime requests to external CDN, no secrets, attribution included, no fake feature buttons in production MVP (locked explicitly marked).

## 14. Deploy plan: GitHub Pages → STB
1. Create repo `vet-simulator`, initialize Vite vanilla-ts + Three.js, commit lockfile. Scripts: `dev`, `typecheck`, `test` (Vitest), `test:e2e` (Playwright), `build`, `preview`.
2. `vite.config.ts`: `base: './'` for portable static entry with no history router; use `import.meta.env.BASE_URL` for public assets and relative imported assets. Verify on nested path. If using absolute project base instead, set `/vet-simulator/` on GitHub and rebuild for STB path. Do not hardcode `/assets/...`.
3. In repo Settings → Pages, choose GitHub Actions. Workflow on push main and manual dispatch, permissions contents read/pages write/id-token write, concurrency group pages, Node supported LTS, `npm ci`, typecheck/test, `npm run build`, configure Pages, upload `dist`, deploy Pages. Pin official action releases or SHAs verified at implementation time. Do not deploy on failed checks. README documents URL and troubleshooting.
4. Expected project URL `https://<username>.github.io/vet-simulator/` (placeholder). Test actual deployed route, assets and local save.
5. For STB: build on developer PC/CI, copy **contents of dist/** to web server directory (e.g. `/var/www/html/vet-simulator/`, adjust to actual server). Existing Nginx/Caddy/Apache serves static files, no Node process needed. If existing Cloudflare Tunnel, route through current origin as configured; no need to expose new port. Set HTML cache short/no-cache, hashed assets long immutable; verify MIME types `.js`, `.glb`, `.json`, `.wasm` if used. Avoid caching saves (local only). Keep previous dist for rollback. Actual STB OS, paths, server and tunnel config need verification; no credentials included.
6. Smoke test from phone/PC on GitHub and STB, including subfolder, refresh, audio, export/import. STB hosting resources serve files; client GPU does rendering. If playing directly on STB, separate WebGL capability/performance test required.

## 15. AI agent master prompt (copy to coding agent)
You are a senior game developer and UI/UX engineer. Implement Vet Simulator using this plan as source of truth and `ui-ux-preview.html` as layout reference, not production code. First inspect existing repo; do not overwrite unrelated work. Report any incompatible existing setup. Use Vite + TypeScript + Three.js and static local-only architecture. Build Phase P0, then P1, then P2; do not implement P3+ until MVP gates pass. Start with original primitive assets and a genuine first-person walkable scene, not a dashboard or static mockup. Implement validated atomic commands, deterministic testable simulation and local save schema before complex features. No fake buttons or placeholder flows presented as working. All UI labels in Bahasa Indonesia, prices in IDR. Keep mobile landscape usable and performance within budget; profile rather than claiming FPS. Use original/licensed assets only, no copied reference game visuals. For future clinic features use fictional abstract cases under qualified vet NPCs, no real medical procedures. Add README, tests, CI and GitHub Pages workflow. Use relative base paths and no backend. For every phase: list files changed, run tests/build, report actual results and known issues, update progress checklist, then proceed if gate passes. If a gate fails, fix it before extending scope. Ask only when a destructive operation or unavailable credential is truly required. Do not claim deployment until actual deployed URL is verified. Do not add secrets or push to a remote without permission.

## 16. Decisions / open items
- Proposed numbers, style, 10-level structure, first-person camera, offline local save, fictional medical scope are design decisions, not user-confirmed balance. Adjust via playtests without hardcoding values.
- MVP deliberately excludes grooming and clinic until Level 1–2 retail is solid; full game roadmap includes both.
- UI preview is an interactive layout mockup, not a playable Three.js implementation; art is illustrative.
- No GitHub repo, STB server, real device performance or clinical realism tested during planning. Agent must verify before deploy.
- References: https://play.google.com/store/apps/details?hl=id&id=com.neopawstudio.warunglife ; https://vite.dev/guide/static-deploy ; https://threejs.org/manual/pages/responsive.html .

# THE UNBOUND — BETA UPDATE BACKLOG

Seed entries for the subscriber email channel: the past week's pours, written
the way a player would want to read them. Newest first. Every entry below is
live in the game today.

---

<!-- ================================================================
INTERNAL — NOT PART OF THE EMAILS. Facts for the team only.

HOW BETA SIGNUPS ARE STORED TODAY
- The signup lives on the landing page: BetaSignupPanel (site/src/components/
  BetaSignupPanel.tsx), mounted on the landing scene. It POSTs the visitor's
  email to /api/beta-signup.
- The server route (site/src/game/beta-signup-route.ts) validates the address,
  trims and lowercases it, and stores it through addBetaSignup in the game
  store (site/src/game/store.ts).
- Storage is the game's Postgres database, table beta_signups, two columns:
  email and created_at. Inserts run ON CONFLICT (email) DO NOTHING, so the
  list is deduped — a repeat signup is stored once and still answered as a
  success. A read path exists (select all, oldest first) for pulling the list.

WELCOME EMAIL / UPDATE SEND PATH
- None exists. The signup is capture-only by design: the route's own header
  states "nothing is emailed from this route," and the panel states "no mail
  is sent from here." There is no welcome email, no update-send machinery,
  and no mailer wired to the signup list anywhere in the signup code.
- Consequence: these backlog entries are copy only. Sending them to the list
  is a separate build that has not been made yet.
================================================================= -->

## November 29, 2026 — The Groundskeeper's View, and a Hold Full of New Law

The biggest pour of the week landed tonight, on every world at once.

- **The Groundskeeper's view is open.** Step into the colony POV and look out over your own land — your sites, your ground, yours to walk with your eyes before you ever set foot out there.
- **Ship fire-control is in.** Your logistics officer reads the field, a target gets painted, and the gunner swings and locks. Ships fight like crews now, not cannons on a rope.
- **Codices open easier, and daily deeds pay better.** The Chronicle's road got shorter at the front and richer along the way.
- **Compensation is law.** Lose troops defending what's yours, and supplies come back toward rebuilding them. The arena still pays nothing — some fights you pick yourself.
- **The alliance war-chest is real.** Alliances that fight together build the chest together, and it pays the fighters who earned it.
- **Build queues and the reinforcement bin.** Line the work up and let the colony work the list; reinforcements stand ready in the bin instead of vanishing.
- **New colonies found under the race you pick.** Your world, your people, from the first stone.

## November 29, 2026 — The Grays Stand Alive, and the Machines Wear Their Paint

Two pours this afternoon put real bodies and real machines on the ground.

- **Grays troops now stand alive on the ground** — breathing, shifting, real motion where the statues used to be.
- **Your buggy and your frigate wear their true painted models** on the ground, for every race — turn around them and the paint holds from every side. No more stand-ins doing an impression of your machines.

## November 29, 2026 — Every Camp Wears Its Own Face

This morning's pour fixed a wrong nobody should have had to see.

- **Race-true skins are wired in, everywhere.** Your camp wears your race's art — your troops, your ground, your doors. No more standing in another race's camp wearing another race's face.
- **Saved loadouts are in.** Build a loadout once, name it, and call it back in one tap — racks and presets, saved the way you left them.
- **Resupply runs by hand and by line.** Commit supplies where you stand, or send them down the line — you choose what goes where.
- **The buggy's gunner seat is live.** Step into the gunner's own room — full-circle optic, radar live — while the buggy drives on or sits parked. The cockpit never blinks.

## November 27, 2026 — The First 3D Models Step Into the Game

A door opened this week that doesn't close.

- **The Grays Warden stands in the Cave** — a full painted 3D model on the holo stand, the first of his kind in the game.
- **The Draconian buggy sits in the Cockpit** in full 3D paint, and **the Watcher ship rides the Shipyard stand** the same way.
- These are the game's own models, built for these races and no other. The stands are ready for the rest of the line.

## November 26, 2026 — The Turret Line Goes On Sale

- **Every turret family is on the shelf** — the full line of emplaced guns, painted and priced, ready to plant around what you've built.
- **The beam turret leads it**: a continuous beam that burns deeper the longer it holds its target. Ablative armor is its answer — plan accordingly.

## November 25, 2026 — What You Tap Is What You Get

- **Click-truth is live.** The game audited every tap and click it owns — what you point at is what answers. No more doors that open the wrong room.
- **COMMIT SUPPLIES stands in every site box.** Wherever a site stands, its box now takes committed supplies — the rear end of the war got its paperwork in order, so the front end never starves on a technicality.

## November 23, 2026 — The Rooms Move Into the Game

The rooms you watched being built in the Lab came home tonight — all of them, in the game, on every world.

- **The Barracks and its Cave**, where your troops stand in their own ground, in their race's colors — never on cards.
- **The Forge**, furnace alive, heat you tend with your own hands.
- **The Operations Room** — the torn-open globe with the war watched live inside it, and JOIN standing in the tear.
- Every other room on the roster came with them, and **the stuck-at-zero timers are fixed** — clocks read true again on old saves and new.

## November 23, 2026 — New Faces, New Guns, a Fair Store

- **The Reaver and the Thunder got their true fronts** — new faces on the ground and new portraits where you pick your troops. The Reaver's portrait had never existed; it does now.
- **Seven turret families wear their paintings** on every face the game shows them — bench, store, and emplaced on the ground.
- **The beam turret was written into the game** as a kind of its own — coils, lens, and a beam that rewards a steady hold.
- **The store took a fair-price pass**, and the **Quartermaster's Reserve** joined the shelf.

## November 22, 2026 — Salvage, Jump Drives, and No Ship Left Stranded

A full day of pours rebuilt the space between the stars.

- **Salvage is live.** Wrecks persist on the field, and anyone with a fitted salvage module can work them — from the ground, or from a ship hanging low over the bones. What's left of a ship is worth something again.
- **One continuous solar system.** The long transit is gone — belts, worlds, and stations share one sky now, and **jump drives** carry you across it.
- **Ships read as bearing and distance on the scan** — and a cloaked ship reads as nothing at all.
- **No ship gets left stranded.** A dry ship still boards. The Recovery window rides in both seats and stands beside her on the ground: refuel where she sits, call the carrier, or take the tow — from the deep field, with nothing between you and home but the call.
- **The Tender joins the fleet** — the support hull that keeps the others flying — alongside new race hulls.
- And the ground itself got honest: hills read as hills again, the radar shows its own range on the glass, and the game stopped signing players out on a weak signal.

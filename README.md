> [!IMPORTANT]
> **Current rules version: Print Wave 3 - Alpha 5.** The system follows the Print Wave 3 Alpha 5 rulebook. [See what is included](#alpha-5--fully-updated).

[![ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/W7W01A1ZN1)

![Foundry v13 (v5.4.1)](https://img.shields.io/badge/foundry-v13-green?style=for-the-badge) ![Foundry v14](https://img.shields.io/badge/foundry-v14-blue?style=for-the-badge)  ![Github All Releases](https://img.shields.io/github/downloads/mordachai/vagabond/total.svg?style=for-the-badge) ![GitHub Release](https://img.shields.io/github/v/release/mordachai/vagabond?display_name=tag&style=for-the-badge&label=Current%20version)  [![Forge Installs](https://img.shields.io/badge/dynamic/json?label=Forge%20Installs&query=package.installs&url=https%3A%2F%2Fforge-vtt.com%2Fapi%2Fbazaar%2Fpackage%2Fvagabond&color=bf360c&style=for-the-badge)](https://forge-vtt.com/bazaar/package/vagabond)


# Vagabond - Pulp Fantasy Roleplaying Game

This is an non-official adaptation for Foundry VTT of **Indestructoboy's (Taron Pounds)** RPG system, **Vagabond**. 

Check the awesome books here: [Vagabond - Land of the Blind](https://landoftheblind.myshopify.com/products/vagabond-pulp-fantasy-rpg-core-rulebook). 

_You need the book (digital or paperback) to have access to the compendia containing the content._

---

### Alpha 5 — fully updated

The system follows the Alpha 5 rulebook:

- **All Classes and their features**, with the new Barbarian, Bard, Dancer, Druid, Gunslinger and Rogue features
- **Spells** rewritten, with the new **Disguise**, **Doom**, **Hand** and **Missile**, and the rules for controlling Spell Beings
- **Perks** and Ancestries, with the new **Corpse Exploder**, **Covering Fire** and **Shieldmaster**
- Weapons, Armor, Alchemical Items, Starting Packs and **15 new Relics**
- Bestiary and Humanlike NPCs
- **Build Guides** (Appendix C) as ready-to-play Level 1 characters, regenerated for Alpha 5
- Leveling, Statuses and core rules
- **Defense rules**: the highest die of your Defense Weapons reduces the damage, plus **Crit Defense**
- **Ability Redundancy**: the Character Builder and Level Up ask for a replacement when a hero would get a Perk or Spell they already have

Existing worlds update automatically: characters and compendium copies follow the new rules after the update (see the Compendium Update Report). Perks and Spells that Alpha 5 removed are taken off the characters, and a chat card tells each player what to pick again.

---

## Features

### **New feature:** Relic Slots

Turn any weapon, armor, gear or alchemical into a Relic. Give it Relic Slots, drag Relics onto them and the item gains their Powers on the spot.

<img width="501" alt="image" src="https://github.com/user-attachments/assets/c0e7fb68-b8ad-46ac-830d-e63bed5e65b0" />

- **Drag and drop:** set **Relic Slots** in the item's Handling section, then drag any Relic from a compendium or an inventory onto a slot. Click a slot to read the Relic or remove it. A Relic taken from an inventory goes back there when you remove it.
- **Powers that work:** a **Bonus - Weapon +2** adds +2 damage to attacks with that weapon only, and Merchant **Midas Touch** still boosts it.
- **Is Relic:** one switch decides if the item counts as a Relic, so it gets through **Physical vs. Non-Relics** Immunity. Attaching a Relic turns it on; the GM can turn it off any time.
- **Book rules:** Bonuses are not cumulative (the higher one stays), Cursed Relics stay Bound until the GM lifts the curse (red diamond, the tooltip names the curse), Bound requirements carry over, and Consumable Relics are used up when the item is used.
- **On the HUD:** each item shows a Relic counter; click it to see its slots and drop new Relics right there.

---

### **Changed:** Loot and Animations

<img width="950" alt="image" src="https://github.com/user-attachments/assets/070f9a7b-c99a-4b03-8fc4-aaa6f10e83f7" />

Two integrations got simpler and more modern:

- **Canvas Loot replaces Item Piles.** Drop, throw, pick up and hand items over right on the map, with Vagabond chat cards and a Show button that pans to the loot. Easy to set up, see [Canvas Loot integration](#canvas-loot-integration).
- **Weapons and items animate with Automated Animations.** The old per-item Item FX is gone: weapons, alchemicals and relics now use pure [Automated Animations](#automated-animations-integration), and Vagabond ships a ready-made menu for every compendium weapon (English and Portuguese). Just import it.
- **Spells keep their own FX.** Spell animations stay where they were, in the game settings: **Vagabond Settings > Visual FX** (see the [Sequencer Animations Panel](#new-feature-sequencer-animations-panel-youtube-video-below)).

---

### **New feature:** Disguised Curses

The book says a cursed item looks like a good one until it is revealed (Armor of Vulnerability shows up as Armor with the opposite plus). Now the GM can hide that from the players.

- **Disguise:** open a cursed item and click **Disguise** on its sheet (GM only). Players now see a normal Relic, like "Light Armor (+1)", with no curse marks. The curse still works.
- **Edit the disguise:** the name and description are filled in for you; change them as you like, and your edits are kept for next time.
- **Reveal:** only the GM reveals it, with the **Reveal** button on the sheet. A chat card tells the table what the item really is.
- **Ready to use:** the Armor of Vulnerability Relics already come disguised as Light / Medium / Heavy Armor (+1 / +2 / +3).

---

### **New features:** Build Guides and Alchemy Lab [YouTube video below](https://youtu.be/USKwZxF5lJA)

[![Build Guides and Alchemy Lab](https://img.youtube.com/vi/USKwZxF5lJA/0.jpg)](https://youtu.be/USKwZxF5lJA)

- **Build Guides:** in the Character Builder, right after Ancestry, choose **Use a Build Guide** or **Build from Scratch**. Pick from the book's 40 ready-made Level 1 builds, shown as flip cards (front: Stats, HP, gear, Spells, Perks; back: how the build grows to Level 10). Play it as it is or customize it in the Builder. GMs can hide guides from players.
- **Alchemy Lab:** Alchemists get an Alchemy tab on the sheet and an Alchemy panel on the HUD: **Catalyze**, **Mix** and the formula **Library** in one place, no popups. Pick new formulae in the Level Up menu and in the Character Builder.

---

### **New feature:** New Downtime panel

<img width="950"  alt="image" src="https://github.com/user-attachments/assets/25ad4757-6b0f-40d5-aa0d-1d277e708910" />

- **Shift tracker:** one 4-Shift clock per Day. A downtime starts at 1 Shift; add more with **+** (a whole Day, or longer if the GM allows). Each activity spends a Shift, and the icons show what each Shift was used for.
- **Activity mosaic:** Craft, Study, Foraging, Hunting and Other Activities as picture tiles, plus Rest and Breather. Click a tile to open its options and the book's text; the yellow button does it.
- **Book rules:** Foraging and Hunting roll a Survival Check first (Crit = double / choose the Beast), Foraging adds the Rations or Materials to your inventory, Other Activities get +1 per 10g invested, Breather eats a Ration once per Shift, Rest pays for lodging.
- **What you have, at a glance:** Materials and Value per Shift for Craft, Survival Difficulty for Foraging and Hunting, your coins for Rest and Other Activities.

---

### **New features:** Stores

Shops are now a real thing at the table. Create a **Shop** actor, stock it, drop its token on the map and let your players go shopping — prices, change, stock and receipts are all handled for you. _Map: The City of Greybanner - 2 Minutes Tabletop_

<img width="652" height="733" alt="image" src="https://github.com/user-attachments/assets/c6023070-d224-4c84-84e4-7038220c7bfd" />

<img width="950" alt="image" src="https://github.com/user-attachments/assets/650824dc-b5b3-45b9-88d1-f99bb3035589" />

- **Store window:** a banner with the shop art and the merchant, a category sidebar (Armor, Weapons, Gear, Alchemical, Relics, with sub-categories), search, sort, and grid or list view. Every ware shows its price, Slots, stock left and key stats (weapon damage per grip, armor rating, alchemical damage).
- **Carts:** buy through a **Personal** cart (your character's purse) or a **Party** cart (the party treasury, items go to the party). Checkout is all-or-nothing, makes change automatically and warns you before you overflow your Slots.
- **Selling:** drop an item from your character or your party onto the sell zone. The merchant pays the ratio the GM set for that shop.
- **Stocking in seconds (GM):** drag an item, an item folder, a whole compendium or a compendium folder onto the shop. Duplicates are skipped, and each ware keeps its source folder as its category. Set per-item prices, sales, featured wares, limited or unlimited stock, hidden and no-buy flags.
- **Pricing (GM):** markup, sale discount, buy ratio, an optional Presence discount and a per-character attitude (Hostile to Allied) that moves prices. Hover any price to see the breakdown.
- **Receipts:** every purchase and sale posts a chat card (public, private or off, your choice in settings).
- **Open and Close for business:** Use the **Open / Close Stores** button on the scene controls (pick one shop or All), the toggle on the shop sheet, store banner or token HUD, or these GM Tools macros: **Open All Stores** and **Close All Stores**. The shop sheet can also create a hotbar macro that toggles that one shop, see below.
- **Macro API:** `game.vagabond.shop.openShop(shop)`, `.closeShop(shop)`, `.toggleOpen(shop)`, `.setAllOpen(true|false)`, `.open(shop)` (view the store as GM), `.buy(...)`, `.sell(...)`.


### **New features:** Workbench and Alchemists Lab

One **Workbench** for everything crafted at the table. Open it from the character sheet, the Character HUD menu or the Craft card in Downtime.

<img width="950" alt="image" src="https://github.com/user-attachments/assets/304b9a49-d850-477c-8ed3-184710b1030f" />

<img width="950" alt="image" src="https://github.com/user-attachments/assets/a5b71f9f-0e67-460c-b9d7-67e656b63851" />

- **Craft:** a searchable catalog of everything craftable. Add items to your Projects, split a Shift across several of them by type how much effort (in currrency) you want to invest on it or use Auto-fill.
- **Projects:** unfinished work lives in your inventory as an item and becomes the finished item when done.
- **Materials:** tracked and spent for you as you work.
- **Scrap:** break items down into Materials.
- **Alchemy:** Alchemists learn formulas at level-up and craft them from a dedicated tab, including Prima Materia.
- **Alchemist features:** Eureka, Potency and thrown alchemicals are automated.
- **Mix:** combine two alchemicals into one temporary Mixture, with the merged damage, statuses and companion card handled for you.
- **Relics:** forge powers onto items and combine relics, for now through macros (`game.vagabond.craft`).
- **GM control:** a **Crafting & Relics** settings menu for every option, plus optional GM approval through a chat card.

---

### **New features:** PW3 Alpha V2 Ruleset

<img width="950" alt="image" src="https://github.com/user-attachments/assets/2cdfc134-11a7-4419-9480-be8d9cdfbafe" />

- **Flanking:** automatic detection on the canvas. When two or more enemies are Close (grid-adjacent) to a foe no more than one size larger, the foe is marked **Flanked** — Vulnerable, taking +2 damage from attacks — and the attackers are marked **Flanking**. Multi-cell tokens count every occupied square, and the statuses update live as tokens move and on each attack.
- **Weapon properties overhaul:** properties reviewed and expanded, with many more of them now resolved automatically during attack and damage rolls instead of by hand.
- **Defense property — block with a Shield:** when an attack calls for a Save, the chat card now shows a button to defend with an equipped Shield instead of rolling the Save.
- **Equip up to 3 Slots of weapons:** you can keep up to three Slots' worth of weapons equipped at once, counted by weapon Slot size and tracked separately from the two-hand pool.
- **Inventory fix:** a stack of Slot 0 items (e.g. ×10) now counts as 1 Slot total instead of 0.
- **Keep items fresh:** a new GM macro, **Sync Items From Compendium**, re-pulls the current compendium version of items already on sheets and tokens after an update, so nobody is stuck with a stale copy. Per-instance state (quantity, equip, grid slot…) is kept.

> IMPORTANT: Only the rules and calculations were updated. Classes, NPCs, Perks, Ancestries and even the Gear were not touched yet. We await until the book is released. 

---

### **New feature:** Combat Carousel & Enhanced Encounters [YouTube video below](https://youtu.be/neHg99dUvrw)

[![Combat Carousel](https://img.youtube.com/vi/neHg99dUvrw/0.jpg)](https://youtu.be/neHg99dUvrw)

- **Drag drop turn order:** move factions and players around to set the turn order
- **Combat carousel:** easy to use overlay on canvas, flip cards to check info, players can reorder their group at will

#### Combat Carousel commands:
- **[Left click]:** select token  or pan to token (depends on your setting)
- **[Right click]:** flip card, icons are buttons to change values
- **[Double click]:** activate card (if you dont want to start the encounter, using it just like a marker for the table)
- **[Alt + Click]:** target token
- **[Drag group / cards within group]:** change order (players are free to reorder themselves)

### **New feature:** Glyph and Imbue Deliveries and new Light system [YouTube video below](https://youtu.be/4S1gI0uUMe)

[![Magic Casting HUD](https://img.youtube.com/vi/4S1gI0uUMe4/0.jpg)](https://youtu.be/4S1gI0uUMe4)

- **Imbue:** cast a spell onto a weapon, using the attack roll as the check.
- **Glyph:** place a glyph on the map that triggers whenever you want.
- **Light Sources:** torches, candles, lanterns and the like now apply real token light when used, with a burn-down timer: real time like Shadowdark, hourly (6 segments), or per Shift (4 segments) shown as a Progress Clock.
- **Hand limits:** equipped weapons now respect grip — a Two-Handed weapon, or a Versatile one used in 2H grip, fills both hands and prevents equipping anything else.
- **Trinket gate:** casting now requires an equipped trinket or a weapon, if you have the Gish Perk

---

### **New feature:** Characters and NPCs HUD

You know what's even better than a small stylized character sheet? No sheet at all! Now the same info you have on the char sheet you have it available at a small HUD that you can place anywhere on the screen.

[<img width="950" height="534" alt="HUDS-play" src="https://github.com/user-attachments/assets/8f3f9aad-080e-4e97-b156-49bac0b7af5c" />](https://youtu.be/S4fXJPoM0oA)

#### Using it:
- open the menu tabs in the bottom of the HUD, drag and drop gears and spells on the slots
- drag and drop weapons in the two circular weapon slots. Vesatile weapond will dispplay an  icon indicating if they are being used as One or Two Hands, click the icon or the context menu to change (right click)
- Spells are mean to work with the new Spell HUD released earlier

---

Multiple ways to open: 

Select your character token, that's it. You can turn this of in the **Vagabond Tools**, on the scene controls. But even with the automatic opening turned off you can still call it using the Open Selected Token HUD button in Token Controls (select your token first):


---

In the character sheet, in the **header controls**:


<img width="544" height="483" alt="image" src="https://github.com/user-attachments/assets/812ae3c7-b2a3-49dc-b2a8-2aa274d9823a" />

---

**Right click on the portrait** will give you more options:


<img width="516" height="263" alt="image" src="https://github.com/user-attachments/assets/bdd42738-4d78-4199-8a49-1de9e6d92a09" />


### **New feature:** Casting HUD [YouTube video below](https://youtu.be/r31Fz8pPLgg)

New Casting dialog to help the player better understand how magic flows in game, mana consumption and all. 

[![Magic Casting HUD](https://img.youtube.com/vi/r31Fz8pPLgg/0.jpg)](https://youtu.be/r31Fz8pPLgg)


### **New feature:** Automations (YouTube video below):

[![Vagabond for Foundry VTT - V5 Automations](https://img.youtube.com/vi/DtV1JWSCz90/0.jpg)](https://youtu.be/DtV1JWSCz90)

- Weapon properties automation: Vicious, Entangle and Cleave.
- On Hit Effects: items, spells and npcs actions can deal statuses and generate Cdx properly. And the Cdx dice will deal damage when rolled.
- Crit evaluation: If you Crit on combat, you can toggle: Receive the Luck point or deal more damage (default is Damage, click the Crit badge to toggle). Note: Crit on spells in general changes the die size of countdown effects, so you need to manually change those back for now.
- NPC Action Recharge: if the Action has a Recharge field (works for Cdx only) the action is marked as spent and an hourglass icon appear. Click the hourglass to roll. The recharges cards in chat are GM only, but you can make them public in Game Settings.
- Classes Features: Barbarian - Rage: Automated with active effects, but you need to set the exploding dice in the weapon manually.
- Classes Features: Fighter - Valor: Automated with active effects.

---

### ~~**New feature:** Item FX — Per-Item Animations:~~
_Removed: weapons, alchemicals and relics now animate with [Automated Animations](#automated-animations-integration)._

~~Weapons, alchemicals, and relics can now have their own Sequencer animations configured directly on the item sheet. Set different files and sounds for hits and misses, choose between melee (impact at target) and ranged (beam to target) styles. For weapons the animation type is derived automatically from the weapon skill. Requires the Sequencer module.~~

<img width="498" height="905" alt="image" src="https://github.com/user-attachments/assets/15c8ba80-a0d2-4343-b6c3-5221cf7f096d" />

---

### **New feature:** Focused Spells:
Spellcasters now have a **Focus** track visible in the Spells panel. The Mana icon in Combat encounter also highlights if any spell is marked as Focused.

<img width="902" height="872" alt="image" src="https://github.com/user-attachments/assets/44f8742b-3f5a-42bf-afee-3f8c1f34c667" />

---

### **New feature:** Sequencer Animations Panel (YouTube video below):

[![Vagabond for Foundry VTT - Sequencer Panel](https://img.youtube.com/vi/jNJQ5M6nDSc/0.jpg)](https://youtu.be/jNJQ5M6nDSc)

### **New feature:** Full Homebrew:
Always wanted a system to call it yours? now you have it. With the new homebrew panel you have the freedom to edit almost everything in the system from names to formulas, dice rolls and limits. And after that export and import other homebrews to play in your tables.

<img width="950" alt="image" src="https://github.com/user-attachments/assets/9a551711-ccec-44cf-93b2-6d508a980f13" />

Remember that when you change a key you effectively break the use of that particular element in the system, so if ypu want to change more than labels go for it, but go full: create new items, classes, perks, ancestries and so on, after you have set your system. Save it, name it, share it!

You can always reset to the default table, so mod to your heart content. 

---

### **New feature:** Party Sheet and Vehicles (YouTube video below):

[![Vagabond for Foundry VTT - Party Sheet](https://img.youtube.com/vi/nol-E072Weo/0.jpg)](https://www.youtube.com/watch?v=nol-E072Weo)

GMs can check main data of the party in a easy way, including a mini dashboard that you can position anywhere (compact mode). And beyond that this sheet can be used for a party vehicle!

From simple rides to complex airships, it allows the creation of multiple parts where you can place crew members and request rolls. Each part has its own individual HP, Armor, and Damage. All vehicles also have a Cargo section where you can place any number of Container items. With this, you can have huge transporters with high capacity and smaller stashes for your smugglers, all in the same vehicle. The parts system gives you freedom to choose the level of complexity you want at your table.

---

### **New feature:** Level Up menu
Click on the XP label at the top right of the character sheet to open the level up menu

<img width="921" alt="image" src="https://github.com/user-attachments/assets/8d1c25e1-886a-4d0a-9900-d6dba9f5901c" />

---

### **New Character Sheets** Styles: Light and Dark Themes

<img width="879" alt="image" src="https://github.com/user-attachments/assets/28b14f20-b3ee-4559-802a-1f0ee47a084e" />

<img width="950" alt="image" src="https://github.com/user-attachments/assets/acd67bde-f160-4657-8ee5-b9df30f20d30" />

<img width="950" alt="image" src="https://github.com/user-attachments/assets/7c354cfc-f2a3-4616-be9c-828b795d836b" />

Click on the right margin of the top sheet to open it! 

To alternate between the styles toggle the Application style:

Game settings >> Core >> Configure interface >> Applications.

It does not affect Foundry appearance, only in game dialogs and theme.

---

### Combat Encounters
Dedicated combat encounters with per factions separation: Heroes, NPCs, Neutrals and Secrets (set these in Token >> Appearance >> Token Disposition), with settings to add custom initiative for going in order or through "popcorn initiative" where the table decides the order at will.

<img width="308" alt="image" src="https://github.com/user-attachments/assets/965d02e5-13bd-456b-b2ec-33f154b5d356" />

---

### Clocks, Trackers & Countdown Dice
Track tension and time directly on the canvas without needing external modules.
- **Progress Clocks:** Create clocks with 4, 6, 8, 10, or 12 segments. Position them anywhere to track long-term goals or impending doom.
- **Trackers:** Simple counters that can take positive or negative numbers. Use it to track resources, effects, time, anything you need.
- **Countdown Dice:** Create the countdice and never forget to roll when the time comes!


<img width="911" alt="image" src="https://github.com/user-attachments/assets/58152fab-6d5d-4c08-a13a-e44756384f86" />


<img width="950" alt="image" src="https://github.com/user-attachments/assets/3dbbc78c-059c-4852-a4b1-faae85d29e38" />



---

### Downtime Manager

<img width="714" alt="image" src="https://github.com/user-attachments/assets/76a9b148-125a-43bc-9fc7-eec68fc4b3eb" />

- **Shift tracker**: plan how many Shifts the downtime lasts; each activity spends one.
- **Resting**: pays lodging (Horrible to Opulent) and restores HP, Mana and the Luck Pool (or removes 1 Fatigue at full HP).
- **Hunting & Foraging**: Survival Check first, then the yield is rolled; Foraging adds Rations or Materials to your inventory.
- **Crafting, Studying & Other Activities**: open the Workbench, gain Studied dice, or roll a Skill Check boosted by the gold you invest.

---

### Character Builder

Easy and fast to use character builder, with option to generate full random character with the press of a button or randomize only some steps:

<img width="950" alt="image" src="https://github.com/user-attachments/assets/08d9dc73-8da5-48ad-8cac-d6a5f7f165dc" />

---

### Awesome Freeform Spellcasting
Magic in Vagabond is flexible and unique. The system includes a dynamic **Mana Calculator**:

<img width="253" height="404" alt="image" src="https://github.com/user-attachments/assets/f4ee6bdc-0c46-4635-aa2f-449fe42a18c2" />


- **Fast and Magical**: Adjust Damage Dice, Delivery methods (Cone, Line, Aura, etc.), and Range extensions on the fly.
- **Auto-Calculation**: The sheet automatically calculates the total Mana cost based on your modifications, ensuring you never miscalculate the price of power.
- **Templates**: target anything and click in the delivery range in the shat card to automatically draw a measure template in the canvas.

---

### Got the book? You're in for a treat!
Inside the book you will find the one word password to unlock all content for your Foundry table. No need to purchase a premium module:

<img width="950" alt="image" src="https://github.com/user-attachments/assets/f5b9a0bb-7913-4993-97a9-a333f265cde7" />

- 7 Ancestries and their Traits
- 18 Classes with all Features
- 100+ Perks
- 300+ NPCs
- 500+ Items!

---

# Installation:

Go to Foundry >> Game Systems >> Install System and look for "vagabond" and click the Install button 

<img width="950" alt="image" src="https://github.com/user-attachments/assets/3d4b4ea5-7c10-4aeb-980d-e1defa2f5e81" />


**- OR -**


Paste the link below in the Manifest URL field located at the bottom of the same install window and click the **Install** button at the end.

```
https://github.com/mordachai/vagabond/releases/latest/download/system.json

```
---

### Canvas Loot integration

Want to place items in the scene for your players to discover, and let them drop, throw and hand items to each other? Check out [Canvas Loot](https://github.com/brunocalado/canvas-loot) and read its README to set it up.

### ~~Item Piles integration~~

~~If you want to use the module Item Piles to manage treasures and shop in your game install together the module below:~~

~~https://github.com/mordachai/item-piles-vagabond/releases/latest/download/module.json~~

---

### Automated Animations integration

Weapon, alchemical and relic animations come from the [Automated Animations](https://foundryvtt.com/packages/autoanimations) module (requires Sequencer and JB2A). Vagabond ships a ready-made menu for every compendium weapon. To load it:

<img width="1000" alt="image" src="https://github.com/user-attachments/assets/7dbd3cab-5d27-456a-84c5-b2ee7e2a2a56" />

**Settings > Automated Animations > Launch Menu > Menu Manager > Overwrite Menu > Import > Check All**, then pick the file for your language:

- English: [AutomatedAnimations-en-vagabond.json](https://github.com/mordachai/vagabond/raw/main/assets/config/AutomatedAnimations-en-vagabond.json)
- Português (Brasil): [AutomatedAnimations-ptBR-vagabond.json](https://github.com/mordachai/vagabond/raw/main/assets/config/AutomatedAnimations-ptBR-vagabond.json)

Both files are also in your install folder: `Data/systems/vagabond/assets/config/`.

---

### Too Many Tokens Integration

<img width="950" alt="image" src="https://github.com/user-attachments/assets/131fd4ec-5f9f-41b5-9c77-a838de80dd2f" />

Want some tokens and doesn't have a problem with Ai images? Install this module too:

```
https://github.com/mordachai/art-for-vagabond/releases/latest/download/module.json
```

You will need to also install the Too Many Tokens - DnD module that takes a bit of a space. in general you cant install this in services like Forge, but its a good alternative in a pinch. 
No, installing the online version will not work, at least not yet...

---


## Acknowledgements

Huge thanks to KeyInk for the marvelous work designing the new chat cards and sheets. Check their other works here: https://bsky.app/profile/keylligraphyink.bsky.social

Relic Powers update: MadBlue - Discord: madblue2112 - https://bsky.app/profile/madblue2112.bsky.social

A big thank-you as well to everyone on Indestructoboy’s Discord server for the incredible support, playtests, and awesome tables. You all rock!

---

“Vagabond for Foundry is an independent product published under the Land of the Blind Third-Party License and is not affiliated with Land of the Blind, LLC.
Vagabond // Pulp Fantasy RPG © 2025 Land of theBlind, LLC.”

---

## Contributing / Development

See [DEVELOPMENT.md](DEVELOPMENT.md) for the full development setup guide, including SCSS compilation, compendium pack editing, and IDE configuration.

Guides for GMs, macro writers and module authors (homebrew, Active Effect formulas, clocks, countdown dice, Cast dialog hook) live in [documentation/](documentation/README.md).

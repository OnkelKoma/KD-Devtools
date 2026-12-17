<div align="center">

# 🛠️ KD-DevTools

**Your in-game toolbox for building FiveM scripts.**

Freecam, entity inspector, prop placer, zone builder, animation and prop-attach tester, handling editor, Lua console and more, all in one clean panel. Everything you line up in-game gets copied out as code you can paste straight into your script.

![FiveM](https://img.shields.io/badge/FiveM-cerulean-f40552?style=flat-square)
![Lua](https://img.shields.io/badge/Lua-5.4-2C2D72?style=flat-square&logo=lua)
![Standalone](https://img.shields.io/badge/standalone-no%20dependencies-1e1e1e?style=flat-square)
![QBox](https://img.shields.io/badge/QBox-works-6c5ce7?style=flat-square)
![QBCore](https://img.shields.io/badge/QBCore-works-d63031?style=flat-square)
![ESX](https://img.shields.io/badge/ESX-works-0984e3?style=flat-square)
![License](https://img.shields.io/badge/license-MIT-green?style=flat-square)

<!-- Add a screenshot or clip here, e.g. docs/images/preview.png -->

</div>

---

## ✨ Tools

| Tab | What it does |
|---|---|
| 🎥 **Freecam** | Smooth fly cam with speed, FOV, roll and HUD hiding. Copy the camera as `CreateCamWithParams` code. Record **keyframes** and play them back as a smooth camera move for trailers. |
| 📍 **Position** | Live coords, street, zone and interior. Copy as `vec3`, `vec4`, `vector3`, `vector4`, table, JSON, plain or heading (optionally at feet height). Copy the aim point. Teleport by pasting *any* coordinate format, to your waypoint, or back. Saved locations. |
| 🔍 **Entity inspector** | Aim at anything and click. See model name, hash, hex, net id, owner, script, coords, rotation, size, health and flags. Copy any of it or ready-made spawn code. Freeze, toggle collision, hide, bring, teleport to, delete, or hide world props. |
| 📦 **Prop placer** | Spawn props from presets or by name, move and rotate them with the keyboard or exact numbers, snap to ground, duplicate. Export everything as Lua, a config table or JSON. Save and load prop sets. |
| 🔷 **Zone builder** | Click to draw **poly**, **box** and **sphere** zones, shown live in the world with an inside check. Export to **ox_lib**, **ox_target**, **PolyZone** or JSON. |
| 🏃 **Animations** | Play any dict/clip with a flag builder, blend and speed controls. **Scrub** the animation frame by frame. 40 presets with favourites, scenarios, walk styles, test ped. Copy as native, ox_lib or `lib.progressBar`. |
| 🍔 **Prop attach** | Attach a prop to any bone and tune the offset and rotation live with sliders. Copy as `AttachEntityToEntity`, ox_lib prop or rpemotes format. |
| ✨ **Effects** | Particle tester (looped, coloured, at aim point), live `DrawMarker` designer, sound tester, timecycle modifiers and screen effects, each with copy-to-code. |
| 🚗 **Vehicle** | Spawn (with recent list), fix, clean, flip, fuel, doors, livery, extras, max mods. Live speed, RPM, gear and health. 0–100 / 0–200 timer. **Live handling editor** with copy as Lua. |
| 🌍 **World & self** | Time, weather and traffic density for you only (they beat sync scripts until you release them), blackout, clear area. God mode, noclip, invisible, no ragdoll, stamina, super jump, weapons, ped model. |
| 🧩 **Overlays** | Corner coords HUD, 3D labels on nearby entities, and a **control finder** that shows the control id of any key you press. |
| 💻 **Code** | **Lua console** that runs in your client (`ped`, `veh`, `coords`, `selected` ready to use), 17 snippets, and a **new-resource generator** (standalone, ESX, QBCore, Qbox; client, server, config, NUI, locales, SQL). |
| 🖥️ **Server** | Player count, uptime, OneSync and build. Search resources and **restart / stop / start** them. |
| 🔧 **Utilities** | Joaat hash calculator, coords converter, colour converter, clipboard history and a notes scratchpad. |

Plus: **Ctrl+K** command palette for every tool and action, dock left or right, resizable panel, and everything you copy is kept in a history.

---

## 📦 Requirements

Nothing. Any FiveM server works.

---

## 🚀 Installation

1. **Download** the [latest release](../../releases/latest) and extract it.
2. Rename the folder to `kd_devtools` if needed and drop it into your `resources` folder.
3. Add it to your `server.cfg` and give your developers access:
   ```cfg
   ensure kd_devtools
   add_ace group.admin kd_devtools.use allow
   ```
4. Restart your server and press **F10** in-game.

---

## 🎮 How to use it

- **F10** opens the panel.
- With the panel open, **F10 frees the mouse** so you can move, aim and use the tools. The panel hides and a small chip shows instead. Press **F10** again to grab the mouse back.
- **Esc** closes the panel. Tools you turned on (freecam, placer, labels…) keep running.
- **Ctrl+K** searches every tool and action.

Tools that use the world (inspector, placer, zones) show a crosshair and a key bar at the top of the screen while the mouse is free.

---

## ⚙️ Configuration

Everything is in [`config.lua`](config.lua):

```lua
Config.OpenKey = 'F10'            -- players can rebind it in Settings → Key Bindings → FiveM
Config.Command = 'devtools'
Config.Ace = 'kd_devtools.use'    -- who can open it
Config.AllowEveryone = false      -- true only on a local dev server!
Config.LuaConsole = true          -- client-side Lua console
Config.ResourceControl = true     -- start / stop / restart from the Server tab
Config.RayDistance = 300.0
Config.Freecam = { speed = 1.0, baseSpeed = 12.0, sensitivity = 8.0, fov = 50.0, freezePed = true }
```

Preset lists (props, animations, bones, particles, sounds, vehicles, teleport places, snippets) are in [`web/data.js`](web/data.js). Add your own.

---

## 🎨 Editing the UI

The panel uses Tailwind v4. `web/tw.css` is prebuilt, so you only need this if you change classes:

```bash
cd tailwind
npm install
npm run build     # or: npm run watch
```

Open `web/index.html` in a browser to preview the UI with sample data (`?tab=inspector`, `?tab=vehicle&sub=current` …).

---

## ❓ FAQ

<details>
<summary><b>Copy says "saved to Clipboard history" instead of copying</b></summary>

Copying to the Windows clipboard works best while the panel has the mouse. When you copy with a key in-game (for example <b>X</b> in freecam), it's always saved to <b>Utilities → Clipboard</b> and printed in F8, so you can copy it from there.
</details>

<details>
<summary><b>Is the Lua console safe?</b></summary>

It only runs code in <b>your own</b> game client, and only people with the ace can open the panel. A player could run client code with a mod menu anyway, so it gives nobody anything new. Set <code>Config.LuaConsole = false</code> if you'd rather not have it.
</details>

<details>
<summary><b>The handling values don't match my handling.meta</b></summary>

The editor reads and writes the live values in memory. A few fields are stored in converted units (steering lock and lateral traction in radians, drive/brake bias, max flat vel, drag). Copy as Lua gives you the exact live values back.
</details>

<details>
<summary><b>Do other players see the props / zones / markers?</b></summary>

No. Props, zones, markers, particles, time, weather and density are local to you. Spawned vehicles are networked like normal.
</details>

---

## 📝 License

[MIT](LICENSE). Use it, modify it, ship it. Credit is appreciated but not required.

<div align="center">

If you like it, a ⭐ on GitHub is much appreciated!

Questions, ideas or bugs? Join us on **[discord.gg/komadev](https://discord.gg/komadev)**

<sub>Made by <a href="https://komadev.dk">Koma Development</a> · <a href="https://discord.gg/komadev">discord.gg/komadev</a></sub>

</div>

## What's new in 1.0.1

- Built-in update check: the server console and admins are told when a new version is out

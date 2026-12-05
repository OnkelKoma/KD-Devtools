Config = {}

-- Key that opens the panel. When the panel is open, the same key frees the mouse
-- so you can move around with the panel still on screen. Press it again to grab
-- the mouse back. ESC closes the panel. Players can rebind it in
-- ESC → Settings → Key Bindings → FiveM.
Config.OpenKey = 'F10'
Config.Command = 'devtools'

-- Who can use it. Give the ace to your developers in server.cfg:
--   add_ace group.admin kd_devtools.use allow
Config.Ace = 'kd_devtools.use'

-- true = everyone can open it. Only for a local dev server!
Config.AllowEveryone = false

-- Lua console that runs code in YOUR client. Only people with the ace can use it.
Config.LuaConsole = true

-- Server tab: start / stop / restart resources (checked against the ace on the server).
Config.ResourceControl = true

-- How far the aim ray reaches (inspector, placer, zones, markers ...).
Config.RayDistance = 300.0

Config.Freecam = {
    speed       = 1.0,   -- starting speed multiplier (scroll to change in-game)
    baseSpeed   = 12.0,  -- metres per second at speed 1.0
    sensitivity = 8.0,   -- mouse sensitivity
    fov         = 50.0,
    freezePed   = true,  -- freeze your ped while you fly around
}

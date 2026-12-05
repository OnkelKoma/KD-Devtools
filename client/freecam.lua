-- Freecam with smoothing, FOV, roll, HUD hiding and a keyframe camera path
-- you can play back for trailers and screenshots.

Freecam = {
    active   = false,
    speed    = Config.Freecam.speed,
    fov      = Config.Freecam.fov,
    roll     = 0.0,
    smooth   = true,
    hideHud  = true,
    freezePed = Config.Freecam.freezePed,
    keys     = {},     -- path keyframes { pos = {x,y,z}, rot = {x,y,z}, fov }
    playing  = false,
}

local cam, pos, rot, vel, targetRot
local clean = false

local HINTS = {
    { 'W A S D', 'move' }, { 'Q / E', 'down / up' }, { 'Shift / Alt', 'fast / slow' },
    { 'Scroll', 'speed' }, { 'C + Scroll', 'FOV' }, { 'G', 'move ped here' },
    { 'X', 'copy camera' }, { 'B', 'add keyframe' }, { 'H', 'hide overlays' },
}

local function lerp(a, b, t) return a + (b - a) * t end

local function angleDelta(a, b)
    return (b - a + 180.0) % 360.0 - 180.0
end

local function apply()
    SetCamCoord(cam, pos.x, pos.y, pos.z)
    SetCamRot(cam, rot.x, Freecam.roll, rot.z, 2)
    SetCamFov(cam, Freecam.fov)
end

local function camCode()
    return ([[local cam = CreateCamWithParams('DEFAULT_SCRIPTED_CAMERA', %s, %s, %s, %s, %s, %s, %s, false, 2)
SetCamActive(cam, true)
RenderScriptCams(true, true, 500, true, true)]]):format(Dev.f(pos.x), Dev.f(pos.y), Dev.f(pos.z),
        Dev.f(rot.x), Dev.f(Freecam.roll), Dev.f(rot.z), Dev.f(Freecam.fov, 1))
end

local function addKey()
    Freecam.keys[#Freecam.keys + 1] = {
        pos = { x = pos.x, y = pos.y, z = pos.z },
        rot = { x = rot.x, y = Freecam.roll, z = rot.z },
        fov = Freecam.fov,
    }
    Dev.send('freecam.keys', Freecam.keys)
    Dev.notify(('Keyframe %d added'):format(#Freecam.keys), 'ok')
end

local function loop()
    local base = Config.Freecam.baseSpeed
    local sens = Config.Freecam.sensitivity
    while Freecam.active do
        local dt = GetFrameTime()
        DisableAllControlActions(0)
        EnableControlAction(0, 245, true) -- chat
        EnableControlAction(0, 249, true) -- push to talk
        if Freecam.hideHud then HideHudAndRadarThisFrame() end

        if not Freecam.playing then
            -- look
            local mx = GetDisabledControlNormal(0, 1) * sens
            local my = GetDisabledControlNormal(0, 2) * sens
            targetRot = vector3(math.max(-89.0, math.min(89.0, targetRot.x - my)), 0.0, targetRot.z - mx)

            -- speed / fov with the scroll wheel
            local up, down = IsDisabledControlJustPressed(0, 15), IsDisabledControlJustPressed(0, 14)
            if IsDisabledControlPressed(0, 26) then
                if up then Freecam.fov = math.max(5.0, Freecam.fov - 2.5) end
                if down then Freecam.fov = math.min(120.0, Freecam.fov + 2.5) end
            else
                if up then Freecam.speed = math.min(20.0, Freecam.speed * 1.25) end
                if down then Freecam.speed = math.max(0.05, Freecam.speed / 1.25) end
            end

            -- move
            local mult = Freecam.speed
            if IsDisabledControlPressed(0, 21) then mult = mult * 5.0 end
            if IsDisabledControlPressed(0, 19) or IsDisabledControlPressed(0, 36) then mult = mult * 0.2 end
            local fwd = Dev.rotToDir(rot)
            local zr = math.rad(rot.z)
            local right = vector3(math.cos(zr), math.sin(zr), 0.0)
            local move = vector3(0.0, 0.0, 0.0)
            if IsDisabledControlPressed(0, 32) then move = move + fwd end
            if IsDisabledControlPressed(0, 33) then move = move - fwd end
            if IsDisabledControlPressed(0, 35) then move = move + right end
            if IsDisabledControlPressed(0, 34) then move = move - right end
            if IsDisabledControlPressed(0, 38) then move = move + vector3(0.0, 0.0, 1.0) end
            if IsDisabledControlPressed(0, 44) then move = move - vector3(0.0, 0.0, 1.0) end
            local target = move * (base * mult)

            if Freecam.smooth then
                local t = math.min(1.0, dt * 6.0)
                vel = vel + (target - vel) * t
                local rt = math.min(1.0, dt * 14.0)
                rot = vector3(lerp(rot.x, targetRot.x, rt), 0.0, rot.z + angleDelta(rot.z, targetRot.z) * rt)
            else
                vel = target
                rot = targetRot
            end
            pos = pos + vel * dt

            -- keys
            if IsDisabledControlJustPressed(0, 47) then -- G
                local ped = PlayerPedId()
                FreezeEntityPosition(ped, false)
                SetEntityCoords(ped, pos.x, pos.y, pos.z - 1.0, false, false, false, false)
                SetEntityHeading(ped, rot.z % 360.0)
                if Freecam.freezePed then FreezeEntityPosition(ped, true) end
                Dev.notify('Moved your ped to the camera', 'ok')
            end
            if IsDisabledControlJustPressed(0, 73) then Dev.copy(camCode(), 'Camera code') end -- X
            if IsDisabledControlJustPressed(0, 29) then addKey() end                         -- B
            if IsDisabledControlJustPressed(0, 74) then                                       -- H
                clean = not clean
                Dev.send('clean', clean)
            end

            apply()
        end
        SetFocusPosAndVel(pos.x, pos.y, pos.z, 0.0, 0.0, 0.0)
        Wait(0)
    end
end

function Freecam.start()
    if Freecam.active then return end
    local c, r = GetFinalRenderedCamCoord(), GetFinalRenderedCamRot(2)
    pos, rot, vel = c, vector3(r.x, 0.0, r.z), vector3(0.0, 0.0, 0.0)
    targetRot = rot
    cam = CreateCamWithParams('DEFAULT_SCRIPTED_CAMERA', c.x, c.y, c.z, r.x, 0.0, r.z, Freecam.fov, false, 2)
    SetCamActive(cam, true)
    RenderScriptCams(true, true, 350, true, true)
    Freecam.active = true
    if Freecam.freezePed then FreezeEntityPosition(PlayerPedId(), true) end
    Dev.setHints('freecam', HINTS)
    Dev.send('freecam.state', true)
    CreateThread(loop)
end

function Freecam.stop()
    if not Freecam.active then return end
    Freecam.active = false
    Freecam.playing = false
    RenderScriptCams(false, true, 350, true, true)
    DestroyCam(cam, false)
    cam = nil
    ClearFocus()
    FreezeEntityPosition(PlayerPedId(), false)
    if clean then clean = false; Dev.send('clean', false) end
    Dev.setHints('freecam', nil)
    Dev.send('freecam.state', false)
end

-- Catmull-Rom through the keyframes.
local function cr(p0, p1, p2, p3, t)
    local t2, t3 = t * t, t * t * t
    return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
end

local function play(duration, loopIt)
    local k = Freecam.keys
    if #k < 2 then error('Add at least 2 keyframes (press B in freecam)', 0) end
    if not Freecam.active then Freecam.start() end
    Freecam.playing = true
    Dev.send('clean', true)
    CreateThread(function()
        repeat
            local start = GetGameTimer()
            local segs = #k - 1
            while Freecam.playing do
                local t = (GetGameTimer() - start) / (duration * 1000)
                if t >= 1.0 then break end
                local e = t < 0.5 and 2 * t * t or 1 - (-2 * t + 2) ^ 2 / 2 -- ease in-out
                local f = e * segs
                local i = math.min(segs, math.floor(f) + 1)
                local lt = f - (i - 1)
                local a, b = k[math.max(1, i - 1)], k[i]
                local c, d = k[i + 1], k[math.min(#k, i + 2)]
                pos = vector3(
                    cr(a.pos.x, b.pos.x, c.pos.x, d.pos.x, lt),
                    cr(a.pos.y, b.pos.y, c.pos.y, d.pos.y, lt),
                    cr(a.pos.z, b.pos.z, c.pos.z, d.pos.z, lt))
                rot = vector3(lerp(b.rot.x, c.rot.x, lt), 0.0, b.rot.z + angleDelta(b.rot.z, c.rot.z) * lt)
                Freecam.roll = lerp(b.rot.y, c.rot.y, lt)
                Freecam.fov = lerp(b.fov, c.fov, lt)
                apply()
                Wait(0)
            end
        until not loopIt or not Freecam.playing
        Freecam.playing = false
        targetRot = rot
        Dev.send('clean', false)
    end)
end

---------------------------------------------------------------------------
-- NUI api
---------------------------------------------------------------------------
Dev.api['freecam.toggle'] = function()
    if Freecam.active then Freecam.stop() else Freecam.start() end
    return Freecam.active
end

Dev.api['freecam.set'] = function(a)
    if a.speed then Freecam.speed = tonumber(a.speed) + 0.0 end
    if a.fov then Freecam.fov = tonumber(a.fov) + 0.0 end
    if a.roll then Freecam.roll = tonumber(a.roll) + 0.0 end
    if a.smooth ~= nil then Freecam.smooth = a.smooth end
    if a.hideHud ~= nil then Freecam.hideHud = a.hideHud end
    if a.freezePed ~= nil then
        Freecam.freezePed = a.freezePed
        if Freecam.active then FreezeEntityPosition(PlayerPedId(), a.freezePed) end
    end
    return true
end

Dev.api['freecam.get'] = function()
    return {
        active = Freecam.active, speed = Freecam.speed, fov = Freecam.fov, roll = Freecam.roll,
        smooth = Freecam.smooth, hideHud = Freecam.hideHud, freezePed = Freecam.freezePed,
        keys = Freecam.keys, playing = Freecam.playing,
    }
end

Dev.api['freecam.copy'] = function()
    if not Freecam.active then error('Start the freecam first', 0) end
    Dev.copy(camCode(), 'Camera code')
end

Dev.api['freecam.addKey'] = function()
    if not Freecam.active then error('Start the freecam first', 0) end
    addKey()
    return Freecam.keys
end

Dev.api['freecam.clearKeys'] = function() Freecam.keys = {}; return Freecam.keys end
Dev.api['freecam.removeKey'] = function(a) table.remove(Freecam.keys, a.index); return Freecam.keys end

Dev.api['freecam.gotoKey'] = function(a)
    local k = Freecam.keys[a.index]
    if not k then return end
    if not Freecam.active then Freecam.start() end
    pos = vector3(k.pos.x, k.pos.y, k.pos.z)
    rot = vector3(k.rot.x, 0.0, k.rot.z)
    targetRot = rot
    Freecam.roll, Freecam.fov = k.rot.y, k.fov
    apply()
end

Dev.api['freecam.play'] = function(a) play(tonumber(a.duration) or 8, a.loop) end
Dev.api['freecam.stopPlay'] = function() Freecam.playing = false end
Dev.api['freecam.exportKeys'] = function() Dev.copy(json.encode(Freecam.keys), 'Camera path (JSON)') end
Dev.api['freecam.importKeys'] = function(a)
    local ok, keys = pcall(json.decode, a.json or '')
    if not ok or type(keys) ~= 'table' then error('That is not a valid camera path', 0) end
    Freecam.keys = keys
    return keys
end

AddEventHandler('onResourceStop', function(name)
    if name == GetCurrentResourceName() and Freecam.active then
        RenderScriptCams(false, false, 0, true, true)
        ClearFocus()
        FreezeEntityPosition(PlayerPedId(), false)
    end
end)

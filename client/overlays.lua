-- Live data for the panel and the on-screen overlays (coords HUD, entity labels,
-- control finder).

local O = {
    hud = false,        -- coords HUD in the corner (drawn by the NUI)
    labels = false,     -- 3D labels on nearby entities
    labelTypes = { CVehicle = true, CPed = true, CObject = false },
    labelRange = 25.0,
    controls = false,   -- control finder
    interior = false,
}

local fps, frames, fpsT = 0, 0, 0

local function liveData()
    local ped = PlayerPedId()
    local c = GetEntityCoords(ped)
    local veh = GetVehiclePedIsIn(ped, false)
    local h = GetEntityHeading(veh ~= 0 and veh or ped)
    local cp, cr = Dev.camPos()
    local s1, s2 = GetStreetNameAtCoord(c.x, c.y, c.z)
    local interior = GetInteriorFromEntity(ped)
    return {
        x = c.x, y = c.y, z = c.z, h = h,
        cam = { x = cp.x, y = cp.y, z = cp.z, rx = cr.x, ry = cr.y, rz = cr.z, fov = GetFinalRenderedCamFov() },
        street = GetStreetNameFromHashKey(s1),
        cross = s2 ~= 0 and GetStreetNameFromHashKey(s2) or nil,
        zone = GetLabelText(GetNameOfZone(c.x, c.y, c.z)),
        zoneCode = GetNameOfZone(c.x, c.y, c.z),
        interior = interior,
        room = interior ~= 0 and GetRoomKeyFromEntity(ped) or nil,
        fps = fps,
        health = GetEntityHealth(ped), armour = GetPedArmour(ped),
        model = GetEntityModel(ped) & 0xFFFFFFFF,
        speed = GetEntitySpeed(ped) * 3.6,
        serverId = GetPlayerServerId(PlayerId()),
        vehicle = Dev.vehicleLive(),
        clock = ('%02d:%02d'):format(GetClockHours(), GetClockMinutes()),
        freecam = Freecam.active and { speed = Freecam.speed, fov = Freecam.fov } or nil,
    }
end

-- Live push while the panel is open or the HUD overlay is on.
CreateThread(function()
    while true do
        frames = frames + 1
        local now = GetGameTimer()
        if now - fpsT >= 1000 then
            fps, frames, fpsT = frames, 0, now
        end
        Wait(0)
    end
end)

CreateThread(function()
    while true do
        if Dev.open or O.hud then
            Dev.send('live', liveData())
            Wait(150)
        else
            Wait(500)
        end
    end
end)

---------------------------------------------------------------------------
-- Entity labels
---------------------------------------------------------------------------
local labelList = {}

local function labelsLoop()
    local refresh = 0
    while O.labels do
        local now = GetGameTimer()
        local me = GetEntityCoords(PlayerPedId())
        if now > refresh then
            refresh = now + 400
            labelList = {}
            for pool, on in pairs(O.labelTypes) do
                if on then
                    for _, e in ipairs(GetGamePool(pool)) do
                        local c = GetEntityCoords(e)
                        local d = #(me - c)
                        if d < O.labelRange and e ~= PlayerPedId() then
                            local name
                            local ok, an = pcall(GetEntityArchetypeName, e)
                            if ok and an ~= '' then name = an end
                            if pool == 'CVehicle' then name = name or GetDisplayNameFromVehicleModel(GetEntityModel(e)):lower() end
                            local net = NetworkGetEntityIsNetworked(e) and (' · net ' .. NetworkGetNetworkIdFromEntity(e)) or ''
                            local col = pool == 'CVehicle' and { 120, 190, 255 } or pool == 'CPed' and { 255, 220, 120 } or { 200, 255, 170 }
                            labelList[#labelList + 1] = {
                                e = e,
                                text = ('%s~n~~s~%s%s · %.1fm'):format(name or ('0x%08X'):format(GetEntityModel(e) & 0xFFFFFFFF), e, net, d),
                                col = col,
                            }
                        end
                    end
                end
            end
        end
        for _, l in ipairs(labelList) do
            if DoesEntityExist(l.e) then
                local c = GetEntityCoords(l.e)
                Dev.drawText3D(c.x, c.y, c.z + 1.0, l.text, 0.26, l.col[1], l.col[2], l.col[3])
            end
        end
        Wait(0)
    end
end

---------------------------------------------------------------------------
-- Control finder
---------------------------------------------------------------------------
local function controlsLoop()
    while O.controls do
        local hit
        for i = 0, 360 do
            if IsControlJustPressed(0, i) or IsDisabledControlJustPressed(0, i) then
                hit = hit or {}
                hit[#hit + 1] = i
            end
        end
        if hit then Dev.send('controls.pressed', hit) end
        Wait(0)
    end
end

---------------------------------------------------------------------------
-- NUI api
---------------------------------------------------------------------------
Dev.api['overlay.set'] = function(a)
    if a.hud ~= nil then O.hud = a.hud end
    if a.labelTypes then
        for k, v in pairs(a.labelTypes) do O.labelTypes[k] = v end
    end
    if a.labelRange then O.labelRange = (tonumber(a.labelRange) or 25.0) + 0.0 end
    if a.labels ~= nil and a.labels ~= O.labels then
        O.labels = a.labels
        if O.labels then CreateThread(labelsLoop) end
    end
    if a.controls ~= nil and a.controls ~= O.controls then
        O.controls = a.controls
        if O.controls then CreateThread(controlsLoop) end
    end
    return O
end

Dev.api['overlay.get'] = function() return O end
Dev.api['live.get'] = function() return liveData() end

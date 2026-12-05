-- Coordinates, copy formats, teleports and saved locations.

local lastPos = nil

local function myPos()
    local ped = PlayerPedId()
    local ent = ped
    local veh = GetVehiclePedIsIn(ped, false)
    if veh ~= 0 and GetPedInVehicleSeat(veh, -1) == ped then ent = veh end
    return ent, GetEntityCoords(ped), GetEntityHeading(ent)
end

local function groundZ(x, y, z)
    for _, h in ipairs({ z, 1000.0, 800.0, 600.0, 400.0, 300.0, 200.0, 150.0, 100.0, 50.0, 25.0 }) do
        local ok, gz = GetGroundZFor_3dCoord(x, y, h + 0.0, false)
        if ok then return gz end
    end
    return nil
end

function Dev.teleport(x, y, z, h, findGround)
    local ent = myPos()
    local ped = PlayerPedId()
    lastPos = { GetEntityCoords(ped), GetEntityHeading(ped) }
    DoScreenFadeOut(150)
    Wait(160)
    FreezeEntityPosition(ent, true)
    SetEntityCoordsNoOffset(ent, x, y, z or 0.0, false, false, false)
    RequestCollisionAtCoord(x, y, z or 0.0)
    if findGround or not z then
        local t = GetGameTimer() + 2500
        local gz
        while GetGameTimer() < t do
            RequestCollisionAtCoord(x, y, 500.0)
            gz = groundZ(x, y, z or 1000.0)
            if gz then break end
            Wait(50)
        end
        z = (gz or z or 100.0) + 1.0
        SetEntityCoordsNoOffset(ent, x, y, z, false, false, false)
    else
        local t = GetGameTimer() + 1500
        while not HasCollisionLoadedAroundEntity(ent) and GetGameTimer() < t do Wait(0) end
    end
    if h then SetEntityHeading(ent, h + 0.0) end
    if not Freecam.active or not Freecam.freezePed then FreezeEntityPosition(ent, false) end
    DoScreenFadeIn(250)
end

Dev.api['pos.get'] = function()
    local _, c, h = myPos()
    return { x = c.x, y = c.y, z = c.z, h = h }
end

Dev.api['pos.copy'] = function(a)
    local _, c, h = myPos()
    local fmt = a.fmt or 'vec4'
    -- feet position is 1 m under the ped's centre; handy for markers and props
    local z = a.feet and (c.z - 1.0) or c.z
    Dev.copy(Dev.fmtCoords(fmt, c.x, c.y, z, h), 'Coords (' .. fmt .. ')')
end

Dev.api['pos.copyAim'] = function(a)
    local r = Dev.raycast()
    if not r.hit then error('Not aiming at anything', 0) end
    local _, _, h = myPos()
    Dev.copy(Dev.fmtCoords(a.fmt or 'vec3', r.pos.x, r.pos.y, r.pos.z, h), 'Aim point')
end

Dev.api['pos.waypoint'] = function()
    local blip = GetFirstBlipInfoId(8)
    if not DoesBlipExist(blip) then error('Set a waypoint on the map first', 0) end
    local c = GetBlipInfoIdCoord(blip)
    Dev.teleport(c.x, c.y, nil, nil, true)
end

Dev.api['pos.tp'] = function(a)
    Dev.teleport(a.x + 0.0, a.y + 0.0, a.z and a.z + 0.0 or nil, a.h, a.ground)
end

Dev.api['pos.back'] = function()
    if not lastPos then error('Nowhere to go back to', 0) end
    local p, h = lastPos[1], lastPos[2]
    Dev.teleport(p.x, p.y, p.z, h)
end

Dev.api['pos.setHeading'] = function(a)
    local ent = myPos()
    SetEntityHeading(ent, (tonumber(a.h) or 0.0) + 0.0)
end

-- Saved locations (stored on this PC with KVP)
Dev.api['loc.list'] = function() return Dev.load('locations', {}) end

Dev.api['loc.add'] = function(a)
    local list = Dev.load('locations', {})
    local _, c, h = myPos()
    list[#list + 1] = {
        name = (a.name and a.name ~= '') and a.name or ('Location ' .. (#list + 1)),
        x = Dev.round(c.x), y = Dev.round(c.y), z = Dev.round(c.z), h = Dev.round(h),
        street = GetStreetNameFromHashKey((GetStreetNameAtCoord(c.x, c.y, c.z))),
    }
    Dev.save('locations', list)
    return list
end

Dev.api['loc.remove'] = function(a)
    local list = Dev.load('locations', {})
    table.remove(list, a.index)
    Dev.save('locations', list)
    return list
end

Dev.api['loc.rename'] = function(a)
    local list = Dev.load('locations', {})
    if list[a.index] then list[a.index].name = a.name end
    Dev.save('locations', list)
    return list
end

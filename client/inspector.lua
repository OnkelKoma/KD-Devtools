-- Entity inspector: aim at anything, click to select, read everything about it,
-- then copy, freeze, delete, hide or hand it to the placer.

Inspector = { active = false, selected = nil, hover = nil, hit = nil }

local TYPES = { 'Ped', 'Vehicle', 'Object' }
local HINTS = { { 'LMB', 'select' }, { 'RMB', 'clear selection' } }

local function archetype(e)
    local ok, name = pcall(GetEntityArchetypeName, e)
    return ok and name ~= '' and name or nil
end

function Dev.entityInfo(e)
    if not e or e == 0 or not DoesEntityExist(e) then return nil end
    local t = GetEntityType(e)
    local m = GetEntityModel(e)
    local c = GetEntityCoords(e)
    local r = GetEntityRotation(e, 2)
    local mn, mx = GetModelDimensions(m)
    local info = {
        handle   = e,
        type     = TYPES[t] or 'Entity',
        model    = m,
        modelU   = m & 0xFFFFFFFF,
        modelHex = ('0x%08X'):format(m & 0xFFFFFFFF),
        name     = archetype(e),
        coords   = { x = c.x, y = c.y, z = c.z },
        heading  = GetEntityHeading(e),
        rot      = { x = r.x, y = r.y, z = r.z },
        size     = { x = mx.x - mn.x, y = mx.y - mn.y, z = mx.z - mn.z },
        health   = GetEntityHealth(e),
        maxHealth = GetEntityMaxHealth(e),
        frozen   = IsEntityPositionFrozen(e),
        mission  = IsEntityAMissionEntity(e),
        visible  = IsEntityVisible(e),
        collision = not GetEntityCollisionDisabled(e),
        alpha    = GetEntityAlpha(e),
        lod      = GetEntityLodDist(e),
        speed    = GetEntitySpeed(e) * 3.6,
        dist     = #(GetEntityCoords(PlayerPedId()) - c),
        networked = NetworkGetEntityIsNetworked(e),
        interior = GetInteriorFromEntity(e),
        attached = IsEntityAttached(e),
    }
    if info.networked then
        info.netId = NetworkGetNetworkIdFromEntity(e)
        local owner = NetworkGetEntityOwner(e)
        info.owner = owner ~= -1 and GetPlayerServerId(owner) or nil
        info.ownerName = owner ~= -1 and GetPlayerName(owner) or nil
    end
    local script = GetEntityScript(e)
    if script and script ~= '' then info.script = script end
    if t == 2 then
        info.plate = GetVehicleNumberPlateText(e)
        info.display = GetDisplayNameFromVehicleModel(m)
        info.label = GetLabelText(info.display)
        info.class = GetVehicleClass(e)
        info.engine = GetVehicleEngineHealth(e)
        info.body = GetVehicleBodyHealth(e)
        info.name = info.name or info.display:lower()
    elseif t == 1 then
        info.isPlayer = IsPedAPlayer(e)
        if info.isPlayer then
            local pl = NetworkGetPlayerIndexFromPed(e)
            info.playerId = GetPlayerServerId(pl)
            info.playerName = GetPlayerName(pl)
        end
        info.armour = GetPedArmour(e)
        info.relGroup = GetPedRelationshipGroupHash(e)
        info.male = IsPedMale(e)
    end
    return info
end

local function hitInfo(r)
    if not r or not r.hit then return nil end
    return {
        pos = { x = r.pos.x, y = r.pos.y, z = r.pos.z },
        normal = { x = r.normal.x, y = r.normal.y, z = r.normal.z },
        material = r.material,
        dist = #(r.pos - r.from),
    }
end

local function isEntity(e)
    return e and e ~= 0 and DoesEntityExist(e) and GetEntityType(e) ~= 0
end

local function loop()
    local push = 0
    while Inspector.active do
        DisableControlAction(0, 24, true)
        DisableControlAction(0, 25, true)
        DisableControlAction(0, 140, true)
        DisableControlAction(0, 141, true)
        DisableControlAction(0, 142, true)
        DisablePlayerFiring(PlayerId(), true)

        local r = Dev.raycast(Config.RayDistance, -1, PlayerPedId())
        Inspector.hit = r
        Inspector.hover = (r.hit and isEntity(r.entity)) and r.entity or nil

        if r.hit then
            DrawMarker(28, r.pos.x, r.pos.y, r.pos.z, 0, 0, 0, 0, 0, 0, 0.06, 0.06, 0.06, 255, 106, 61, 220, false, false, 2, false, nil, nil, false)
        end
        if Inspector.hover and Inspector.hover ~= Inspector.selected then
            Dev.drawBox(Inspector.hover, 255, 255, 255)
        end
        local sel = Inspector.selected
        if sel and not DoesEntityExist(sel) then
            Inspector.selected, sel = nil, nil
            Dev.send('inspect.selected', nil)
        end
        if sel then
            Dev.drawBox(sel, 255, 106, 61)
            Dev.drawAxes(sel, 0.8)
        end

        if IsDisabledControlJustPressed(0, 24) then
            Inspector.selected = Inspector.hover
            Dev.send('inspect.selected', Dev.entityInfo(Inspector.selected))
        elseif IsDisabledControlJustPressed(0, 25) then
            Inspector.selected = nil
            Dev.send('inspect.selected', nil)
        end

        local now = GetGameTimer()
        if now > push then
            push = now + 200
            Dev.send('inspect.live', {
                hover = Inspector.hover and Dev.entityInfo(Inspector.hover) or nil,
                hit = hitInfo(r),
                selected = sel and Dev.entityInfo(sel) or nil,
            })
        end
        Wait(0)
    end
end

function Inspector.setActive(on)
    if on == Inspector.active then return end
    Inspector.active = on
    Dev.setAim('inspector', on)
    Dev.setHints('inspector', on and HINTS or nil)
    if on then CreateThread(loop) end
end

local function selected()
    local e = Inspector.selected
    if not e or not DoesEntityExist(e) then error('Select an entity first (aim + left click)', 0) end
    return e
end

---------------------------------------------------------------------------
-- NUI api
---------------------------------------------------------------------------
Dev.api['inspect.toggle'] = function(a)
    Inspector.setActive(a.on == nil and not Inspector.active or a.on)
    return Inspector.active
end

Dev.api['inspect.select'] = function(a)
    local e = tonumber(a.handle)
    if e and isEntity(e) then
        Inspector.selected = e
        if not Inspector.active then Inspector.setActive(true) end
    end
    return Dev.entityInfo(Inspector.selected)
end

Dev.api['inspect.selectMine'] = function(a)
    local ped = PlayerPedId()
    local e = a.what == 'vehicle' and GetVehiclePedIsIn(ped, true) or ped
    if e == 0 then error('No vehicle', 0) end
    Inspector.selected = e
    if not Inspector.active then Inspector.setActive(true) end
    return Dev.entityInfo(e)
end

Dev.api['inspect.copy'] = function(a)
    local e = selected()
    local i = Dev.entityInfo(e)
    local c, h = i.coords, i.heading
    local out
    if a.what == 'model' then out = i.name and ("'%s'"):format(i.name) or tostring(i.modelU)
    elseif a.what == 'hash' then out = tostring(i.model)
    elseif a.what == 'hex' then out = i.modelHex
    elseif a.what == 'rot' then out = ('vec3(%s, %s, %s)'):format(Dev.f(i.rot.x), Dev.f(i.rot.y), Dev.f(i.rot.z))
    elseif a.what == 'netId' then out = tostring(i.netId)
    elseif a.what == 'spawn' then
        local model = i.name and ('joaat("%s")'):format(i.name) or tostring(i.modelU)
        if i.type == 'Vehicle' then
            out = ('local veh = CreateVehicle(%s, %s, %s, %s, %s, true, false)'):format(
                model, Dev.f(c.x), Dev.f(c.y), Dev.f(c.z), Dev.f(h))
        elseif i.type == 'Ped' then
            out = ('local ped = CreatePed(4, %s, %s, %s, %s, %s, true, true)'):format(
                model, Dev.f(c.x), Dev.f(c.y), Dev.f(c.z), Dev.f(h))
        else
            out = ('local obj = CreateObjectNoOffset(%s, %s, %s, %s, false, false, false)\nSetEntityRotation(obj, %s, %s, %s, 2, false)\nFreezeEntityPosition(obj, true)'):format(
                model, Dev.f(c.x, 3), Dev.f(c.y, 3), Dev.f(c.z, 3),
                Dev.f(i.rot.x), Dev.f(i.rot.y), Dev.f(i.rot.z))
        end
    elseif a.what == 'json' then
        out = json.encode(i)
    else
        out = Dev.fmtCoords(a.what or 'vec4', c.x, c.y, c.z, h)
    end
    Dev.copy(out, 'Entity ' .. (a.what or 'coords'))
end

Dev.api['inspect.action'] = function(a)
    local e = selected()
    local act = a.action
    if act == 'freeze' then
        Dev.control(e)
        FreezeEntityPosition(e, not IsEntityPositionFrozen(e))
    elseif act == 'collision' then
        Dev.control(e)
        SetEntityCollision(e, GetEntityCollisionDisabled(e), true)
    elseif act == 'visible' then
        Dev.control(e)
        SetEntityVisible(e, not IsEntityVisible(e), false)
    elseif act == 'alpha' then
        SetEntityAlpha(e, math.floor(tonumber(a.value) or 255), false)
    elseif act == 'heading' then
        Dev.control(e)
        SetEntityHeading(e, (tonumber(a.value) or 0) + 0.0)
    elseif act == 'tpTo' then
        local c = GetEntityCoords(e)
        Dev.teleport(c.x, c.y, c.z + 1.0)
    elseif act == 'bring' then
        Dev.control(e)
        local p = GetOffsetFromEntityInWorldCoords(PlayerPedId(), 0.0, 3.0, 0.0)
        SetEntityCoords(e, p.x, p.y, p.z, false, false, false, false)
    elseif act == 'ground' then
        Dev.control(e)
        if GetEntityType(e) == 2 then SetVehicleOnGroundProperly(e) else PlaceObjectOnGroundProperly(e) end
    elseif act == 'hideModel' then
        -- hides this map model locally around the entity (works on world props you can't delete)
        local c = GetEntityCoords(e)
        CreateModelHideExcludingScriptObjects(c.x, c.y, c.z, 1.5, GetEntityModel(e), true)
        Inspector.selected = nil
        Dev.copy(('CreateModelHideExcludingScriptObjects(%s, %s, %s, 1.5, %d, true)'):format(
            Dev.f(c.x), Dev.f(c.y), Dev.f(c.z), GetEntityModel(e)), 'Model hide code')
        return nil
    elseif act == 'delete' then
        if GetEntityType(e) == 1 and IsPedAPlayer(e) then error('You cannot delete a player', 0) end
        if Dev.control(e) then
            SetEntityAsMissionEntity(e, true, true)
            DeleteEntity(e)
        end
        if DoesEntityExist(e) and NetworkGetEntityIsNetworked(e) then
            Dev.server('deleteNet', NetworkGetNetworkIdFromEntity(e))
            Wait(200)
        end
        if DoesEntityExist(e) then
            error('Could not delete it. World props can only be hidden (use Hide model).', 0)
        end
        Inspector.selected = nil
        return nil
    elseif act == 'edit' then
        if GetEntityType(e) ~= 3 then error('Only objects can be moved in the placer', 0) end
        Placer.adopt(e)
        return Dev.entityInfo(e)
    end
    return Dev.entityInfo(e)
end

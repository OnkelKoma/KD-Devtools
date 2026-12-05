-- Prop placer: spawn local objects, move and rotate them with the keyboard or the
-- panel, then export the whole set as Lua code or JSON.

Placer = {
    active  = false,
    objs    = {},      -- { handle, model, external }
    current = nil,     -- index into objs
    mode    = 'move',  -- move | rotate
    follow  = false,   -- object follows the aim point
    step    = 1.0,
}

local HINTS = {
    { 'LMB', 'place / select' }, { 'F', 'follow aim' }, { 'Arrows', 'move / rotate' },
    { 'PgUp / PgDn', 'up / down (roll)' }, { 'R', 'move ↔ rotate' }, { 'G', 'snap to ground' },
    { 'Shift / Alt', 'fast / fine' }, { 'Enter', 'done' }, { 'Del', 'delete' },
}

local function cur()
    local o = Placer.objs[Placer.current or 0]
    if o and DoesEntityExist(o.handle) then return o end
    return nil
end

local function infoOf(o)
    local e = o.handle
    local c, r = GetEntityCoords(e), GetEntityRotation(e, 2)
    return {
        model = o.model, external = o.external,
        x = c.x, y = c.y, z = c.z, rx = r.x, ry = r.y, rz = r.z,
        collision = not GetEntityCollisionDisabled(e), frozen = IsEntityPositionFrozen(e),
    }
end

local function state()
    local list = {}
    for i = #Placer.objs, 1, -1 do
        if not DoesEntityExist(Placer.objs[i].handle) then
            table.remove(Placer.objs, i)
            if Placer.current == i then Placer.current = nil end
        end
    end
    for i, o in ipairs(Placer.objs) do list[i] = infoOf(o) end
    return { list = list, current = Placer.current, mode = Placer.mode, follow = Placer.follow, active = Placer.active }
end

function Placer.push() Dev.send('placer.state', state()) end

local function placeAt(e, pos)
    local mn = GetModelDimensions(GetEntityModel(e))
    SetEntityCoordsNoOffset(e, pos.x, pos.y, pos.z - mn.z, false, false, false)
end

local function loop()
    local push = 0
    while Placer.active do
        local o = cur()
        DisableControlAction(0, 24, true)
        DisableControlAction(0, 25, true)
        DisablePlayerFiring(PlayerId(), true)
        for _, c in ipairs({ 10, 11, 23, 45, 47, 140, 172, 173, 174, 175, 176, 177, 178, 191, 201 }) do
            DisableControlAction(0, c, true)
        end

        local ignore = o and o.handle or PlayerPedId()
        local r = Dev.raycast(Config.RayDistance, 1 | 2 | 16, ignore)

        if o then
            local e = o.handle
            Dev.drawBox(e, 255, 106, 61)
            Dev.drawAxes(e, 1.0)

            if Placer.follow and r.hit then placeAt(e, r.pos) end

            local mult = Placer.step
            if IsDisabledControlPressed(0, 21) then mult = mult * 4.0 end
            if IsDisabledControlPressed(0, 19) then mult = mult * 0.15 end
            local dt = GetFrameTime() * 60.0

            local up, down = IsDisabledControlPressed(0, 172), IsDisabledControlPressed(0, 173)
            local left, right = IsDisabledControlPressed(0, 174), IsDisabledControlPressed(0, 175)
            local pgu, pgd = IsDisabledControlPressed(0, 10), IsDisabledControlPressed(0, 11)

            if up or down or left or right or pgu or pgd then
                if Placer.mode == 'move' then
                    local _, crot = Dev.camPos()
                    local h = math.rad(crot.z)
                    local fwd = vector3(-math.sin(h), math.cos(h), 0.0)
                    local rgt = vector3(math.cos(h), math.sin(h), 0.0)
                    local d = vector3(0.0, 0.0, 0.0)
                    if up then d = d + fwd end
                    if down then d = d - fwd end
                    if right then d = d + rgt end
                    if left then d = d - rgt end
                    if pgu then d = d + vector3(0.0, 0.0, 1.0) end
                    if pgd then d = d - vector3(0.0, 0.0, 1.0) end
                    local p = GetEntityCoords(e) + d * (0.02 * mult * dt)
                    SetEntityCoordsNoOffset(e, p.x, p.y, p.z, false, false, false)
                else
                    local rot = GetEntityRotation(e, 2)
                    local s = 1.0 * mult * dt
                    local rx, ry, rz = rot.x, rot.y, rot.z
                    if left then rz = rz + s end
                    if right then rz = rz - s end
                    if up then rx = rx + s end
                    if down then rx = rx - s end
                    if pgu then ry = ry + s end
                    if pgd then ry = ry - s end
                    SetEntityRotation(e, rx, ry, rz, 2, false)
                end
            end

            if IsDisabledControlJustPressed(0, 45) then
                Placer.mode = Placer.mode == 'move' and 'rotate' or 'move'
                Dev.notify('Placer mode: ' .. Placer.mode)
                Placer.push()
            end
            if IsDisabledControlJustPressed(0, 47) then PlaceObjectOnGroundProperly(e) end
            if IsDisabledControlJustPressed(0, 23) then Placer.follow = not Placer.follow; Placer.push() end
            if IsDisabledControlJustPressed(0, 24) and Placer.follow then Placer.follow = false; Placer.push() end
            if IsDisabledControlJustPressed(0, 191) or IsDisabledControlJustPressed(0, 201) then
                Placer.follow = false
                Placer.current = nil
                Placer.push()
            end
            if IsDisabledControlJustPressed(0, 178) then Dev.api['placer.delete']({}) end
        else
            if r.hit then
                DrawMarker(28, r.pos.x, r.pos.y, r.pos.z, 0, 0, 0, 0, 0, 0, 0.06, 0.06, 0.06, 255, 106, 61, 220, false, false, 2, false, nil, nil, false)
            end
            -- click one of your placed objects to select it again
            if IsDisabledControlJustPressed(0, 24) and r.hit and r.entity ~= 0 then
                for i, po in ipairs(Placer.objs) do
                    if po.handle == r.entity then Placer.current = i; Placer.push() break end
                end
            end
        end

        for i, po in ipairs(Placer.objs) do
            if i ~= Placer.current and DoesEntityExist(po.handle) then
                local c = GetEntityCoords(po.handle)
                Dev.drawText3D(c.x, c.y, c.z + 0.3, ('#%d'):format(i), 0.28, 255, 200, 170)
            end
        end

        local now = GetGameTimer()
        if now > push and cur() then
            push = now + 250
            Dev.send('placer.current', infoOf(cur()))
        end
        Wait(0)
    end
end

function Placer.setActive(on)
    if on == Placer.active then return end
    Placer.active = on
    Dev.setAim('placer', on)
    Dev.setHints('placer', on and HINTS or nil)
    if on then CreateThread(loop) end
end

function Placer.adopt(e)
    FreezeEntityPosition(e, true)
    Placer.objs[#Placer.objs + 1] = { handle = e, model = GetEntityArchetypeName(e) ~= '' and GetEntityArchetypeName(e) or tostring(GetEntityModel(e) & 0xFFFFFFFF), external = true }
    Placer.current = #Placer.objs
    Placer.setActive(true)
    Placer.push()
end

local function spawn(model, x, y, z, rx, ry, rz)
    local hash = Dev.loadModel(tonumber(model) or model)
    local e = CreateObjectNoOffset(hash, x, y, z, false, false, false)
    SetModelAsNoLongerNeeded(hash)
    SetEntityRotation(e, rx or 0.0, ry or 0.0, rz or 0.0, 2, false)
    FreezeEntityPosition(e, true)
    Placer.objs[#Placer.objs + 1] = { handle = e, model = model }
    return #Placer.objs
end

local function rememberModel(model)
    local recent = Dev.load('recentProps', {})
    for i = #recent, 1, -1 do if recent[i] == model then table.remove(recent, i) end end
    table.insert(recent, 1, model)
    while #recent > 15 do table.remove(recent) end
    Dev.save('recentProps', recent)
end

---------------------------------------------------------------------------
-- NUI api
---------------------------------------------------------------------------
Dev.api['placer.toggle'] = function(a)
    Placer.setActive(a.on == nil and not Placer.active or a.on)
    return state()
end

Dev.api['placer.state'] = function() return state() end
Dev.api['placer.recent'] = function() return Dev.load('recentProps', {}) end

Dev.api['placer.spawn'] = function(a)
    local model = (a.model or ''):gsub('%s+', '')
    if model == '' then error('Type a model name', 0) end
    local r = Dev.raycast(Config.RayDistance, 1 | 2 | 16)
    local p = r.hit and r.pos or GetOffsetFromEntityInWorldCoords(PlayerPedId(), 0.0, 2.0, 0.0)
    local idx = spawn(model, p.x, p.y, p.z, 0.0, 0.0, GetEntityHeading(PlayerPedId()))
    placeAt(Placer.objs[idx].handle, p)
    Placer.current = idx
    Placer.follow = true
    rememberModel(model)
    Placer.setActive(true)
    return state()
end

Dev.api['placer.select'] = function(a)
    if a.index == 0 then
        Placer.current, Placer.follow = nil, false
        return state()
    end
    if Placer.objs[a.index] then Placer.current = a.index end
    if not Placer.active then Placer.setActive(true) end
    return state()
end

Dev.api['placer.set'] = function(a)
    local o = cur()
    if not o then error('No object selected', 0) end
    local e = o.handle
    local c, r = GetEntityCoords(e), GetEntityRotation(e, 2)
    local function n(v, d) v = tonumber(v); return v and v + 0.0 or d end
    SetEntityCoordsNoOffset(e, n(a.x, c.x), n(a.y, c.y), n(a.z, c.z), false, false, false)
    SetEntityRotation(e, n(a.rx, r.x), n(a.ry, r.y), n(a.rz, r.z), 2, false)
    if a.collision ~= nil then SetEntityCollision(e, a.collision, true) end
    if a.frozen ~= nil then FreezeEntityPosition(e, a.frozen) end
    if a.mode then Placer.mode = a.mode end
    if a.follow ~= nil then Placer.follow = a.follow end
    if a.step then Placer.step = tonumber(a.step) or 1.0 end
    return infoOf(o)
end

Dev.api['placer.nudge'] = function(a)
    local o = cur()
    if not o then error('No object selected', 0) end
    local e = o.handle
    local amt = (tonumber(a.amount) or 0.0) + 0.0
    if a.axis:sub(1, 1) == 'r' then
        local r = GetEntityRotation(e, 2)
        local rx, ry, rz = r.x, r.y, r.z
        if a.axis == 'rx' then rx = rx + amt elseif a.axis == 'ry' then ry = ry + amt else rz = rz + amt end
        SetEntityRotation(e, rx, ry, rz, 2, false)
    else
        local c = GetEntityCoords(e)
        local d = { x = 0.0, y = 0.0, z = 0.0 }
        d[a.axis] = amt
        SetEntityCoordsNoOffset(e, c.x + d.x, c.y + d.y, c.z + d.z, false, false, false)
    end
    return infoOf(o)
end

Dev.api['placer.ground'] = function()
    local o = cur()
    if o then PlaceObjectOnGroundProperly(o.handle) return infoOf(o) end
end

Dev.api['placer.resetRot'] = function()
    local o = cur()
    if o then SetEntityRotation(o.handle, 0.0, 0.0, 0.0, 2, false) return infoOf(o) end
end

Dev.api['placer.toMe'] = function()
    local o = cur()
    if not o then return end
    local p = GetOffsetFromEntityInWorldCoords(PlayerPedId(), 0.0, 1.2, 0.0)
    placeAt(o.handle, vector3(p.x, p.y, p.z - 1.0))
    return infoOf(o)
end

Dev.api['placer.duplicate'] = function()
    local o = cur()
    if not o then error('No object selected', 0) end
    local i = infoOf(o)
    Placer.current = spawn(o.model, i.x + 0.5, i.y, i.z, i.rx, i.ry, i.rz)
    return state()
end

Dev.api['placer.delete'] = function(a)
    local idx = a.index or Placer.current
    local o = Placer.objs[idx or 0]
    if not o then return state() end
    if DoesEntityExist(o.handle) then
        if o.external then
            FreezeEntityPosition(o.handle, false) -- leave other scripts' objects alone
        else
            DeleteEntity(o.handle)
        end
    end
    table.remove(Placer.objs, idx)
    Placer.current = nil
    Placer.push()
    return state()
end

Dev.api['placer.clear'] = function()
    for _, o in ipairs(Placer.objs) do
        if DoesEntityExist(o.handle) and not o.external then DeleteEntity(o.handle) end
    end
    Placer.objs, Placer.current = {}, nil
    return state()
end

local function exportData()
    local out = {}
    for _, o in ipairs(Placer.objs) do
        if DoesEntityExist(o.handle) then
            local i = infoOf(o)
            out[#out + 1] = {
                model = o.model,
                coords = { x = Dev.round(i.x, 3), y = Dev.round(i.y, 3), z = Dev.round(i.z, 3) },
                rot = { x = Dev.round(i.rx, 2), y = Dev.round(i.ry, 2), z = Dev.round(i.rz, 2) },
            }
        end
    end
    return out
end

Dev.api['placer.export'] = function(a)
    local data = exportData()
    if #data == 0 then error('Nothing placed yet', 0) end
    local fmt = a.fmt or 'lua'
    local s
    if fmt == 'json' then
        s = json.encode(data)
    elseif fmt == 'config' then
        local lines = { 'Config.Props = {' }
        for _, d in ipairs(data) do
            lines[#lines + 1] = ("    { model = '%s', coords = vec3(%s, %s, %s), rot = vec3(%s, %s, %s) },"):format(
                d.model, Dev.f(d.coords.x, 3), Dev.f(d.coords.y, 3), Dev.f(d.coords.z, 3),
                Dev.f(d.rot.x), Dev.f(d.rot.y), Dev.f(d.rot.z))
        end
        lines[#lines + 1] = '}'
        s = table.concat(lines, '\n')
    else
        local lines = {}
        for i, d in ipairs(data) do
            local model = tonumber(d.model) and d.model or ("joaat('%s')"):format(d.model)
            lines[#lines + 1] = ('local obj%d = CreateObjectNoOffset(%s, %s, %s, %s, false, false, false)'):format(
                i, model, Dev.f(d.coords.x, 3), Dev.f(d.coords.y, 3), Dev.f(d.coords.z, 3))
            lines[#lines + 1] = ('SetEntityRotation(obj%d, %s, %s, %s, 2, false)'):format(i, Dev.f(d.rot.x), Dev.f(d.rot.y), Dev.f(d.rot.z))
            lines[#lines + 1] = ('FreezeEntityPosition(obj%d, true)'):format(i)
        end
        s = '-- load the models first (RequestModel) before running this\n' .. table.concat(lines, '\n')
    end
    Dev.copy(s, ('%d props (%s)'):format(#data, fmt))
end

-- Saved sets
Dev.api['placer.sets'] = function()
    local sets = Dev.load('propSets', {})
    local list = {}
    for name, d in pairs(sets) do list[#list + 1] = { name = name, count = #d } end
    table.sort(list, function(x, y) return x.name < y.name end)
    return list
end

Dev.api['placer.saveSet'] = function(a)
    local data = exportData()
    if #data == 0 then error('Nothing placed yet', 0) end
    local sets = Dev.load('propSets', {})
    local count = 0
    for _ in pairs(sets) do count = count + 1 end
    local name = (a.name and a.name ~= '') and a.name or ('Set ' .. (count + 1))
    sets[name] = data
    Dev.save('propSets', sets)
    return Dev.api['placer.sets']()
end

Dev.api['placer.loadSet'] = function(a)
    local sets = Dev.load('propSets', {})
    local data = sets[a.name]
    if not data then error('Set not found', 0) end
    for _, d in ipairs(data) do
        pcall(spawn, d.model, d.coords.x, d.coords.y, d.coords.z, d.rot.x, d.rot.y, d.rot.z)
    end
    Placer.setActive(true)
    return state()
end

Dev.api['placer.deleteSet'] = function(a)
    local sets = Dev.load('propSets', {})
    sets[a.name] = nil
    Dev.save('propSets', sets)
    return Dev.api['placer.sets']()
end

AddEventHandler('onResourceStop', function(name)
    if name ~= GetCurrentResourceName() then return end
    for _, o in ipairs(Placer.objs) do
        if DoesEntityExist(o.handle) and not o.external then DeleteEntity(o.handle) end
    end
end)

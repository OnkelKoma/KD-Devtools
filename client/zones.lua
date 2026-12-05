-- Zone builder: poly, box and sphere zones drawn live in the world, with an
-- inside check and export to ox_lib, ox_target, PolyZone and JSON.

Zones = {
    active = false,
    shape  = 'poly',            -- poly | box | sphere
    points = {},                -- poly points { x, y, z }
    minZ = nil, maxZ = nil, zLocked = false,
    box    = { center = nil, size = { x = 4.0, y = 4.0, z = 3.0 }, rot = 0.0 },
    sphere = { center = nil, radius = 3.0 },
    name   = 'my_zone',
}

local HINTS = {
    { 'LMB', 'add point / set centre' }, { 'E', 'point at your feet' },
    { 'Backspace', 'undo point' }, { 'Scroll', 'box rotation / radius' },
}

local function autoZ()
    if Zones.zLocked or #Zones.points == 0 then return end
    local lo, hi = math.huge, -math.huge
    for _, p in ipairs(Zones.points) do
        lo, hi = math.min(lo, p.z), math.max(hi, p.z)
    end
    Zones.minZ, Zones.maxZ = lo - 1.0, hi + 3.0
end

local function inPoly(x, y, pts)
    local inside, j = false, #pts
    for i = 1, #pts do
        local xi, yi, xj, yj = pts[i].x, pts[i].y, pts[j].x, pts[j].y
        if ((yi > y) ~= (yj > y)) and (x < (xj - xi) * (y - yi) / (yj - yi) + xi) then inside = not inside end
        j = i
    end
    return inside
end

local function boxCorners()
    local b = Zones.box
    local c, s = b.center, b.size
    local h = math.rad(b.rot)
    local cs, sn = math.cos(h), math.sin(h)
    local pts = {}
    for _, o in ipairs({ { -1, -1 }, { 1, -1 }, { 1, 1 }, { -1, 1 } }) do
        local lx, ly = o[1] * s.x / 2, o[2] * s.y / 2
        pts[#pts + 1] = { x = c.x + lx * cs - ly * sn, y = c.y + lx * sn + ly * cs }
    end
    return pts, c.z - s.z / 2, c.z + s.z / 2
end

local function isInside(p)
    if Zones.shape == 'poly' then
        if #Zones.points < 3 then return false end
        return p.z >= Zones.minZ and p.z <= Zones.maxZ and inPoly(p.x, p.y, Zones.points)
    elseif Zones.shape == 'box' then
        if not Zones.box.center then return false end
        local pts, lo, hi = boxCorners()
        return p.z >= lo and p.z <= hi and inPoly(p.x, p.y, pts)
    else
        local c = Zones.sphere.center
        return c and #(p - vector3(c.x, c.y, c.z)) <= Zones.sphere.radius or false
    end
end

local function drawWalls(pts, lo, hi, r, g, b)
    local n = #pts
    for i = 1, n do
        local a, c = pts[i], pts[i % n + 1]
        if n == 2 and i == 2 then break end
        DrawPoly(a.x, a.y, lo, c.x, c.y, lo, c.x, c.y, hi, r, g, b, 55)
        DrawPoly(c.x, c.y, hi, a.x, a.y, hi, a.x, a.y, lo, r, g, b, 55)
        DrawPoly(c.x, c.y, hi, c.x, c.y, lo, a.x, a.y, lo, r, g, b, 55)
        DrawPoly(a.x, a.y, lo, a.x, a.y, hi, c.x, c.y, hi, r, g, b, 55)
        DrawLine(a.x, a.y, lo, c.x, c.y, lo, r, g, b, 255)
        DrawLine(a.x, a.y, hi, c.x, c.y, hi, r, g, b, 255)
        DrawLine(a.x, a.y, lo, a.x, a.y, hi, r, g, b, 255)
    end
end

local function state()
    return {
        active = Zones.active, shape = Zones.shape, points = Zones.points,
        minZ = Zones.minZ, maxZ = Zones.maxZ, zLocked = Zones.zLocked,
        box = Zones.box, sphere = Zones.sphere, name = Zones.name,
    }
end

local function push() Dev.send('zones.state', state()) end

local function addPoint(p)
    if Zones.shape == 'poly' then
        Zones.points[#Zones.points + 1] = { x = Dev.round(p.x), y = Dev.round(p.y), z = Dev.round(p.z) }
        autoZ()
    elseif Zones.shape == 'box' then
        Zones.box.center = { x = Dev.round(p.x), y = Dev.round(p.y), z = Dev.round(p.z + Zones.box.size.z / 2) }
    else
        Zones.sphere.center = { x = Dev.round(p.x), y = Dev.round(p.y), z = Dev.round(p.z) }
    end
    push()
end

local function loop()
    local lastInside, push2 = nil, 0
    while Zones.active do
        DisableControlAction(0, 24, true)
        DisableControlAction(0, 25, true)
        DisableControlAction(0, 14, true)
        DisableControlAction(0, 15, true)
        DisableControlAction(0, 38, true)
        DisableControlAction(0, 177, true)
        DisableControlAction(0, 194, true)
        DisablePlayerFiring(PlayerId(), true)

        local r = Dev.raycast(Config.RayDistance, 1 | 16)
        if r.hit then
            DrawMarker(28, r.pos.x, r.pos.y, r.pos.z, 0, 0, 0, 0, 0, 0, 0.08, 0.08, 0.08, 255, 106, 61, 230, false, false, 2, false, nil, nil, false)
            if IsDisabledControlJustPressed(0, 24) then addPoint(r.pos) end
        end
        if IsDisabledControlJustPressed(0, 38) then
            local c = GetEntityCoords(PlayerPedId())
            addPoint(vector3(c.x, c.y, c.z - 1.0))
        end
        if IsDisabledControlJustPressed(0, 177) or IsDisabledControlJustPressed(0, 194) then
            if #Zones.points > 0 then table.remove(Zones.points); autoZ(); push() end
        end
        local up, down = IsDisabledControlJustPressed(0, 15), IsDisabledControlJustPressed(0, 14)
        if up or down then
            local d = up and 1 or -1
            if Zones.shape == 'box' then Zones.box.rot = (Zones.box.rot + d * 5.0) % 360.0 end
            if Zones.shape == 'sphere' then Zones.sphere.radius = math.max(0.25, Zones.sphere.radius + d * 0.25) end
            push()
        end

        local me = GetEntityCoords(PlayerPedId())
        local inside = isInside(me)
        local cr, cg, cb = 255, 106, 61
        if inside then cr, cg, cb = 60, 220, 120 end

        if Zones.shape == 'poly' and #Zones.points > 0 then
            local lo, hi = Zones.minZ or me.z - 1, Zones.maxZ or me.z + 3
            if #Zones.points >= 2 then drawWalls(Zones.points, lo, hi, cr, cg, cb) end
            for i, p in ipairs(Zones.points) do
                DrawMarker(28, p.x, p.y, p.z, 0, 0, 0, 0, 0, 0, 0.12, 0.12, 0.12, 255, 255, 255, 220, false, false, 2, false, nil, nil, false)
                Dev.drawText3D(p.x, p.y, p.z + 0.35, tostring(i), 0.32)
            end
        elseif Zones.shape == 'box' and Zones.box.center then
            local pts, lo, hi = boxCorners()
            drawWalls(pts, lo, hi, cr, cg, cb)
            local c = Zones.box.center
            local h = math.rad(Zones.box.rot)
            DrawLine(c.x, c.y, c.z, c.x - math.sin(h) * Zones.box.size.y / 2, c.y + math.cos(h) * Zones.box.size.y / 2, c.z, 255, 255, 255, 255)
        elseif Zones.shape == 'sphere' and Zones.sphere.center then
            local c, d = Zones.sphere.center, Zones.sphere.radius * 2
            DrawMarker(28, c.x, c.y, c.z, 0, 0, 0, 0, 0, 0, d, d, d, cr, cg, cb, 60, false, false, 2, false, nil, nil, false)
        end

        local now = GetGameTimer()
        if inside ~= lastInside or now > push2 then
            lastInside, push2 = inside, now + 1000
            Dev.send('zones.inside', inside)
        end
        Wait(0)
    end
end

function Zones.setActive(on)
    if on == Zones.active then return end
    Zones.active = on
    Dev.setAim('zones', on)
    Dev.setHints('zones', on and HINTS or nil)
    if on then CreateThread(loop) end
end

---------------------------------------------------------------------------
-- Export
---------------------------------------------------------------------------
local F = Dev.f

local function export(fmt)
    local name = Zones.name ~= '' and Zones.name or 'zone'
    local s = Zones.shape
    if s == 'poly' then
        if #Zones.points < 3 then error('A poly zone needs at least 3 points', 0) end
        local lo, hi = Zones.minZ, Zones.maxZ
        local mid, thick = (lo + hi) / 2, hi - lo
        local L = {}
        if fmt == 'ox' or fmt == 'ox_target' then
            if fmt == 'ox' then
                L[1] = 'local zone = lib.zones.poly({'
                L[#L + 1] = ("    name = '%s',"):format(name)
            else
                L[1] = 'exports.ox_target:addPolyZone({'
                L[#L + 1] = ("    name = '%s',"):format(name)
            end
            L[#L + 1] = '    points = {'
            for _, p in ipairs(Zones.points) do L[#L + 1] = ('        vec3(%s, %s, %s),'):format(F(p.x), F(p.y), F(mid)) end
            L[#L + 1] = '    },'
            L[#L + 1] = ('    thickness = %s,'):format(F(thick))
            L[#L + 1] = '    debug = true,'
            if fmt == 'ox' then
                L[#L + 1] = '    onEnter = function() end,'
                L[#L + 1] = '    onExit = function() end,'
            else
                L[#L + 1] = "    options = {\n        { name = '" .. name .. "', label = 'Interact', icon = 'fa-solid fa-hand', onSelect = function() end },\n    },"
            end
            L[#L + 1] = '})'
        elseif fmt == 'polyzone' then
            L[1] = 'local zone = PolyZone:Create({'
            for _, p in ipairs(Zones.points) do L[#L + 1] = ('    vector2(%s, %s),'):format(F(p.x), F(p.y)) end
            L[#L + 1] = ("}, {\n    name = '%s',\n    minZ = %s,\n    maxZ = %s,\n    debugPoly = true,\n})"):format(name, F(lo), F(hi))
        else
            local pts = {}
            for _, p in ipairs(Zones.points) do pts[#pts + 1] = { x = p.x, y = p.y } end
            return json.encode({ name = name, type = 'poly', points = pts, minZ = lo, maxZ = hi })
        end
        return table.concat(L, '\n')
    elseif s == 'box' then
        local b = Zones.box
        if not b.center then error('Click to set the box centre first', 0) end
        local c, z = b.center, b.size
        if fmt == 'ox' then
            return ("local zone = lib.zones.box({\n    name = '%s',\n    coords = vec3(%s, %s, %s),\n    size = vec3(%s, %s, %s),\n    rotation = %s,\n    debug = true,\n    onEnter = function() end,\n    onExit = function() end,\n})")
                :format(name, F(c.x), F(c.y), F(c.z), F(z.x), F(z.y), F(z.z), F(b.rot, 1))
        elseif fmt == 'ox_target' then
            return ("exports.ox_target:addBoxZone({\n    name = '%s',\n    coords = vec3(%s, %s, %s),\n    size = vec3(%s, %s, %s),\n    rotation = %s,\n    debug = true,\n    options = {\n        { name = '%s', label = 'Interact', icon = 'fa-solid fa-hand', onSelect = function() end },\n    },\n})")
                :format(name, F(c.x), F(c.y), F(c.z), F(z.x), F(z.y), F(z.z), F(b.rot, 1), name)
        elseif fmt == 'polyzone' then
            -- BoxZone: width = x size, length = y size
            return ("local zone = BoxZone:Create(vector3(%s, %s, %s), %s, %s, {\n    name = '%s',\n    heading = %s,\n    minZ = %s,\n    maxZ = %s,\n    debugPoly = true,\n})")
                :format(F(c.x), F(c.y), F(c.z), F(z.y), F(z.x), name, F(b.rot, 1), F(c.z - z.z / 2), F(c.z + z.z / 2))
        else
            return json.encode({ name = name, type = 'box', coords = c, size = z, rotation = b.rot })
        end
    else
        local sp = Zones.sphere
        if not sp.center then error('Click to set the sphere centre first', 0) end
        local c = sp.center
        if fmt == 'ox' then
            return ("local zone = lib.zones.sphere({\n    name = '%s',\n    coords = vec3(%s, %s, %s),\n    radius = %s,\n    debug = true,\n    onEnter = function() end,\n    onExit = function() end,\n})")
                :format(name, F(c.x), F(c.y), F(c.z), F(sp.radius))
        elseif fmt == 'ox_target' then
            return ("exports.ox_target:addSphereZone({\n    name = '%s',\n    coords = vec3(%s, %s, %s),\n    radius = %s,\n    debug = true,\n    options = {\n        { name = '%s', label = 'Interact', icon = 'fa-solid fa-hand', onSelect = function() end },\n    },\n})")
                :format(name, F(c.x), F(c.y), F(c.z), F(sp.radius), name)
        elseif fmt == 'polyzone' then
            return ("local zone = CircleZone:Create(vector3(%s, %s, %s), %s, {\n    name = '%s',\n    useZ = true,\n    debugPoly = true,\n})")
                :format(F(c.x), F(c.y), F(c.z), F(sp.radius), name)
        else
            return json.encode({ name = name, type = 'sphere', coords = c, radius = sp.radius })
        end
    end
end

---------------------------------------------------------------------------
-- NUI api
---------------------------------------------------------------------------
Dev.api['zones.toggle'] = function(a)
    Zones.setActive(a.on == nil and not Zones.active or a.on)
    return state()
end

Dev.api['zones.state'] = function() return state() end

Dev.api['zones.set'] = function(a)
    if a.shape then Zones.shape = a.shape end
    if a.name then Zones.name = a.name end
    if a.minZ then Zones.minZ = tonumber(a.minZ); Zones.zLocked = true end
    if a.maxZ then Zones.maxZ = tonumber(a.maxZ); Zones.zLocked = true end
    if a.zLocked ~= nil then Zones.zLocked = a.zLocked; autoZ() end
    if a.box then
        for k, v in pairs(a.box.size or {}) do Zones.box.size[k] = tonumber(v) or Zones.box.size[k] end
        if a.box.rot then Zones.box.rot = tonumber(a.box.rot) or 0.0 end
    end
    if a.radius then Zones.sphere.radius = tonumber(a.radius) or Zones.sphere.radius end
    return state()
end

Dev.api['zones.removePoint'] = function(a)
    table.remove(Zones.points, a.index)
    autoZ()
    return state()
end

Dev.api['zones.clear'] = function()
    Zones.points, Zones.minZ, Zones.maxZ, Zones.zLocked = {}, nil, nil, false
    Zones.box.center, Zones.sphere.center = nil, nil
    return state()
end

Dev.api['zones.export'] = function(a)
    Dev.copy(export(a.fmt or 'ox'), 'Zone (' .. (a.fmt or 'ox') .. ')')
end

Dev.api['zones.saved'] = function()
    local list = {}
    for name, z in pairs(Dev.load('zones', {})) do list[#list + 1] = { name = name, shape = z.shape } end
    table.sort(list, function(x, y) return x.name < y.name end)
    return list
end

Dev.api['zones.save'] = function()
    local all = Dev.load('zones', {})
    all[Zones.name] = { shape = Zones.shape, points = Zones.points, minZ = Zones.minZ, maxZ = Zones.maxZ, box = Zones.box, sphere = Zones.sphere }
    Dev.save('zones', all)
    return Dev.api['zones.saved']()
end

Dev.api['zones.load'] = function(a)
    local z = Dev.load('zones', {})[a.name]
    if not z then error('Zone not found', 0) end
    Zones.name, Zones.shape, Zones.points = a.name, z.shape, z.points or {}
    Zones.minZ, Zones.maxZ, Zones.zLocked = z.minZ, z.maxZ, true
    Zones.box = z.box or Zones.box
    Zones.sphere = z.sphere or Zones.sphere
    Zones.setActive(true)
    return state()
end

Dev.api['zones.delete'] = function(a)
    local all = Dev.load('zones', {})
    all[a.name] = nil
    Dev.save('zones', all)
    return Dev.api['zones.saved']()
end

Dev.api['zones.tpTo'] = function()
    local p
    if Zones.shape == 'poly' then p = Zones.points[1] elseif Zones.shape == 'box' then p = Zones.box.center else p = Zones.sphere.center end
    if not p then error('Zone is empty', 0) end
    Dev.teleport(p.x, p.y, p.z + 1.0)
end

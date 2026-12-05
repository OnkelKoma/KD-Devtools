-- Lua console (runs in your own client) and server-side helpers for the Server tab.

local function dump(v, depth, seen)
    depth, seen = depth or 0, seen or {}
    local t = type(v)
    if t == 'string' then return ('%q'):format(v) end
    if t ~= 'table' then return tostring(v) end
    if seen[v] then return '<cycle>' end
    if depth > 3 then return '{...}' end
    seen[v] = true
    local parts, n = {}, 0
    local pad = string.rep('  ', depth + 1)
    for k, val in pairs(v) do
        n = n + 1
        if n > 60 then parts[#parts + 1] = pad .. '...'; break end
        local key = type(k) == 'string' and k:match('^[%a_][%w_]*$') and k or ('[' .. dump(k, depth + 1, seen) .. ']')
        parts[#parts + 1] = ('%s%s = %s'):format(pad, key, dump(val, depth + 1, seen))
    end
    if #parts == 0 then return '{}' end
    return '{\n' .. table.concat(parts, ',\n') .. '\n' .. string.rep('  ', depth) .. '}'
end

Dev.api['lua.run'] = function(a)
    if not Config.LuaConsole then error('The Lua console is turned off in config.lua', 0) end
    local out = {}
    local function capture(...)
        local t = {}
        for i = 1, select('#', ...) do
            local v = select(i, ...)
            t[#t + 1] = type(v) == 'table' and dump(v) or tostring(v)
        end
        out[#out + 1] = table.concat(t, '  ')
    end
    local env = setmetatable({
        print = capture,
        ped = PlayerPedId(),
        veh = GetVehiclePedIsIn(PlayerPedId(), false),
        coords = GetEntityCoords(PlayerPedId()),
        selected = Inspector.selected,
        dump = dump,
    }, { __index = _G })

    local code = a.code or ''
    local fn, err = load('return ' .. code, '=console', 't', env)
    if not fn then fn, err = load(code, '=console', 't', env) end
    if not fn then return { ok = false, out = err } end

    local t0 = GetGameTimer()
    local res = table.pack(pcall(fn))
    local ms = GetGameTimer() - t0
    if not res[1] then
        out[#out + 1] = tostring(res[2])
        return { ok = false, out = table.concat(out, '\n'), ms = ms }
    end
    for i = 2, res.n do capture(res[i]) end
    return { ok = true, out = table.concat(out, '\n'), ms = ms }
end

Dev.api['server.info'] = function() return Dev.server('serverInfo') end
Dev.api['server.resources'] = function() return Dev.server('resources') end
Dev.api['server.resourceAction'] = function(a) return Dev.server('resourceAction', a.name, a.action) end

Dev.api['util.hash'] = function(a)
    local h = GetHashKey(a.text or '')
    return { signed = h, unsigned = h & 0xFFFFFFFF, hex = ('0x%08X'):format(h & 0xFFFFFFFF) }
end

Dev.api['util.label'] = function(a)
    return GetLabelText(a.text or '')
end

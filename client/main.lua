-- KD-DevTools core: panel open/close, NUI bridge, permission and shared helpers.

Dev = {
    api      = {},     -- functions the NUI can call: Dev.api['tool.action'] = function(args) ... end
    open     = false,
    focused  = false,
    allowed  = false,
    aimUsers = {},     -- tools that need the aim ray / crosshair right now
}

local RES = GetCurrentResourceName()

---------------------------------------------------------------------------
-- NUI messaging
---------------------------------------------------------------------------
function Dev.send(action, data)
    SendNUIMessage({ action = action, data = data })
end

function Dev.notify(msg, kind)
    Dev.send('toast', { msg = msg, kind = kind or 'info' })
end

-- Copies text through the NUI (and prints it to F8 as a fallback).
function Dev.copy(text, label)
    Dev.send('copy', { text = text, label = label })
    print(('^3[kd_devtools]^7 %s\n%s'):format(label or 'Copied', text))
end

-- Hints bar shown at the top of the screen while a tool is using the keyboard.
local hints = {}
function Dev.setHints(owner, list)
    hints[owner] = list
    local merged = {}
    for _, v in pairs(hints) do
        for _, h in ipairs(v) do merged[#merged + 1] = h end
    end
    Dev.send('hints', merged)
end

-- Tools that use the aim ray register here so the NUI shows a crosshair.
function Dev.setAim(owner, on)
    Dev.aimUsers[owner] = on or nil
    Dev.send('crosshair', next(Dev.aimUsers) ~= nil)
end

---------------------------------------------------------------------------
-- Server calls (request / reply with ids)
---------------------------------------------------------------------------
local pending, nextId = {}, 0

function Dev.server(name, ...)
    nextId = nextId + 1
    local id = nextId
    local p = promise.new()
    pending[id] = p
    TriggerServerEvent('kd_devtools:call', id, name, ...)
    SetTimeout(8000, function()
        if pending[id] then
            pending[id] = nil
            p:resolve({ false, 'Server did not answer' })
        end
    end)
    local res = Citizen.Await(p)
    if not res[1] then error(res[2], 0) end
    return res[2]
end

RegisterNetEvent('kd_devtools:reply', function(id, ok, data)
    local p = pending[id]
    if p then
        pending[id] = nil
        p:resolve({ ok, data })
    end
end)

---------------------------------------------------------------------------
-- Open / close / focus
---------------------------------------------------------------------------
function Dev.setFocus(state)
    Dev.focused = state
    SetNuiFocus(state, state)
    SetNuiFocusKeepInput(false)
    Dev.send('focus', state)
end

function Dev.setOpen(state)
    Dev.open = state
    Dev.send('visible', state)
    Dev.setFocus(state)
end

local function checkPerm()
    local ok, res = pcall(Dev.server, 'perm')
    Dev.allowed = ok and res == true
    return Dev.allowed
end

local function toggle()
    if not Dev.allowed and not checkPerm() then
        return Dev.notifyGame('You do not have access to KD-DevTools.')
    end
    if not Dev.open then
        Dev.setOpen(true)
    elseif not Dev.focused then
        Dev.setFocus(true)
    else
        Dev.setFocus(false)
    end
end

function Dev.notifyGame(msg)
    BeginTextCommandThefeedPost('STRING')
    AddTextComponentSubstringPlayerName(msg)
    EndTextCommandThefeedPostTicker(false, false)
end

RegisterCommand(Config.Command, toggle, false)
RegisterKeyMapping(Config.Command, 'KD-DevTools: open / free mouse', 'keyboard', Config.OpenKey)

RegisterNUICallback('close', function(_, cb)
    Dev.setOpen(false)
    cb(true)
end)

RegisterNUICallback('unfocus', function(_, cb)
    Dev.setFocus(false)
    cb(true)
end)

RegisterNUICallback('ready', function(_, cb)
    cb({
        resource   = RES,
        openKey    = Config.OpenKey,
        luaConsole = Config.LuaConsole,
        resourceControl = Config.ResourceControl,
        version    = GetResourceMetadata(RES, 'version', 0),
    })
end)

-- One generic callback: { fn = 'tool.action', args = {...} }
RegisterNUICallback('api', function(req, cb)
    local fn = Dev.api[req.fn]
    if not fn then return cb({ ok = false, err = 'Unknown action ' .. tostring(req.fn) }) end
    local ok, res = pcall(fn, req.args or {})
    if ok then
        cb({ ok = true, data = res })
    else
        cb({ ok = false, err = tostring(res):gsub('^.-:%d+: ', '') })
    end
end)

CreateThread(function()
    Wait(1500)
    checkPerm()
end)

AddEventHandler('onResourceStop', function(name)
    if name ~= RES then return end
    if Dev.open then SetNuiFocus(false, false) end
end)

---------------------------------------------------------------------------
-- Math / world helpers
---------------------------------------------------------------------------
function Dev.round(n, d)
    local m = 10 ^ (d or 2)
    return math.floor(n * m + 0.5) / m
end

function Dev.f(n, d) return ('%.' .. (d or 2) .. 'f'):format(n + 0.0) end

function Dev.rotToDir(rot)
    local z, x = math.rad(rot.z), math.rad(rot.x)
    local n = math.abs(math.cos(x))
    return vector3(-math.sin(z) * n, math.cos(z) * n, math.sin(x))
end

-- Heading without GetHeadingFromVector_2d (that native can hang the game).
function Dev.headingOf(x, y)
    return math.deg(math.atan(-x, y)) % 360.0
end

function Dev.camPos()
    return GetFinalRenderedCamCoord(), GetFinalRenderedCamRot(2)
end

--- Synchronous ray from the active camera (gameplay cam or freecam).
--- @return table|nil { hit, pos, normal, material, entity }
function Dev.raycast(dist, flags, ignore)
    local from, rot = Dev.camPos()
    local to = from + Dev.rotToDir(rot) * (dist or Config.RayDistance)
    local handle = StartExpensiveSynchronousShapeTestLosProbe(from.x, from.y, from.z, to.x, to.y, to.z,
        flags or -1, ignore or PlayerPedId(), 4)
    local _, hit, pos, normal, material, entity = GetShapeTestResultIncludingMaterial(handle)
    return { hit = hit == 1, pos = pos, normal = normal, material = material, entity = entity, from = from, to = to }
end

function Dev.loadModel(model, timeout)
    local hash = type(model) == 'number' and model or joaat(model)
    if not IsModelInCdimage(hash) or not IsModelValid(hash) then
        error(('Model "%s" does not exist'):format(tostring(model)), 0)
    end
    RequestModel(hash)
    local t = GetGameTimer() + (timeout or 8000)
    while not HasModelLoaded(hash) do
        if GetGameTimer() > t then error('Model took too long to load', 0) end
        Wait(0)
    end
    return hash
end

function Dev.loadDict(dict)
    if not DoesAnimDictExist(dict) then error(('Anim dict "%s" does not exist'):format(dict), 0) end
    RequestAnimDict(dict)
    local t = GetGameTimer() + 5000
    while not HasAnimDictLoaded(dict) do
        if GetGameTimer() > t then error('Anim dict took too long to load', 0) end
        Wait(0)
    end
end

function Dev.loadPtfx(asset)
    RequestNamedPtfxAsset(asset)
    local t = GetGameTimer() + 5000
    while not HasNamedPtfxAssetLoaded(asset) do
        if GetGameTimer() > t then error(('Particle asset "%s" did not load'):format(asset), 0) end
        Wait(0)
    end
end

function Dev.control(ent)
    if not NetworkGetEntityIsNetworked(ent) then return true end
    local t = GetGameTimer() + 1500
    NetworkRequestControlOfEntity(ent)
    while not NetworkHasControlOfEntity(ent) and GetGameTimer() < t do
        Wait(0)
        NetworkRequestControlOfEntity(ent)
    end
    return NetworkHasControlOfEntity(ent)
end

function Dev.drawText3D(x, y, z, text, scale, r, g, b)
    SetDrawOrigin(x, y, z, 0)
    SetTextScale(0.0, scale or 0.3)
    SetTextFont(4)
    SetTextCentre(true)
    SetTextOutline()
    SetTextColour(r or 255, g or 255, b or 255, 235)
    BeginTextCommandDisplayText('STRING')
    AddTextComponentSubstringPlayerName(text)
    EndTextCommandDisplayText(0.0, 0.0)
    ClearDrawOrigin()
end

-- 12 edges of an entity's bounding box.
function Dev.drawBox(ent, r, g, b)
    local mn, mx = GetModelDimensions(GetEntityModel(ent))
    local function o(x, y, z) return GetOffsetFromEntityInWorldCoords(ent, x, y, z) end
    local c = {
        o(mn.x, mn.y, mn.z), o(mx.x, mn.y, mn.z), o(mx.x, mx.y, mn.z), o(mn.x, mx.y, mn.z),
        o(mn.x, mn.y, mx.z), o(mx.x, mn.y, mx.z), o(mx.x, mx.y, mx.z), o(mn.x, mx.y, mx.z),
    }
    local edges = { {1,2},{2,3},{3,4},{4,1},{5,6},{6,7},{7,8},{8,5},{1,5},{2,6},{3,7},{4,8} }
    for _, e in ipairs(edges) do
        local a, bb = c[e[1]], c[e[2]]
        DrawLine(a.x, a.y, a.z, bb.x, bb.y, bb.z, r, g, b, 255)
    end
end

function Dev.drawAxes(ent, len)
    len = len or 1.0
    local p = GetEntityCoords(ent)
    local x = GetOffsetFromEntityInWorldCoords(ent, len, 0.0, 0.0)
    local y = GetOffsetFromEntityInWorldCoords(ent, 0.0, len, 0.0)
    local z = GetOffsetFromEntityInWorldCoords(ent, 0.0, 0.0, len)
    DrawLine(p.x, p.y, p.z, x.x, x.y, x.z, 255, 60, 60, 255)
    DrawLine(p.x, p.y, p.z, y.x, y.y, y.z, 60, 255, 90, 255)
    DrawLine(p.x, p.y, p.z, z.x, z.y, z.z, 70, 140, 255, 255)
end

---------------------------------------------------------------------------
-- Formatting coords for copy
---------------------------------------------------------------------------
function Dev.fmtCoords(fmt, x, y, z, h)
    local F = function(n) return Dev.f(n, 2) end
    h = h or 0.0
    if fmt == 'vec3' then return ('vec3(%s, %s, %s)'):format(F(x), F(y), F(z))
    elseif fmt == 'vec4' then return ('vec4(%s, %s, %s, %s)'):format(F(x), F(y), F(z), F(h))
    elseif fmt == 'vector3' then return ('vector3(%s, %s, %s)'):format(F(x), F(y), F(z))
    elseif fmt == 'vector4' then return ('vector4(%s, %s, %s, %s)'):format(F(x), F(y), F(z), F(h))
    elseif fmt == 'table' then return ('{ x = %s, y = %s, z = %s, w = %s }'):format(F(x), F(y), F(z), F(h))
    elseif fmt == 'json' then return ('{"x": %s, "y": %s, "z": %s, "w": %s}'):format(F(x), F(y), F(z), F(h))
    elseif fmt == 'heading' then return F(h)
    else return ('%s, %s, %s'):format(F(x), F(y), F(z)) end
end

-- KVP storage (per client) for saved locations, prop sets, zones ...
function Dev.load(key, default)
    local raw = GetResourceKvpString(key)
    if not raw or raw == '' then return default end
    local ok, val = pcall(json.decode, raw)
    return ok and val or default
end

function Dev.save(key, val)
    SetResourceKvp(key, json.encode(val))
end

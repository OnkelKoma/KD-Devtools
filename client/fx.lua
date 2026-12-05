-- Particle, marker, sound and timecycle testers.

local FX = { loops = {}, marker = nil }

---------------------------------------------------------------------------
-- Particles
---------------------------------------------------------------------------
local function fxPos(where)
    if where == 'aim' then
        local r = Dev.raycast()
        if not r.hit then error('Aim at something first', 0) end
        return r.pos
    end
    return GetOffsetFromEntityInWorldCoords(PlayerPedId(), 0.0, 1.5, -0.5)
end

Dev.api['ptfx.play'] = function(a)
    local asset, name = a.asset or 'core', a.name or ''
    if name == '' then error('Type an effect name', 0) end
    Dev.loadPtfx(asset)
    UseParticleFxAsset(asset)
    local scale = (tonumber(a.scale) or 1.0) + 0.0
    local handle
    if a.where == 'self' and a.looped then
        handle = StartParticleFxLoopedOnEntity(name, PlayerPedId(), 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, scale, false, false, false)
    else
        local p = fxPos(a.where)
        if a.looped then
            handle = StartParticleFxLoopedAtCoord(name, p.x, p.y, p.z, 0.0, 0.0, 0.0, scale, false, false, false, false)
        else
            StartParticleFxNonLoopedAtCoord(name, p.x, p.y, p.z, 0.0, 0.0, 0.0, scale, false, false, false)
        end
    end
    if handle then
        if a.color then
            SetParticleFxLoopedColour(handle, a.color.r / 255, a.color.g / 255, a.color.b / 255, false)
        end
        FX.loops[#FX.loops + 1] = handle
    end
    RemoveNamedPtfxAsset(asset)
    return #FX.loops
end

Dev.api['ptfx.stop'] = function()
    for _, h in ipairs(FX.loops) do
        StopParticleFxLooped(h, false)
        RemoveParticleFx(h, false)
    end
    FX.loops = {}
    return 0
end

Dev.api['ptfx.copy'] = function(a)
    local s
    if a.looped then
        s = ([[RequestNamedPtfxAsset('%s')
while not HasNamedPtfxAssetLoaded('%s') do Wait(0) end
UseParticleFxAsset('%s')
local fx = StartParticleFxLoopedAtCoord('%s', coords.x, coords.y, coords.z, 0.0, 0.0, 0.0, %s, false, false, false, false)
-- StopParticleFxLooped(fx, false)]]):format(a.asset, a.asset, a.asset, a.name, Dev.f(tonumber(a.scale) or 1.0))
    else
        s = ([[RequestNamedPtfxAsset('%s')
while not HasNamedPtfxAssetLoaded('%s') do Wait(0) end
UseParticleFxAsset('%s')
StartParticleFxNonLoopedAtCoord('%s', coords.x, coords.y, coords.z, 0.0, 0.0, 0.0, %s, false, false, false)]]):format(
            a.asset, a.asset, a.asset, a.name, Dev.f(tonumber(a.scale) or 1.0))
    end
    Dev.copy(s, 'Particle code')
end

---------------------------------------------------------------------------
-- Markers (drawn every frame while enabled)
---------------------------------------------------------------------------
local function markerPos(m)
    if m.where == 'fixed' and m.fixed then return vector3(m.fixed.x, m.fixed.y, m.fixed.z) end
    if m.where == 'aim' then
        local r = Dev.raycast(Config.RayDistance, 1 | 16)
        return r.hit and r.pos or nil
    end
    local c = GetEntityCoords(PlayerPedId())
    return GetOffsetFromEntityInWorldCoords(PlayerPedId(), 0.0, 2.0, -0.98) or c
end

Dev.api['marker.set'] = function(a)
    if not a.enabled then FX.marker = nil return false end
    local wasOff = FX.marker == nil
    if a.where == 'fixed' and (not FX.marker or not FX.marker.fixed) then
        local p = markerPos({ where = 'self' })
        a.fixed = { x = p.x, y = p.y, z = p.z }
    elseif FX.marker and FX.marker.fixed then
        a.fixed = FX.marker.fixed
    end
    FX.marker = a
    if wasOff then
        CreateThread(function()
            while FX.marker do
                local m = FX.marker
                local p = markerPos(m)
                if p then
                    DrawMarker(math.floor(m.type or 1), p.x, p.y, p.z + (m.offsetZ or 0.0), 0.0, 0.0, 0.0,
                        (m.rx or 0.0) + 0.0, (m.ry or 0.0) + 0.0, (m.rz or 0.0) + 0.0,
                        (m.sx or 1.0) + 0.0, (m.sy or 1.0) + 0.0, (m.sz or 1.0) + 0.0,
                        m.r or 255, m.g or 106, m.b or 61, m.a or 160,
                        m.bob == true, m.face == true, 2, m.spin == true, nil, nil, false)
                end
                Wait(0)
            end
        end)
    end
    return true
end

Dev.api['marker.copy'] = function(a)
    local m = FX.marker or a
    local s = ('DrawMarker(%d, coords.x, coords.y, coords.z, 0.0, 0.0, 0.0, %s, %s, %s, %s, %s, %s, %d, %d, %d, %d, %s, %s, 2, %s, nil, nil, false)')
        :format(math.floor(m.type or 1), Dev.f(m.rx or 0, 1), Dev.f(m.ry or 0, 1), Dev.f(m.rz or 0, 1),
            Dev.f(m.sx or 1), Dev.f(m.sy or 1), Dev.f(m.sz or 1), m.r or 255, m.g or 106, m.b or 61, m.a or 160,
            tostring(m.bob == true), tostring(m.face == true), tostring(m.spin == true))
    if m.where == 'fixed' and m.fixed then
        s = ('local coords = vec3(%s, %s, %s)\n'):format(Dev.f(m.fixed.x), Dev.f(m.fixed.y), Dev.f(m.fixed.z)) .. s
    end
    Dev.copy(s, 'Marker code')
end

---------------------------------------------------------------------------
-- Sounds
---------------------------------------------------------------------------
Dev.api['sound.play'] = function(a)
    local id = GetSoundId()
    if a.where == 'coord' then
        local c = GetEntityCoords(PlayerPedId())
        PlaySoundFromCoord(id, a.name, c.x, c.y, c.z, (a.set ~= '' and a.set) or nil, false, 10, false)
    else
        PlaySoundFrontend(id, a.name, (a.set ~= '' and a.set) or nil, true)
    end
    SetTimeout(10000, function() StopSound(id); ReleaseSoundId(id) end)
end

Dev.api['sound.copy'] = function(a)
    Dev.copy(("PlaySoundFrontend(-1, '%s', '%s', true)"):format(a.name, a.set or ''), 'Sound code')
end

---------------------------------------------------------------------------
-- Timecycle
---------------------------------------------------------------------------
Dev.api['tc.set'] = function(a)
    if not a.name or a.name == '' then
        ClearTimecycleModifier()
        ClearExtraTimecycleModifier()
        return
    end
    SetTimecycleModifier(a.name)
    SetTimecycleModifierStrength((tonumber(a.strength) or 1.0) + 0.0)
end

Dev.api['tc.copy'] = function(a)
    Dev.copy(("SetTimecycleModifier('%s')\nSetTimecycleModifierStrength(%s)"):format(a.name, Dev.f(tonumber(a.strength) or 1.0)), 'Timecycle code')
end

Dev.api['screen.effect'] = function(a)
    if not a.name or a.name == '' then AnimpostfxStopAll() return end
    AnimpostfxPlay(a.name, 0, a.loop == true)
end

AddEventHandler('onResourceStop', function(name)
    if name ~= GetCurrentResourceName() then return end
    for _, h in ipairs(FX.loops) do StopParticleFxLooped(h, false) end
end)

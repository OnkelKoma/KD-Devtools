-- World (time, weather, density, blackout, clear area) and self (god, noclip,
-- invisible, model, heal ...). Overrides are local to you and re-applied every
-- frame so weather/time sync scripts don't fight them.

local W = {
    time = nil,        -- { h, m } when overridden
    weather = nil,     -- weather type when overridden
    density = nil,     -- { veh, ped } multipliers
    blackout = false,
    god = false, invisible = false, noRagdoll = false, stamina = false,
    superJump = false, fastRun = false, noclip = false, noclipSpeed = 1.0,
}

local running = false

local function anyActive()
    return W.time or W.weather or W.density or W.god or W.invisible or W.noRagdoll
        or W.stamina or W.superJump or W.noclip
end

local NOCLIP_HINTS = {
    { 'W A S D', 'move' }, { 'Q / E', 'down / up' }, { 'Shift / Alt', 'fast / slow' }, { 'Scroll', 'speed' },
}

local function noclipStep(ped)
    local ent = ped
    local veh = GetVehiclePedIsIn(ped, false)
    if veh ~= 0 then ent = veh end
    for _, c in ipairs({ 30, 31, 32, 33, 34, 35, 36, 21, 19, 44, 38, 22, 14, 15 }) do DisableControlAction(0, c, true) end
    local _, rot = Dev.camPos()
    local fwd = Dev.rotToDir(rot)
    local zr = math.rad(rot.z)
    local right = vector3(math.cos(zr), math.sin(zr), 0.0)
    if IsDisabledControlJustPressed(0, 15) then W.noclipSpeed = math.min(20.0, W.noclipSpeed * 1.25) end
    if IsDisabledControlJustPressed(0, 14) then W.noclipSpeed = math.max(0.1, W.noclipSpeed / 1.25) end
    local m = W.noclipSpeed * 10.0 * GetFrameTime()
    if IsDisabledControlPressed(0, 21) then m = m * 4.0 end
    if IsDisabledControlPressed(0, 19) then m = m * 0.2 end
    local d = vector3(0.0, 0.0, 0.0)
    if IsDisabledControlPressed(0, 32) then d = d + fwd end
    if IsDisabledControlPressed(0, 33) then d = d - fwd end
    if IsDisabledControlPressed(0, 35) then d = d + right end
    if IsDisabledControlPressed(0, 34) then d = d - right end
    if IsDisabledControlPressed(0, 38) then d = d + vector3(0.0, 0.0, 1.0) end
    if IsDisabledControlPressed(0, 44) then d = d - vector3(0.0, 0.0, 1.0) end
    local p = GetEntityCoords(ent) + d * m
    SetEntityCoordsNoOffset(ent, p.x, p.y, p.z, true, true, true)
    SetEntityHeading(ent, rot.z % 360.0)
    SetEntityVelocity(ent, 0.0, 0.0, 0.0)
end

local function ensureLoop()
    if running then return end
    running = true
    CreateThread(function()
        local lastWeather = 0
        while anyActive() do
            local ped = PlayerPedId()
            local pid = PlayerId()
            if W.time then NetworkOverrideClockTime(W.time.h, W.time.m, 0) end
            if W.weather and GetGameTimer() > lastWeather then
                lastWeather = GetGameTimer() + 1000
                ClearOverrideWeather()
                ClearWeatherTypePersist()
                SetWeatherTypeNowPersist(W.weather)
                SetOverrideWeather(W.weather)
                SetForceVehicleTrails(W.weather == 'XMAS')
                SetForcePedFootstepsTracks(W.weather == 'XMAS')
            end
            if W.density then
                SetVehicleDensityMultiplierThisFrame(W.density.veh)
                SetRandomVehicleDensityMultiplierThisFrame(W.density.veh)
                SetParkedVehicleDensityMultiplierThisFrame(W.density.veh)
                SetPedDensityMultiplierThisFrame(W.density.ped)
                SetScenarioPedDensityMultiplierThisFrame(W.density.ped, W.density.ped)
            end
            if W.god then
                SetEntityInvincible(ped, true)
                SetPlayerInvincible(pid, true)
            end
            if W.invisible then SetEntityLocallyVisible(ped) SetEntityAlpha(ped, 120, false) end
            if W.noRagdoll then SetPedCanRagdoll(ped, false) end
            if W.stamina then RestorePlayerStamina(pid, 1.0) end
            if W.superJump then SetSuperJumpThisFrame(pid) end
            if W.noclip then noclipStep(ped) end
            Wait(0)
        end
        running = false
    end)
end

local function state()
    return {
        time = W.time, weather = W.weather, density = W.density, blackout = W.blackout,
        god = W.god, invisible = W.invisible, noRagdoll = W.noRagdoll, stamina = W.stamina,
        superJump = W.superJump, fastRun = W.fastRun, noclip = W.noclip,
        clock = { h = GetClockHours(), m = GetClockMinutes() },
    }
end

Dev.api['world.state'] = function() return state() end

Dev.api['world.time'] = function(a)
    if a.clear then
        W.time = nil
    else
        W.time = { h = math.floor(tonumber(a.h) or 12), m = math.floor(tonumber(a.m) or 0) }
        NetworkOverrideClockTime(W.time.h, W.time.m, 0)
        ensureLoop()
    end
    return state()
end

Dev.api['world.weather'] = function(a)
    if a.clear then
        W.weather = nil
        ClearOverrideWeather()
        ClearWeatherTypePersist()
        SetForceVehicleTrails(false)
        SetForcePedFootstepsTracks(false)
    else
        W.weather = a.weather
        SetWeatherTypeOvertimePersist(a.weather, 2.0)
        ensureLoop()
    end
    return state()
end

Dev.api['world.density'] = function(a)
    if a.clear then W.density = nil
    else
        W.density = { veh = (tonumber(a.veh) or 1.0) + 0.0, ped = (tonumber(a.ped) or 1.0) + 0.0 }
        ensureLoop()
    end
    return state()
end

Dev.api['world.blackout'] = function(a)
    W.blackout = a.on == true
    SetArtificialLightsState(W.blackout)
    SetArtificialLightsStateAffectsVehicles(false)
    return state()
end

Dev.api['world.clear'] = function(a)
    local c = GetEntityCoords(PlayerPedId())
    local r = (tonumber(a.radius) or 50.0) + 0.0
    if a.what == 'peds' or a.what == 'all' then ClearAreaOfPeds(c.x, c.y, c.z, r, 1) end
    if a.what == 'vehicles' or a.what == 'all' then ClearAreaOfVehicles(c.x, c.y, c.z, r, false, false, false, false, false) end
    if a.what == 'objects' or a.what == 'all' then ClearAreaOfObjects(c.x, c.y, c.z, r, 0) end
    if a.what == 'cops' or a.what == 'all' then ClearAreaOfCops(c.x, c.y, c.z, r, 0) end
    if a.what == 'fire' or a.what == 'all' then StopFireInRange(c.x, c.y, c.z, r) end
end

Dev.api['self.toggle'] = function(a)
    local k = a.key
    local ped, pid = PlayerPedId(), PlayerId()
    W[k] = a.on == true
    if k == 'god' and not W.god then
        SetEntityInvincible(ped, false)
        SetPlayerInvincible(pid, false)
    elseif k == 'invisible' then
        SetEntityVisible(ped, not W.invisible, false)
        if not W.invisible then ResetEntityAlpha(ped) end
    elseif k == 'noRagdoll' and not W.noRagdoll then
        SetPedCanRagdoll(ped, true)
    elseif k == 'fastRun' then
        SetRunSprintMultiplierForPlayer(pid, W.fastRun and 1.49 or 1.0)
        SetSwimMultiplierForPlayer(pid, W.fastRun and 1.49 or 1.0)
    elseif k == 'noclip' then
        local ent = GetVehiclePedIsIn(ped, false) ~= 0 and GetVehiclePedIsIn(ped, false) or ped
        SetEntityCollision(ent, not W.noclip, not W.noclip)
        FreezeEntityPosition(ent, false)
        SetEntityInvincible(ent, W.noclip or W.god)
        if not W.noclip then SetEntityVisible(ped, not W.invisible, false) end
        Dev.setHints('noclip', W.noclip and NOCLIP_HINTS or nil)
    end
    ensureLoop()
    return state()
end

Dev.api['self.action'] = function(a)
    local ped = PlayerPedId()
    if a.action == 'heal' then
        SetEntityHealth(ped, GetEntityMaxHealth(ped))
        ClearPedBloodDamage(ped)
    elseif a.action == 'armour' then
        SetPedArmour(ped, 100)
    elseif a.action == 'revive' then
        local c = GetEntityCoords(ped)
        NetworkResurrectLocalPlayer(c.x, c.y, c.z, GetEntityHeading(ped), true, false)
        SetEntityHealth(PlayerPedId(), GetEntityMaxHealth(PlayerPedId()))
        ClearPedTasksImmediately(PlayerPedId())
    elseif a.action == 'suicide' then
        SetEntityHealth(ped, 0)
    elseif a.action == 'clean' then
        ClearPedBloodDamage(ped)
        ClearPedWetness(ped)
        ClearPedEnvDirt(ped)
        ResetPedVisibleDamage(ped)
    elseif a.action == 'weapon' then
        local w = joaat(a.value or 'WEAPON_PISTOL')
        if not IsWeaponValid(w) then error('Unknown weapon', 0) end
        GiveWeaponToPed(ped, w, 250, false, true)
    elseif a.action == 'removeWeapons' then
        RemoveAllPedWeapons(ped, true)
    elseif a.action == 'model' then
        local hash = Dev.loadModel(a.value)
        SetPlayerModel(PlayerId(), hash)
        SetPedDefaultComponentVariation(PlayerPedId())
        SetModelAsNoLongerNeeded(hash)
    end
    return true
end

AddEventHandler('onResourceStop', function(name)
    if name ~= GetCurrentResourceName() then return end
    if W.weather then ClearOverrideWeather() end
    if W.blackout then SetArtificialLightsState(false) end
    local ped = PlayerPedId()
    if W.noclip then SetEntityCollision(ped, true, true) end
    if W.god then SetEntityInvincible(ped, false) SetPlayerInvincible(PlayerId(), false) end
    if W.invisible then SetEntityVisible(ped, true, false) ResetEntityAlpha(ped) end
end)

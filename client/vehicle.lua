-- Vehicle tools: spawn, fix, mods, live info, a 0-100 timer and a live handling editor.

local V = { last = nil, perf = nil }

local HANDLING = {
    -- { field, type, group }
    { 'fMass', 'f', 'Body' }, { 'fInitialDragCoeff', 'f', 'Body' }, { 'fPercentSubmerged', 'f', 'Body' },
    { 'fDownforceModifier', 'f', 'Body' },
    { 'fDriveBiasFront', 'f', 'Engine' }, { 'nInitialDriveGears', 'i', 'Engine' }, { 'fInitialDriveForce', 'f', 'Engine' },
    { 'fDriveInertia', 'f', 'Engine' }, { 'fClutchChangeRateScaleUpShift', 'f', 'Engine' },
    { 'fClutchChangeRateScaleDownShift', 'f', 'Engine' }, { 'fInitialDriveMaxFlatVel', 'f', 'Engine' },
    { 'fBrakeForce', 'f', 'Brakes' }, { 'fBrakeBiasFront', 'f', 'Brakes' }, { 'fHandBrakeForce', 'f', 'Brakes' },
    { 'fSteeringLock', 'f', 'Steering' },
    { 'fTractionCurveMax', 'f', 'Traction' }, { 'fTractionCurveMin', 'f', 'Traction' },
    { 'fTractionCurveLateral', 'f', 'Traction' }, { 'fTractionSpringDeltaMax', 'f', 'Traction' },
    { 'fLowSpeedTractionLossMult', 'f', 'Traction' }, { 'fCamberStiffnesss', 'f', 'Traction' },
    { 'fTractionBiasFront', 'f', 'Traction' }, { 'fTractionLossMult', 'f', 'Traction' },
    { 'fSuspensionForce', 'f', 'Suspension' }, { 'fSuspensionCompDamp', 'f', 'Suspension' },
    { 'fSuspensionReboundDamp', 'f', 'Suspension' }, { 'fSuspensionUpperLimit', 'f', 'Suspension' },
    { 'fSuspensionLowerLimit', 'f', 'Suspension' }, { 'fSuspensionRaise', 'f', 'Suspension' },
    { 'fSuspensionBiasFront', 'f', 'Suspension' }, { 'fAntiRollBarForce', 'f', 'Suspension' },
    { 'fAntiRollBarBiasFront', 'f', 'Suspension' }, { 'fRollCentreHeightFront', 'f', 'Suspension' },
    { 'fRollCentreHeightRear', 'f', 'Suspension' },
    { 'fCollisionDamageMult', 'f', 'Damage' }, { 'fWeaponDamageMult', 'f', 'Damage' },
    { 'fDeformationDamageMult', 'f', 'Damage' }, { 'fEngineDamageMult', 'f', 'Damage' },
    { 'fPetrolTankVolume', 'f', 'Damage' }, { 'fOilVolume', 'f', 'Damage' },
}

local function myVeh(required)
    local ped = PlayerPedId()
    local veh = GetVehiclePedIsIn(ped, false)
    if veh == 0 then veh = GetVehiclePedIsIn(ped, true) end
    if veh == 0 or not DoesEntityExist(veh) then
        if required ~= false then error('Get in a vehicle first', 0) end
        return nil
    end
    return veh
end

function Dev.vehicleLive()
    local ped = PlayerPedId()
    local veh = GetVehiclePedIsIn(ped, false)
    if veh == 0 then return nil end
    local m = GetEntityModel(veh)
    local speed = GetEntitySpeed(veh) * 3.6
    -- 0-100 / 0-200 timer
    local p = V.perf
    if p and p.armed then
        if speed > 1.0 and not p.start then p.start = GetGameTimer() end
        if p.start then
            local t = (GetGameTimer() - p.start) / 1000
            if speed >= 100 and not p.t100 then p.t100 = t end
            if speed >= 200 and not p.t200 then p.t200 = t end
            p.top = math.max(p.top or 0, speed)
        end
    end
    return {
        display = GetDisplayNameFromVehicleModel(m),
        label = GetLabelText(GetDisplayNameFromVehicleModel(m)),
        model = m & 0xFFFFFFFF,
        plate = GetVehicleNumberPlateText(veh),
        class = GetVehicleClass(veh),
        speed = speed,
        rpm = GetVehicleCurrentRpm(veh),
        gear = GetVehicleCurrentGear(veh),
        engine = GetVehicleEngineHealth(veh),
        body = GetVehicleBodyHealth(veh),
        tank = GetVehiclePetrolTankHealth(veh),
        fuel = GetVehicleFuelLevel(veh),
        dirt = GetVehicleDirtLevel(veh),
        netId = NetworkGetEntityIsNetworked(veh) and NetworkGetNetworkIdFromEntity(veh) or nil,
        perf = p and { t100 = p.t100, t200 = p.t200, top = p.top, armed = p.armed, running = p.start ~= nil } or nil,
    }
end

Dev.api['veh.spawn'] = function(a)
    local model = (a.model or ''):gsub('%s+', '')
    if model == '' then error('Type a vehicle model', 0) end
    local hash = joaat(model)
    if not IsModelInCdimage(hash) or not IsModelAVehicle(hash) then error(('"%s" is not a vehicle'):format(model), 0) end
    Dev.loadModel(hash)
    local ped = PlayerPedId()
    if a.replace and V.last and DoesEntityExist(V.last) then
        SetEntityAsMissionEntity(V.last, true, true)
        DeleteEntity(V.last)
    end
    local old = GetVehiclePedIsIn(ped, false)
    local c = GetEntityCoords(ped)
    local h = GetEntityHeading(ped)
    if old ~= 0 and a.replace then
        SetEntityAsMissionEntity(old, true, true)
        DeleteEntity(old)
    end
    local pos = a.warp and c or GetOffsetFromEntityInWorldCoords(ped, 0.0, 5.0, 0.0)
    local veh = CreateVehicle(hash, pos.x, pos.y, pos.z, h, true, false)
    SetModelAsNoLongerNeeded(hash)
    SetVehicleOnGroundProperly(veh)
    SetVehicleNumberPlateText(veh, (a.plate and a.plate ~= '') and a.plate or 'KD DEV')
    SetVehicleDirtLevel(veh, 0.0)
    SetVehicleFuelLevel(veh, 100.0)
    SetVehicleEngineOn(veh, true, true, false)
    pcall(function() Entity(veh).state:set('fuel', 100.0, true) end)
    if a.warp then SetPedIntoVehicle(ped, veh, -1) end
    if a.maxed then Dev.api['veh.maxMods']() end
    V.last = veh
    local recent = Dev.load('recentVehicles', {})
    for i = #recent, 1, -1 do if recent[i] == model then table.remove(recent, i) end end
    table.insert(recent, 1, model)
    while #recent > 12 do table.remove(recent) end
    Dev.save('recentVehicles', recent)
    return recent
end

Dev.api['veh.recent'] = function() return Dev.load('recentVehicles', {}) end

Dev.api['veh.action'] = function(a)
    local veh = myVeh()
    Dev.control(veh)
    local act = a.action
    if act == 'fix' then
        SetVehicleFixed(veh)
        SetVehicleDeformationFixed(veh)
        SetVehicleEngineHealth(veh, 1000.0)
        SetVehicleBodyHealth(veh, 1000.0)
        SetVehiclePetrolTankHealth(veh, 1000.0)
        SetVehicleUndriveable(veh, false)
    elseif act == 'clean' then
        SetVehicleDirtLevel(veh, 0.0)
        WashDecalsFromVehicle(veh, 1.0)
    elseif act == 'flip' then
        local r = GetEntityRotation(veh, 2)
        SetEntityRotation(veh, 0.0, 0.0, r.z, 2, true)
        SetVehicleOnGroundProperly(veh)
    elseif act == 'fuel' then
        SetVehicleFuelLevel(veh, 100.0)
        pcall(function() Entity(veh).state:set('fuel', 100.0, true) end)
    elseif act == 'delete' then
        SetEntityAsMissionEntity(veh, true, true)
        DeleteEntity(veh)
    elseif act == 'engine' then
        SetVehicleEngineOn(veh, not GetIsVehicleEngineRunning(veh), true, true)
    elseif act == 'doors' then
        local open = GetVehicleDoorAngleRatio(veh, 0) < 0.1
        for d = 0, 5 do
            if open then SetVehicleDoorOpen(veh, d, false, false) else SetVehicleDoorShut(veh, d, false) end
        end
    elseif act == 'plate' then
        SetVehicleNumberPlateText(veh, (a.value or 'KD DEV'):sub(1, 8))
    elseif act == 'color' then
        local c = a.value or { r = 255, g = 106, b = 61 }
        SetVehicleCustomPrimaryColour(veh, c.r, c.g, c.b)
        SetVehicleCustomSecondaryColour(veh, c.r, c.g, c.b)
    elseif act == 'livery' then
        local n = GetVehicleLiveryCount(veh)
        if n > 0 then SetVehicleLivery(veh, (GetVehicleLivery(veh) + 1) % n) end
        return { livery = GetVehicleLivery(veh), count = n }
    elseif act == 'extras' then
        for i = 0, 20 do
            if DoesExtraExist(veh, i) then SetVehicleExtra(veh, i, IsVehicleExtraTurnedOn(veh, i)) end
        end
    end
    return true
end

Dev.api['veh.maxMods'] = function()
    local veh = myVeh()
    SetVehicleModKit(veh, 0)
    for i = 0, 49 do
        local n = GetNumVehicleMods(veh, i)
        if n > 0 then SetVehicleMod(veh, i, n - 1, false) end
    end
    ToggleVehicleMod(veh, 18, true) -- turbo
    ToggleVehicleMod(veh, 22, true) -- xenon
    SetVehicleWindowTint(veh, 1)
    return true
end

Dev.api['veh.perf'] = function(a)
    if a.reset or not V.perf then V.perf = { armed = true } end
    if a.stop then V.perf = nil end
    return true
end

Dev.api['veh.copy'] = function(a)
    local veh = myVeh()
    local c, h = GetEntityCoords(veh), GetEntityHeading(veh)
    local display = GetDisplayNameFromVehicleModel(GetEntityModel(veh)):lower()
    if a.what == 'spawn' then
        Dev.copy(('local veh = CreateVehicle(joaat(\'%s\'), %s, %s, %s, %s, true, false)'):format(
            display, Dev.f(c.x), Dev.f(c.y), Dev.f(c.z), Dev.f(h)), 'Vehicle spawn code')
    elseif a.what == 'model' then
        Dev.copy(display, 'Vehicle model')
    else
        Dev.copy(Dev.fmtCoords('vec4', c.x, c.y, c.z, h), 'Vehicle coords')
    end
end

---------------------------------------------------------------------------
-- Handling editor (live, values are the in-memory ones)
---------------------------------------------------------------------------
Dev.api['handling.get'] = function()
    local veh = myVeh()
    local out = {}
    for _, f in ipairs(HANDLING) do
        local ok, v = pcall(function()
            if f[2] == 'i' then return GetVehicleHandlingInt(veh, 'CHandlingData', f[1]) end
            return GetVehicleHandlingFloat(veh, 'CHandlingData', f[1])
        end)
        out[#out + 1] = { field = f[1], type = f[2], group = f[3], value = ok and v or nil }
    end
    return { fields = out, display = GetDisplayNameFromVehicleModel(GetEntityModel(veh)) }
end

Dev.api['handling.set'] = function(a)
    local veh = myVeh()
    local v = tonumber(a.value)
    if not v then error('Not a number', 0) end
    if a.type == 'i' then
        SetVehicleHandlingInt(veh, 'CHandlingData', a.field, math.floor(v))
    else
        SetVehicleHandlingFloat(veh, 'CHandlingData', a.field, v + 0.0)
    end
    return true
end

Dev.api['handling.copy'] = function(a)
    local veh = myVeh()
    local lines = { '-- live handling values (in-memory units)', 'local veh = GetVehiclePedIsIn(PlayerPedId(), false)' }
    for _, f in ipairs(HANDLING) do
        if not a.only or a.only[f[1]] then
            if f[2] == 'i' then
                lines[#lines + 1] = ("SetVehicleHandlingInt(veh, 'CHandlingData', '%s', %d)"):format(f[1], GetVehicleHandlingInt(veh, 'CHandlingData', f[1]))
            else
                lines[#lines + 1] = ("SetVehicleHandlingFloat(veh, 'CHandlingData', '%s', %s)"):format(f[1], Dev.f(GetVehicleHandlingFloat(veh, 'CHandlingData', f[1]), 6))
            end
        end
    end
    Dev.copy(table.concat(lines, '\n'), 'Handling (Lua)')
end

-- Animation tester (anims, scenarios, walk styles, scrubbing) and a prop-attach
-- tool with live offsets that outputs ready-to-paste AttachEntityToEntity code.

local Anim = { testPed = nil, last = nil, prop = nil, propCfg = nil, paused = false }

local function target(which)
    if which == 'ped' then
        if not Anim.testPed or not DoesEntityExist(Anim.testPed) then error('Spawn a test ped first', 0) end
        return Anim.testPed
    end
    return PlayerPedId()
end

Dev.api['anim.play'] = function(a)
    local dict, name = (a.dict or ''):gsub('%s', ''), (a.name or ''):gsub('%s', '')
    if dict == '' or name == '' then error('Dict and name are both needed', 0) end
    Dev.loadDict(dict)
    local ped = target(a.target)
    local flag = math.floor(tonumber(a.flag) or 0)
    TaskPlayAnim(ped, dict, name, (tonumber(a.blendIn) or 8.0) + 0.0, (tonumber(a.blendOut) or -8.0) + 0.0,
        math.floor(tonumber(a.duration) or -1), flag, 0.0, false, false, false)
    Wait(50)
    if a.rate and tonumber(a.rate) ~= 1 then SetEntityAnimSpeed(ped, dict, name, tonumber(a.rate) + 0.0) end
    Anim.last = { dict = dict, name = name, ped = ped, flag = flag }
    Anim.paused = false
    local length = GetAnimDuration(dict, name)
    RemoveAnimDict(dict)
    return { length = length }
end

Dev.api['anim.stop'] = function(a)
    local ped = target(a.target)
    ClearPedTasks(ped)
    if a.hard then ClearPedTasksImmediately(ped) end
    Anim.paused = false
end

Dev.api['anim.time'] = function()
    local l = Anim.last
    if not l or not DoesEntityExist(l.ped) or not IsEntityPlayingAnim(l.ped, l.dict, l.name, 3) then
        return { playing = false }
    end
    return {
        playing = true, paused = Anim.paused,
        time = GetEntityAnimCurrentTime(l.ped, l.dict, l.name),
        length = GetEntityAnimTotalTime(l.ped, l.dict, l.name) / 1000.0,
    }
end

Dev.api['anim.scrub'] = function(a)
    local l = Anim.last
    if not l or not IsEntityPlayingAnim(l.ped, l.dict, l.name, 3) then error('No animation playing', 0) end
    if a.pause ~= nil then
        Anim.paused = a.pause
        SetEntityAnimSpeed(l.ped, l.dict, l.name, a.pause and 0.0 or 1.0)
    end
    if a.time then SetEntityAnimCurrentTime(l.ped, l.dict, l.name, math.max(0.0, math.min(0.999, tonumber(a.time) + 0.0))) end
end

Dev.api['anim.copy'] = function(a)
    local dict, name = a.dict, a.name
    local s = ([[RequestAnimDict('%s')
while not HasAnimDictLoaded('%s') do Wait(0) end
TaskPlayAnim(ped, '%s', '%s', %s, %s, %d, %d, 0.0, false, false, false)
RemoveAnimDict('%s')]]):format(dict, dict, dict, name, Dev.f(tonumber(a.blendIn) or 8.0, 1),
        Dev.f(tonumber(a.blendOut) or -8.0, 1), math.floor(tonumber(a.duration) or -1), math.floor(tonumber(a.flag) or 0), dict)
    if a.style == 'ox' then
        s = ("lib.requestAnimDict('%s')\nTaskPlayAnim(cache.ped, '%s', '%s', %s, %s, %d, %d, 0.0, false, false, false)"):format(
            dict, dict, name, Dev.f(tonumber(a.blendIn) or 8.0, 1), Dev.f(tonumber(a.blendOut) or -8.0, 1),
            math.floor(tonumber(a.duration) or -1), math.floor(tonumber(a.flag) or 0))
    elseif a.style == 'progress' then
        s = ("lib.progressBar({\n    duration = 5000,\n    label = 'Working...',\n    useWhileDead = false,\n    canCancel = true,\n    disable = { move = true, car = true, combat = true },\n    anim = { dict = '%s', clip = '%s', flag = %d },\n})"):format(
            dict, name, math.floor(tonumber(a.flag) or 49))
    end
    Dev.copy(s, 'Animation code')
end

Dev.api['anim.scenario'] = function(a)
    local ped = target(a.target)
    ClearPedTasks(ped)
    TaskStartScenarioInPlace(ped, a.name, 0, true)
end

Dev.api['anim.walk'] = function(a)
    local ped = target(a.target)
    if not a.name or a.name == '' then
        ResetPedMovementClipset(ped, 0.25)
        return
    end
    RequestAnimSet(a.name)
    local t = GetGameTimer() + 4000
    while not HasAnimSetLoaded(a.name) do
        if GetGameTimer() > t then error('Walk style did not load', 0) end
        Wait(0)
    end
    SetPedMovementClipset(ped, a.name, 0.25)
    RemoveAnimSet(a.name)
end

Dev.api['anim.testPed'] = function(a)
    if Anim.testPed and DoesEntityExist(Anim.testPed) then DeleteEntity(Anim.testPed) end
    Anim.testPed = nil
    if a.remove then return false end
    local hash = Dev.loadModel(a.model ~= '' and a.model or 'mp_m_freemode_01')
    local me = PlayerPedId()
    local p = GetOffsetFromEntityInWorldCoords(me, 0.0, 2.0, -1.0)
    local ped = CreatePed(4, hash, p.x, p.y, p.z, (GetEntityHeading(me) + 180.0) % 360.0, false, true)
    SetModelAsNoLongerNeeded(hash)
    SetPedDefaultComponentVariation(ped)
    SetBlockingOfNonTemporaryEvents(ped, true)
    SetEntityInvincible(ped, true)
    SetPedCanRagdoll(ped, false)
    FreezeEntityPosition(ped, true)
    Anim.testPed = ped
    return true
end

---------------------------------------------------------------------------
-- Prop attach tester
---------------------------------------------------------------------------
local function attach()
    local c = Anim.propCfg
    local ped = target(c.target)
    AttachEntityToEntity(Anim.prop, ped, GetPedBoneIndex(ped, c.bone), c.x, c.y, c.z, c.rx, c.ry, c.rz,
        true, true, false, true, 1, true)
end

Dev.api['prop.attach'] = function(a)
    if Anim.prop and DoesEntityExist(Anim.prop) then DeleteEntity(Anim.prop) end
    local hash = Dev.loadModel(a.model)
    local ped = target(a.target)
    local c = GetEntityCoords(ped)
    Anim.prop = CreateObject(hash, c.x, c.y, c.z + 0.2, false, false, false)
    SetEntityCollision(Anim.prop, false, false)
    SetModelAsNoLongerNeeded(hash)
    Anim.propCfg = {
        model = a.model, target = a.target, bone = math.floor(tonumber(a.bone) or 57005),
        x = (tonumber(a.x) or 0) + 0.0, y = (tonumber(a.y) or 0) + 0.0, z = (tonumber(a.z) or 0) + 0.0,
        rx = (tonumber(a.rx) or 0) + 0.0, ry = (tonumber(a.ry) or 0) + 0.0, rz = (tonumber(a.rz) or 0) + 0.0,
    }
    attach()
    return true
end

Dev.api['prop.update'] = function(a)
    if not Anim.prop or not DoesEntityExist(Anim.prop) then return false end
    local c = Anim.propCfg
    for _, k in ipairs({ 'x', 'y', 'z', 'rx', 'ry', 'rz' }) do
        if a[k] ~= nil then c[k] = (tonumber(a[k]) or 0) + 0.0 end
    end
    if a.bone then c.bone = math.floor(tonumber(a.bone) or c.bone) end
    attach()
    return true
end

Dev.api['prop.remove'] = function()
    if Anim.prop and DoesEntityExist(Anim.prop) then DeleteEntity(Anim.prop) end
    Anim.prop = nil
end

Dev.api['prop.copy'] = function(a)
    local c = Anim.propCfg
    if not c then error('Attach a prop first', 0) end
    local F = function(n) return Dev.f(n, 3) end
    local s
    if a.style == 'ox' then
        s = ("prop = { model = `%s`, bone = %d, pos = vec3(%s, %s, %s), rot = vec3(%s, %s, %s) },"):format(
            c.model, c.bone, F(c.x), F(c.y), F(c.z), F(c.rx), F(c.ry), F(c.rz))
    elseif a.style == 'rpemotes' then
        s = ("AnimationOptions = {\n    Prop = '%s',\n    PropBone = %d,\n    PropPlacement = { %s, %s, %s, %s, %s, %s },\n    EmoteLoop = true,\n    EmoteMoving = true,\n},"):format(
            c.model, c.bone, F(c.x), F(c.y), F(c.z), F(c.rx), F(c.ry), F(c.rz))
    else
        s = ([[local model = joaat('%s')
RequestModel(model)
while not HasModelLoaded(model) do Wait(0) end
local coords = GetEntityCoords(ped)
local prop = CreateObject(model, coords.x, coords.y, coords.z + 0.2, true, true, false)
AttachEntityToEntity(prop, ped, GetPedBoneIndex(ped, %d), %s, %s, %s, %s, %s, %s, true, true, false, true, 1, true)
SetModelAsNoLongerNeeded(model)]]):format(c.model, c.bone, F(c.x), F(c.y), F(c.z), F(c.rx), F(c.ry), F(c.rz))
    end
    Dev.copy(s, 'Prop attach code')
end

AddEventHandler('onResourceStop', function(name)
    if name ~= GetCurrentResourceName() then return end
    if Anim.prop and DoesEntityExist(Anim.prop) then DeleteEntity(Anim.prop) end
    if Anim.testPed and DoesEntityExist(Anim.testPed) then DeleteEntity(Anim.testPed) end
end)

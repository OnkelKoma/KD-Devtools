-- KD-DevTools server side: permission check, resource control and a few helpers
-- the client can't do on its own.

local function allowed(src)
    return Config.AllowEveryone or IsPlayerAceAllowed(src, Config.Ace)
end

local handlers = {}

handlers.perm = function(src)
    return allowed(src)
end

handlers.resources = function()
    local list = {}
    for i = 0, GetNumResources() - 1 do
        local name = GetResourceByFindIndex(i)
        if name then
            list[#list + 1] = {
                name    = name,
                state   = GetResourceState(name),
                version = GetResourceMetadata(name, 'version', 0),
                author  = GetResourceMetadata(name, 'author', 0),
                desc    = GetResourceMetadata(name, 'description', 0),
            }
        end
    end
    table.sort(list, function(a, b) return a.name:lower() < b.name:lower() end)
    return list
end

local function resourceExists(name)
    if type(name) ~= 'string' or not name:match('^[%w%-%_%.%[%]]+$') then return false end
    return GetResourceState(name) ~= 'missing'
end

handlers.resourceAction = function(src, name, action)
    if not Config.ResourceControl then error('Resource control is turned off in config.lua') end
    if not resourceExists(name) then error('Unknown resource: ' .. tostring(name)) end
    local who = GetPlayerName(src) or ('id ' .. src)
    print(('[kd_devtools] %s -> %s %s'):format(who, action, name))
    if action == 'start' then
        ExecuteCommand('start ' .. name)
    elseif action == 'stop' then
        if name == GetCurrentResourceName() then error('Stop kd_devtools from the server console') end
        ExecuteCommand('stop ' .. name)
    elseif action == 'restart' then
        -- ensure = restart when running, start when stopped
        ExecuteCommand('ensure ' .. name)
    else
        error('Unknown action')
    end
    return true
end

handlers.deleteNet = function(_, netId)
    local ent = NetworkGetEntityFromNetworkId(tonumber(netId) or 0)
    if ent ~= 0 and DoesEntityExist(ent) then
        if IsPedAPlayer(ent) then error('That is a player') end
        DeleteEntity(ent)
        return true
    end
    return false
end

handlers.serverInfo = function()
    return {
        players   = #GetPlayers(),
        maxPlayers = GetConvarInt('sv_maxclients', 48),
        hostname  = GetConvar('sv_projectName', GetConvar('sv_hostname', '')),
        gameBuild = GetConvar('sv_enforceGameBuild', 'default'),
        onesync   = GetConvar('onesync', 'off'),
        uptime    = math.floor(GetGameTimer() / 1000),
        resources = GetNumResources(),
    }
end

RegisterNetEvent('kd_devtools:call', function(id, name, ...)
    local src = source
    local h = handlers[name]
    if not h then
        return TriggerClientEvent('kd_devtools:reply', src, id, false, 'Unknown server call: ' .. tostring(name))
    end
    if name ~= 'perm' and not allowed(src) then
        return TriggerClientEvent('kd_devtools:reply', src, id, false, 'No permission (' .. Config.Ace .. ')')
    end
    local ok, res = pcall(h, src, ...)
    TriggerClientEvent('kd_devtools:reply', src, id, ok, ok and res or tostring(res):gsub('^.-:%d+: ', ''))
end)

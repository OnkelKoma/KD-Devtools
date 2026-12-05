fx_version 'cerulean'
game 'gta5'
lua54 'yes'

name 'kd_devtools'
author 'Koma Development · komadev.dk'
description 'KD-DevTools: freecam, entity inspector, prop placer, zone builder, animation and prop-attach tester, handling editor, Lua console and more.'
version '1.0.0'
repository 'https://github.com/OnkelKoma/KD-DevTools'

shared_script 'config.lua'

client_scripts {
    'client/main.lua',
    'client/freecam.lua',
    'client/position.lua',
    'client/inspector.lua',
    'client/placer.lua',
    'client/zones.lua',
    'client/anim.lua',
    'client/fx.lua',
    'client/vehicle.lua',
    'client/world.lua',
    'client/overlays.lua',
    'client/console.lua',
}

server_script 'server/main.lua'

ui_page 'web/index.html'

files {
    'web/index.html',
    'web/tw.css',
    'web/app.js',
    'web/data.js',
}

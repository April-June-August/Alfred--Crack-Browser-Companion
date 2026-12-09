#!/usr/bin/env osascript -l JavaScript

ObjC.import('Foundation');
function run(argv) {
    if(argv[0]==='error') return;
    if(argv[0]!=='space' && argv[0]!=='tab' && argv[0]!=='folder') throw Error('Stale result format. Search again.');
    var app=Application('/Applications/Crack.app');
    if(!app.running() || app.windows.id().indexOf(argv[1])<0) throw Error('The Crack window is closed. Search again.');
    var w=app.windows.byId(argv[1]),isSpace=argv[0]==='space',isFolder=argv[0]==='folder';
    // A folder is addressed through its Space: ['folder', window, space, folder].
    var itemID=isFolder?argv[3]:argv[2];
    var target=isSpace?w.spaces.byId(argv[2]):isFolder?w.spaces.byId(argv[2]).folders.byId(argv[3]):w.tabs.byId(argv[2]);
    // Resolve the stable ID before activation or closing. Never use a cached position.
    try {if(target.id()!==itemID) throw Error('Missing item');}
    catch(e) {throw Error('The Crack item is no longer available. Search again.');}
    var close=$.NSProcessInfo.processInfo.environment.objectForKey('close_tab');
    if(!isSpace && !isFolder && close && close.js==='1') {target.close();return;}
    app.activate();
    w.index=1;
    // Focusing a folder switches to its Space, expands the folders around it,
    // scrolls the sidebar to it and shakes its row.
    if(isSpace || isFolder) target.focus(); else target.select();
}

#!/usr/bin/env osascript -l JavaScript

ObjC.import('Foundation');
function env(name, fallback) {
    var value = $.NSProcessInfo.processInfo.environment.objectForKey(name);
    var text = ObjC.unwrap(value);
    return typeof text === 'string' ? text : fallback;
}
function settings() {
    return {top:env('includeTopTabs','1')==='1', pinned:env('includePinnedTabs','1')==='1',
        unpinned:env('includeUnpinnedTabs','1')==='1', spaces:env('includeSpaces','1')==='1',
        folders:env('includeFolders','1')==='1'};
}
function snapshot(app) {
    return app.windows().map(function(w) {
        var spaces=w.spaces.id(), active='';
        if(spaces.length) active=w.activeSpace.id();
        return {id:w.id(), active:active, spaces:spaces};
    });
}
function cacheKey(state, config) {
    return JSON.stringify({version:4,windows:state.slice().sort((a,b)=>a.id.localeCompare(b.id)),config:config});
}
function cachePath() { return env('alfred_workflow_cache',ObjC.unwrap($.NSTemporaryDirectory())+'CrackBrowserCompanion')+'/static_tabs.cache'; }
function collect(app,state,cfg,spacesOnly) {
    var data=[],folderScripting=true;
    state.forEach(function(context) {
        var w=app.windows.byId(context.id);
        var names=w.spaces.title();
        if(!spacesOnly && (cfg.top || (!context.spaces.length && cfg.unpinned))) addTabs(w.tabs,'','',true);
        context.spaces.forEach(function(sid,i) {
            var title=names[i]||'Untitled Space';
            if(cfg.spaces) data.push({type:'space',id:sid,window:context.id,space:sid,spaceTitle:title,title:title,url:''});
            if(spacesOnly) return;
            if(cfg.folders) addFolders(w.spaces.byId(sid),sid,title);
            var tabs=w.spaces.byId(sid).tabs;
            addTabs(tabs,sid,title,false);
        });
        // `folders of space` lists every folder of the Space, nested ones included,
        // in sidebar order; `path` is [Space, containing folders…, folder].
        function addFolders(space,sid,title) {
            if(!folderScripting) return;
            var ids,paths;
            // A Crack build without folder scripting: list everything else.
            try {
                var folders=space.folders;ids=folders.id();paths=folders.path();
                if(!Array.isArray(ids) || !Array.isArray(paths)) throw Error('No folder list');
            } catch(e) {folderScripting=false;return;}
            ids.forEach(function(id,i) {
                var path=paths[i]||[];
                data.push({type:'folder',id:id,window:context.id,space:sid,spaceTitle:title,
                    title:path.length?path[path.length-1]:'Untitled Folder',path:path,url:''});
            });
        }
        function addTabs(tabs,sid,title,windowTabs) {
            var ids=tabs.id(),titles=tabs.title(),urls=tabs.url(),locations=tabs.location();
            ids.forEach(function(id,i) {
                var kind=locations[i];
                if(windowTabs && context.spaces.length && kind!=='topApp') return;
                if(!((kind==='topApp'&&cfg.top)||(kind==='pinned'&&cfg.pinned)||(kind==='unpinned'&&cfg.unpinned))) return;
                data.push({type:kind,id:id,window:context.id,space:sid,spaceTitle:title,title:titles[i]||urls[i]||'Untitled Tab',url:urls[i]||''});
            });
        }
    });
    return data;
}
function writeCache(key,data) {
    var path=cachePath(),dir=path.slice(0,path.lastIndexOf('/'));
    $.NSFileManager.defaultManager.createDirectoryAtPathWithIntermediateDirectoriesAttributesError(dir,true,$(),null);
    var content=JSON.stringify({key:key,time:Date.now(),data:data});
    $.NSString.stringWithString(content).writeToFileAtomicallyEncodingError(path,true,$.NSUTF8StringEncoding,null);
}
function readCache(key) {
    try {
        var text=$.NSString.stringWithContentsOfFileEncodingError(cachePath(),$.NSUTF8StringEncoding,null);
        var c=JSON.parse(ObjC.unwrap(text));
        var life=Number(env('cache_life','10'))*60000;
        if(c.key===key && Array.isArray(c.data) && Date.now()>=c.time && Date.now()-c.time<=life) return c.data;
    } catch(e) {}
    return null;
}

function run() {var app=Application('/Applications/Crack.app');if(!app.running()) return;var cfg=settings(),state=snapshot(app);writeCache(cacheKey(state,cfg),collect(app,state,cfg,false));}

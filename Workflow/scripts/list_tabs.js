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

function run(args) {
    try {
        var app=Application('/Applications/Crack.app');
        if(!app.running()) {
            app.launch();
            for(var attempt=0;attempt<50 && !app.windows.length;attempt++) delay(0.1);
        }
        var query=normalize(args[0]||''),cfg=settings(),state=snapshot(app);
        var useCache=env('use_cache','0')==='1',key=cacheKey(state,cfg),data;
        if(!query.trim()) data=collect(app,state,cfg,true);
        else {
            data=useCache?readCache(key):null;
            if(!data) {data=collect(app,state,cfg,false);if(useCache) writeCache(key,data);}
        }
        var tokenized=env('search_method','substring')==='tokenized';
        var items=data.filter(function(x) {
            var fields=[x.title,x.url,x.spaceTitle].concat(x.path||[]).map(normalize);
            var tokens=tokenized?query.split(/\s+/):[query];
            return tokens.every(t=>fields.some(f=>f.includes(t)));
        }).map(function(x) {
            var context=state.filter(s=>s.id===x.window)[0];
            var match=!!x.space && x.space===context.active;
            var isSpace=x.type==='space',isFolder=x.type==='folder',isTab=!isSpace&&!isFolder;
            var kind={space:'Space',topApp:'Favorite',folder:'Folder',pinned:'Pinned Tab',unpinned:'Unpinned Tab'}[x.type];
            var windowLabel=state.length>1?' · Window '+(state.indexOf(context)+1):'';
            // A folder's subtitle is its path: Space → containing folders → folder.
            var subtitle=isFolder?x.path.join(' → ')+windowLabel:kind+windowLabel;
            if(isTab && x.spaceTitle) subtitle+=' in ‘'+x.spaceTitle+'’';
            if(isTab) subtitle+=': '+x.url;
            var mods={cmd:{arg:args[0]||'',subtitle:useCache?'Flush cache':'Cache disabled',valid:useCache,icon:{path:'./script-filter-item-icons/reloadCache.png'}},
                alt:{subtitle:isSpace?'You cannot close a Space':isFolder?'You cannot close a folder':'Close tab',valid:isTab}};
            if(isTab) {mods.ctrl={arg:x.url,subtitle:'Copy URL'};mods.shift={arg:x.title,subtitle:'Copy title'};}
            else {mods.ctrl={valid:false};mods.shift={valid:false};}
            return {title:(match?'⭕️ ':'')+x.title,subtitle:subtitle,
                arg:isSpace?['space',x.window,x.id]:isFolder?['folder',x.window,x.space,x.id]:['tab',x.window,x.id],
                icon:{path:'./script-filter-item-icons/'+{space:'iconSpace.png',topApp:'iconTabTop.png',folder:'iconFolder.png',pinned:'iconTabPinned.png',unpinned:'iconTabUnpinned.png'}[x.type]},
                mods:mods,_space:isSpace,_match:match,_title:x.title,_rank:{topApp:0,folder:1,pinned:2,unpinned:3}[x.type]};
        });
        // Ignore displayOrder: preserve the original as_they_appear prioritization.
        // Stable partitions retain natural order inside each priority group.
        var spaceItems=items.filter(x=>x._space);
        var tabItems=items.filter(x=>!x._space);
        // Inside each tab-like group: Favorite → Folder → Pinned → Unpinned, across
        // Spaces and windows. The sort is stable, so one category keeps sidebar order.
        function byCategory(list) {return list.slice().sort((a,b)=>a._rank-b._rank);}
        items=spaceItems.filter(x=>x._match).concat(
            spaceItems.filter(x=>!x._match),
            byCategory(tabItems.filter(x=>x._match)),
            byCategory(tabItems.filter(x=>!x._match)));
        items.forEach(function(x){delete x._space;delete x._match;delete x._title;delete x._rank;});
        if(!items.length) items=[{title:'No tabs, folders or Spaces found',subtitle:query?'Try another query or refresh the cache.':'Enable Include Spaces to show Spaces for an empty query.',arg:['error'],valid:false,
            mods:{cmd:{arg:args[0]||'',subtitle:'Flush cache',valid:useCache}}}];
        return JSON.stringify({items:items});
    } catch(e) {return JSON.stringify({items:[{title:'Could not read Crack',subtitle:String(e),valid:false}]});}
}
function normalize(s) {return String(s).replace(/\u309B/g,'\u3099').replace(/\u309C/g,'\u309A').normalize('NFC').toLowerCase();}

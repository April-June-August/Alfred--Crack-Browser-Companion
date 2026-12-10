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
// Each Apple Event costs a fixed round trip, so read one property of every
// window (and every Space) per event instead of walking windows one by one.
function snapshot(app) {
    var W=app.windows,ids=W.id(),spaces=W.spaces.id(),active;
    try {active=W.activeSpace.id();} catch(e) {active=null;}
    return ids.map(function(id,i) {
        var s=spaces[i]||[],a='';
        if(s.length) a=active?active[i]:app.windows.byId(id).activeSpace.id();
        return {id:id, active:a||'', spaces:s};
    });
}
function cacheKey(state, config) {
    return JSON.stringify({version:4,windows:state.slice().sort((a,b)=>a.id.localeCompare(b.id)),config:config});
}
function cachePath() { return env('alfred_workflow_cache',ObjC.unwrap($.NSTemporaryDirectory())+'CrackBrowserCompanion')+'/static_tabs.cache'; }
function collect(app,state,cfg,spacesOnly) {
    var data=[],W=app.windows,names=W.spaces.title();
    var tabs,folders,favorites;
    if(!spacesOnly) {
        // [window][Space][tab]: one event per property for every Space.
        var t=W.spaces.tabs;
        tabs={ids:t.id(),titles:t.title(),urls:t.url(),locations:t.location()};
        // `folders of space` lists every folder of the Space, nested ones included,
        // in sidebar order; `path` is [Space, containing folders…, folder].
        // A Crack build without folder scripting: list everything else.
        if(cfg.folders) try {
            var f=W.spaces.folders;folders={ids:f.id(),paths:f.path()};
            if(!Array.isArray(folders.ids) || !Array.isArray(folders.paths)) throw Error('No folder list');
        } catch(e) {folders=null;}
        // A window's own tabs repeat every Space's tabs; only its Favorites are new.
        if(cfg.top) {
            var fav=W.tabs.whose({location:'topApp'});
            favorites={ids:fav.id(),titles:fav.title(),urls:fav.url()};
        }
    }
    state.forEach(function(context,wi) {
        if(!spacesOnly) {
            if(context.spaces.length) {
                if(cfg.top) addTabs(favorites.ids[wi],favorites.titles[wi],favorites.urls[wi],null,'','');
            } else if(cfg.top || cfg.unpinned) {
                // A window without Spaces (Little Crack) lists its tabs directly.
                var wt=app.windows.byId(context.id).tabs;
                addTabs(wt.id(),wt.title(),wt.url(),wt.location(),'','');
            }
        }
        context.spaces.forEach(function(sid,si) {
            var title=names[wi][si]||'Untitled Space';
            if(cfg.spaces) data.push({type:'space',id:sid,window:context.id,space:sid,spaceTitle:title,title:title,url:''});
            if(spacesOnly) return;
            if(folders) folders.ids[wi][si].forEach(function(id,i) {
                var path=folders.paths[wi][si][i]||[];
                data.push({type:'folder',id:id,window:context.id,space:sid,spaceTitle:title,
                    title:path.length?path[path.length-1]:'Untitled Folder',path:path,url:''});
            });
            addTabs(tabs.ids[wi][si],tabs.titles[wi][si],tabs.urls[wi][si],tabs.locations[wi][si],sid,title);
        });
        // `locations` is null for Favorites, which were filtered by Crack.
        function addTabs(ids,titles,urls,locations,sid,title) {
            ids.forEach(function(id,i) {
                var kind=locations?locations[i]:'topApp';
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

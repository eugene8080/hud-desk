// Real SDK/rendering, isolated fake sessions/audio: never submit agent input.
import { createServer } from '../app/node_modules/vite/dist/node/index.js';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, resolve } from 'node:path';
import { createBeeper, readBeeperConfig } from '../bridge/beeper.mjs';
import { createBeeperFixture } from './beeper-fixture.mjs';

const beeperFixture = createBeeperFixture();
const beeper = createBeeper(readBeeperConfig({}), {
  clientOptions: { transport: beeperFixture.transport, readToken: async () => 'fixture-token' },
});

const port = Number(process.env.ORCA_GLASS_SIM_PORT || 8791);
const appRoot = process.env.ORCA_GLASS_SIM_APP_ROOT ? resolve(process.env.ORCA_GLASS_SIM_APP_ROOT)
  : fileURLToPath(new URL('../app/', import.meta.url));
const moduleDelay = Number(process.env.ORCA_GLASS_SIM_MODULE_DELAY || 0);
// ORCA_GLASS_SIM_TIMING=1 (2026-11-30, list fonts): log when each glasses event reaches the page and
// when each native call returns, both in performance.now() ms, for swipe-to-accepted timings
// (scripts/check-list-fonts-simulator.mjs).
const timingLog = process.env.ORCA_GLASS_SIM_TIMING === '1';
const wakeScenario = process.env.ORCA_GLASS_SIM_SCENARIO === 'wake-word';
const hunt = process.env.ORCA_GLASS_SIM_HUNT === '1';
// ORCA_GLASS_SIM_AI=1 (2026-12-18, ask-ai): AI Chat through the bridge's own routes (bridge/ai-chat.mjs createAi) with a
// fake provider and a temporary chat folder: invented answers, nothing leaves the PC. Engines: Ollama, Claude, Codex.
// scripts/check-ask-ai-simulator.mjs uses it for the engine picker, a module-menu Ask AI and the Markets Ask AI.
const aiFixture = process.env.ORCA_GLASS_SIM_AI === '1' ? await (async () => {
  const { createAi } = await import('../bridge/ai-chat.mjs');
  const { mkdtemp } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const dir = await mkdtemp(join(tmpdir(), 'hud-sim-ai-'));
  return createAi({ dir, keyDir: dir, workspaceEnv: {}, context: async () => ({ title: 'Fixture source', text: 'Fixture source text.' }),
    provider: {
      engines: async () => [
        { id: 'local', model: 'qwen3.8:27b', models: ['qwen3.8:27b'], available: true },
        { id: 'claude-workspace', model: 'sonnet', models: ['sonnet', 'opus', 'haiku'], available: true, folderReady: true,
          efforts: { opus: ['low', 'medium', 'high', 'xhigh', 'max'] } },
        { id: 'codex-workspace', model: 'auto', models: ['auto'], available: true, folderReady: true },
      ],
      answer: async turn => `Fixture answer from ${turn.id}. The page text had ${String(turn.source ?? '').split('\n').length} lines.`,
    } });
})() : null;
let wakeNext = false;
let wakeText = 'Open Coding.', captureLength = 0, captureEnd = 5120;
let wakePreview;
let following = false, followOnset;
const limit = (usedPercent, minutes) => {
  const resetsAt = Date.now() + minutes * 60000;
  return { usedPercent, resetsAt, resetDescription: '', computerResetDescription: new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Hong_Kong', weekday: 'short', hour: 'numeric', minute: '2-digit', hour12: true }).format(resetsAt).replace(',', '') };
};
const fixture = {
  state: 'working', source: 'claude-transcript', progress: 'Reading files', menu: null, model: 'Opus5.5',
  text: Array.from({ length: 35 }, (_, i) => `Chat line ${i + 1}: native reader scroll retention check.`).join('\n'),
  transcript: Array.from({ length: 30 }, (_, i) => `Draft line ${i + 1}: review this transcription.`).join('\n'),
  threads: [
    { handle: 'fixture', title: 'Archive retrieval', agent: 'claude', state: 'busy', workspaceId: 'ws-port', workspaceName: 'porttracker', workspaceLabel: 'porttracker' },
    { handle: 'glass', title: 'Workspace filter', agent: 'codex', state: 'idle', workspaceId: 'ws-glass', workspaceName: 'orca-glass', workspaceLabel: 'orca-glass' },
    { handle: 'settings', title: 'Review Windows settings', agent: 'codex', state: 'idle', workspaceId: 'ws-pc', workspaceName: 'pc-settings', workspaceLabel: 'pc-settings' },
  ],
  workspaces: [{ id: 'ws-port', name: 'porttracker' }, { id: 'ws-glass', name: 'orca-glass' }, { id: 'ws-pc', name: 'pc-settings' }],
  sends: [],
  usage: {
    codex: { provider: 'codex', status: 'ok', weekly: limit(63, 3192) },
    claude: { provider: 'claude', status: 'ok', session: limit(3, 120), weekly: limit(2, 3192) },
    cursor: { provider: 'cursor', status: 'ok', monthly: limit(2.02, 4320) },
  },
};
if (wakeScenario) fixture.threads.push(...Array.from({ length: 28 }, (_, i) => ({
  handle: `wake-fixture-${i + 1}`, title: `Wake fixture ${i + 1}`, agent: 'codex', state: 'idle',
})));
const hermesScenario = process.env.ORCA_GLASS_SIM_SCENARIO === 'hermes'
  ? await (await import('./hermes-fixture.mjs')).createHermesFixture() : null;
if (hermesScenario) Object.assign(fixture, hermesScenario);
const api = `
export { isAiHandle } from '/src/api.ts';
const timing=(module,phase)=>{if(${moduleDelay > 0})console.log('Module timing '+JSON.stringify({module,phase,at:performance.now()}));};
const timed=async(module,load)=>{timing(module,'fetch start');try{return await load();}finally{timing(module,'fetch end');}};
const request=async(query='')=>{const r=await fetch('/__fixture'+query);return r.json();};
const read=async(handle)=>{const r=await fetch('/__fixture/read?handle='+encodeURIComponent(handle));const data=await r.json();if(!r.ok)throw new Error(data.error);return data;};
const privateRequest=async(path,params,body)=>{
 const r=await fetch(path+(params?'?'+new URLSearchParams(params):''),body?{method:'POST',body:JSON.stringify(body)}:undefined);
 const data=await r.json();if(!r.ok)throw new Error(data.error);return data;
};
export const setDemo=()=>{},setApiLang=()=>{},setConnection=()=>{};
export const currentBase=()=> 'isolated simulator';
export const api={
  threads:async()=>timed('Coding',async()=>(await request('?module=coding')).threads),workspaces:async()=>(await request()).workspaces,
  thread:read,history:read,
  activity:async(handle)=>{const r=await fetch('/__fixture/activity?handle='+encodeURIComponent(handle));return r.json();},
  health:async()=>({ok:true}),capabilities:()=>privateRequest('/api/capabilities', Object.fromEntries(
    [...new URLSearchParams(location.search)].filter(([key])=>key==='legacyModules'||key==='followUp'||key==='voiceIntent'))),
  // ORCA_GLASS_SIM_AI=1: the bridge's AI Chat routes in the fixture server (aiFixture above).
  ai:{
   engines:()=>privateRequest('/api/ai/engines'),settings:()=>privateRequest('/api/ai/settings'),
   setSettings:patch=>privateRequest('/api/ai/settings',null,patch),
   chats:(page=0,item,size)=>privateRequest('/api/ai/chats',{page,...(item?{item:JSON.stringify(item)}:{}),...(size===undefined?{}:{size})}),
   create:(engine,item,title,model,effort,source,tools)=>privateRequest('/api/ai/chats',null,{engine,item,title,model,effort,...(item?{calendar:false}:{}),
     ...(item&&item.kind==='page'&&source!==undefined?{source}:{}),...(tools?{tools}:{})}),
   chatEngine:(id,{engine,model,effort})=>privateRequest('/api/ai/chats/'+id+'/engine',null,{engine,model,effort}),
   chatTools:(id,tools)=>privateRequest('/api/ai/chats/'+id+'/tools',null,tools),
   detail:id=>privateRequest('/api/ai/chats/'+id),delete:id=>privateRequest('/api/ai/chats/'+id+'/delete',null,{}),
   read:(id,upTo)=>privateRequest('/api/ai/chats/'+id+'/read',null,upTo===undefined?{}:{upTo}),
   chatMail:(id,on)=>privateRequest('/api/ai/chats/'+id+'/mail',null,{on}),chatCalendar:(id,on)=>privateRequest('/api/ai/chats/'+id+'/calendar',null,{on}),
  },
  diagPage:async()=>({ok:true}),
  chat:{
   networks:()=>privateRequest('/api/chat/networks'),
   // sort (2026-12-02): ?sort=unread to the bridge's own route, as app/src/api.ts sends it.
   list:(networks,page,size,sort)=>timed('Chat',()=>privateRequest('/api/chat/list',{networks:networks.join(','),page,
     ...(${hunt} && size !== undefined ? {size} : {}), ...(sort&&sort!=='recent'?{sort}:{})})),
   messages:id=>privateRequest('/api/chat/messages',{id}),
   read:chatId=>privateRequest('/api/chat/read',null,{chatId}),
   send:(chatId,text)=>privateRequest('/api/chat/send',null,{chatId,text}),
  },
  mail:{
   accounts:()=>privateRequest('/api/mail/accounts'),
   labels:(account)=>privateRequest('/api/mail/labels',{account}),
   // The page size the app asks for (seven with two mailboxes; more in a pixel font), as the bridge pages.
   threads:(filter,page,size=8)=>timed('Email',()=>privateRequest('/api/mail/threads',{filter:filter.join(','),page,size:String(size)})),
   thread:(account,id)=>privateRequest('/api/mail/thread',{account,id}),
   read:(account,threadId)=>privateRequest('/api/mail/read',null,{account,threadId}),
  },
  // The Reader list from the demo's documents (2026-11-30, row 0 previews); reading a document is not served.
  reader:{list:page=>privateRequest('/api/reader/list',{page}),exports:async()=>({folder:{path:'',source:'default',exists:false}})},
  // Markets (2026-12-10): the Demo data (app/src/markets-demo.ts) through the same routes the bridge has.
  markets:{
   settings:()=>privateRequest('/api/markets/settings'),
   saveSettings:change=>privateRequest('/api/markets/settings',null,change),
   quotes:provider=>privateRequest('/api/markets/quotes',provider?{provider}:undefined),
   detail:(symbol,provider)=>privateRequest('/api/markets/detail',{symbol,...(provider?{provider}:{})}),
   company:async(symbol,provider)=>(await privateRequest('/api/markets/company',{symbol,provider})).company,
   intraday:async(symbol,provider)=>(await privateRequest('/api/markets/intraday',{symbol,provider})).intraday,
   daily:(symbol,provider)=>privateRequest('/api/markets/daily',{symbol,provider}),
   lookup:async(lookup,provider)=>{
     const result=await privateRequest('/api/markets/lookup',{q:lookup.query,provider});
     console.log('Jarvis fixture stock lookup '+lookup.view);
     return result;
   },
  },
  usage:async()=>(await request()).usage,
  wakeWord:async(id,action,pcm)=>{
    const result=await privateRequest('/api/wake-word',null,{id,action,length:pcm.length});
    if(result.detected)console.log('Jarvis fixture wake '+performance.now());
    return result;
  },
  wakeIntent:(messages,ids)=>privateRequest('/api/wake-intent',null,{messages,ids}),
  transcribe:async (pcm,lang,timeout)=>${wakeScenario ? `privateRequest('/__fixture/transcribe',null,{preview:timeout===1600}).then(result=>{
    console.log('Jarvis fixture transcript '+JSON.stringify({at:performance.now(), ...result})); return result;
  })` : '{text:(await request()).transcript}'},
  choice:async(handle,menuId,value)=>{const r=await fetch('/__fixture/choice',{method:'POST',body:JSON.stringify({handle,menuId,value})});const data=await r.json();if(!r.ok)throw new Error(data.error);return data;},
  say:async(handle,text)=>{if(handle.startsWith('ai:')&&${aiFixture?'true':'false'})return privateRequest('/api/ai/chats/'+handle.slice(3)+'/messages',null,{text});const r=await fetch('/__fixture/send',{method:'POST',body:JSON.stringify({handle,text})});const data=await r.json();if(!r.ok)throw new Error(data.error);return {sent:text};}
};`;
const shim = `<script>
let wakeAudio, wakeSwitched=false;
window.fixtureDropWakeAudio=()=>clearInterval(wakeAudio);
const sendAudio=size=>window.dispatchEvent(new CustomEvent('evenHubEvent',{detail:{audioEvent:{audioPcm:Array(size).fill(0)}}}));
const timer=setInterval(()=>{
 const host=window.flutter_inappwebview;if(!host?.callHandler)return;clearInterval(timer);
 const original=host.callHandler.bind(host);
 host.callHandler=async(name,...args)=>{
  let p;try{p=typeof args[0]==='string'?JSON.parse(args[0]):args[0];}catch{}
  // Timing mode logs an image's size, not its bytes: a 288x144 tile is about 41,000 numbers.
  if(p?.method)console.log('Native call',${timingLog}?JSON.stringify(p,(k,v)=>k==='imageData'&&v?.length>64?'['+v.length+' values]':v):JSON.stringify(p));
  // The simulator removes the page even for mode 1. Keep it mounted to model a declined confirmation.
  if(${wakeScenario}&&p?.method==='shutDownPageContainer'&&p.data.exitMode===1&&new URLSearchParams(location.search).has('declineExit'))return true;
  if(new URLSearchParams(location.search).has('rejectAligned') && p?.method==='rebuildPageContainer' && p.data?.textObject?.some(c=>c.containerName==='menu-right'))return false;
  if(p?.method==='audioControl'){
   const enabled=JSON.stringify(p.data).includes('true');
   if(${wakeScenario}){clearInterval(wakeAudio);if(enabled)wakeAudio=setInterval(()=>sendAudio(5120),160);}
   else if(enabled)setTimeout(()=>sendAudio(32000),100);
   return true;
  }
  const content=p?.method==='rebuildPageContainer'?p.data.textObject?.find(c=>c.containerName==='head')?.content:p?.data?.containerName==='head'?p.data.content:'';
  // Row 0's button: '[Email]' or, with unread (2026-11-30; braces 2026-12-02), '[Email {388}]'.
  const module=/^\\[(Coding|Email|Chat|Reader)(?: [^\\]]+)?\\] /.exec(content||'')?.[1];
  const timing=phase=>{if(${moduleDelay > 0}&&module)console.log('Module timing '+JSON.stringify({module,phase,at:performance.now()}));};
  timing(p?.method==='rebuildPageContainer'?'render start':'head');
  const started=performance.now();
  const result=await original(name,...args);
  if(${wakeScenario}&&!wakeSwitched&&p?.method==='rebuildPageContainer'&&p.data?.imageObject?.length===4){
   wakeSwitched=true;
   setTimeout(()=>{const toggle=document.getElementById('wake-word-enabled');toggle.checked=true;toggle.dispatchEvent(new Event('change'));},500);
  }
  if(p?.method==='rebuildPageContainer')timing('render end');
  if(${timingLog}&&p?.method)console.log('Native done '+JSON.stringify({method:p.method,name:p.data?.containerName,start:started,at:performance.now(),result:typeof result==='object'?null:result}));
  return result;
 };
},10);
if(${timingLog})window.addEventListener('evenHubEvent',e=>{
 if(!e.detail?.audioEvent)console.log('Hub event '+JSON.stringify({at:performance.now(),detail:e.detail}));
},true);
</script>`;
const server = await createServer({
  root: appRoot, configFile: false,
  define: { __BRIDGE_ORIGIN__: '""', __RELAY_ORIGIN__: '""', __APP_VERSION__: JSON.stringify(JSON.parse(readFileSync(join(appRoot, 'app.json'), 'utf8')).version) },
  server: { host: '127.0.0.1', port, strictPort: true },
  plugins: [{
    name: 'isolated-native-simulator', enforce: 'pre',
    resolveId(id) { if (id === './api') return '\0fixture-api'; },
    load(id) { if (id === '\0fixture-api') return api; },
    transformIndexHtml(html) { return html.replace('<head>', '<head>' + shim); },
    configureServer(vite) {
      vite.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/__fixture') && !req.url?.startsWith('/api/')) return next();
        try {
          const url = new URL(req.url, 'http://127.0.0.1');
          if (wakeScenario && req.method === 'POST' && url.pathname === '/__fixture/wake') {
            wakeText = url.searchParams.get('command') ?? 'Open Coding.';
            wakePreview = url.searchParams.get('preview');
            if (url.searchParams.has('follow')) {
              followOnset = captureLength;
              captureEnd = captureLength + 5120;
            } else {
              wakeNext = true;
              captureEnd = wakePreview ? 81920 : url.searchParams.has('long') ? 64000 : 5120;
              captureLength = 0;
            }
            res.writeHead(204);
            return res.end();
          }
          if (wakeScenario && req.method === 'POST' && url.pathname === '/__fixture/transcribe') {
            let raw = ''; for await (const part of req) raw += part;
            const { preview } = JSON.parse(raw);
            res.setHeader('content-type', 'application/json');
            res.end(JSON.stringify({ text: preview && wakePreview ? wakePreview : wakeText, preview }));
            return;
          }
          if (moduleDelay > 0 && (['/api/mail/threads', '/api/chat/list'].includes(url.pathname) || url.searchParams.get('module') === 'coding')) {
            await new Promise(resolve => setTimeout(resolve, moduleDelay));
          }
          if (url.pathname.startsWith('/api/')) {
            let body;
            if (req.method === 'POST') {
              let raw = ''; for await (const part of req) raw += part;
              body = JSON.parse(raw);
            }
            let result;
            if (wakeScenario && url.pathname === '/api/wake-intent') {
              result = body.ids.includes('email') && body.ids.includes('reader')
                ? { first: 'email', second: 'reader', confidence: 52, alternative: 45 }
                : { first: 'UNKNOWN', second: body.ids[0], confidence: 98, alternative: 2 };
            } else if (wakeScenario && url.pathname === '/api/wake-word') {
              result = { detected: body.action === 'score' && wakeNext };
              if (body.action === 'start') { following = false; followOnset = undefined; }
              if (body.action === 'follow') { following = true; followOnset = undefined; captureLength = 0; result.capture = true; }
              if (result.detected) { wakeNext = false; result.capture = true; }
              if (body.action === 'capture') {
                captureLength += body.length;
                if (captureLength >= captureEnd && (!following || followOnset !== undefined)) {
                  result.speechBytes = captureEnd - 1280;
                  result.endBytes = captureEnd;
                  if (following) result.startBytes = followOnset;
                } else if (!following && wakePreview && captureLength === 30720) {
                  result.previewBytes = 29440;
                }
              }
            } else if (aiFixture && url.pathname.startsWith('/api/ai/')) {
              const route = aiFixture.routeFor(req.method, url.pathname);
              if (!route) { res.writeHead(404); res.end(); return; }
              try { result = await route(url.searchParams, body); }
              catch (error) { res.writeHead(error.status || 500, { 'content-type': 'application/json' }); res.end(JSON.stringify({ ok: false, error: error.message })); return; }
            } else if (url.pathname.startsWith('/api/chat/')) {
              const route = beeper.routes[`${req.method} ${url.pathname}`];
              if (!route) { res.writeHead(404); res.end(); return; }
              result = await route(url.searchParams, body);
            } else {
              const { demoCall } = await vite.ssrLoadModule('/src/demo.ts');
              result = url.pathname === '/api/capabilities' && url.searchParams.has('legacyModules') ? { voice: true } : demoCall('en', req.method, req.url, body);
              if (wakeScenario && url.pathname === '/api/capabilities') result = { ...result, voice: true, wakeWord: true,
                wakeFollowUp: url.searchParams.has('followUp'), wakeIntent: url.searchParams.has('voiceIntent') };
              if (aiFixture && url.pathname === '/api/capabilities') result = { ...result, ai: await aiFixture.available(),
                aiChatEngine: true, aiPage: true, aiTools: true, modules: [...new Set([...(result.modules ?? []), 'ai'])] };
            }
            res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(result)); return;
          }
          if (req.method === 'GET' && ['/__fixture/read', '/__fixture/activity'].includes(url.pathname)) {
            const handle = url.searchParams.get('handle');
            const result = url.pathname.endsWith('/read')
              ? hermesScenario ? await hermesScenario.read(handle) : { text: fixture.text, menu: fixture.menu, progress: fixture.progress, source: fixture.source, model: fixture.model }
              : hermesScenario ? await hermesScenario.activity(handle) : { state: fixture.state };
            res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(result)); return;
          }
          // Inspect only synthetic calls and sends when checking for cancelled side effects.
          if (req.method === 'GET' && url.pathname === '/__fixture/beeper') {
            res.setHeader('content-type', 'application/json');
            res.end(JSON.stringify({ calls: beeperFixture.calls, sends: beeperFixture.sends }));
            return;
          }
          if (req.method === 'POST') {
            let body = ''; for await (const part of req) body += part;
            const data = JSON.parse(body);
            if (req.url === '/__fixture/choice') {
              if (fixture.menu?.id !== data.menuId || !fixture.menu.options.some(o => o.value === data.value)) throw new Error('Question changed. Nothing sent.');
              const sent = fixture.menu.options.find(o => o.value === data.value).label;
              fixture.sends.push({ ...data, kind: 'choice' });
              fixture.menu = null;
              fixture.state = 'working';
              res.setHeader('content-type', 'application/json');
              res.end(JSON.stringify({ sent }));
              return;
            } else if (req.url === '/__fixture/send') {
              if (hermesScenario) await hermesScenario.send(data.handle, data.text);
              else fixture.sends.push(data);
            }
            else {
              if ('menu' in data) fixture.menu = data.menu;
              for (const key of ['threads', 'workspaces']) if (Array.isArray(data[key])) fixture[key] = data[key];
              if (data.usage && typeof data.usage === 'object') fixture.usage = data.usage;
              for (const key of ['state', 'text', 'source', 'transcript', 'progress', 'model']) {
                if (typeof data[key] === 'string') fixture[key] = data[key];
              }
            }
          }
          res.setHeader('content-type', 'application/json');
          res.end(JSON.stringify(fixture));
        } catch (error) { res.statusCode = 400; res.end(JSON.stringify({ error: error.message })); }
      });
    },
  }],
});
await server.listen();
console.log(`Isolated simulator fixture: http://127.0.0.1:${port}/?code=demo&lang=en`);

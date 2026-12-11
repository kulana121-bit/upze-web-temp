"use strict";
/* UpZe Web — browser port of the UpZe Android (Kotlin) music player.
   Sources that work from a static page (CORS-open): JioSaavn catalogue via a
   public API mirror, Audius, Internet Archive, Radio Browser, hearthis.at,
   iTunes previews, LRCLIB lyrics, your own files, and your own
   Subsonic/Navidrome or Jellyfin server. YouTube Music / Spotify streaming
   cannot run from a static page (no CORS, sign-in cookies) — see Settings. */
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const decodeHtml=s=>String(s??"").replace(/&quot;/g,'"').replace(/&#0?39;|&apos;/g,"'")
  .replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&nbsp;/g," ").replace(/&amp;/g,"&");
const fmt=s=>{s=Math.max(0,Math.floor(s||0));return Math.floor(s/60)+":"+String(s%60).padStart(2,"0")};
const uid=()=>Math.random().toString(36).slice(2,10);
let toastTimer;
function toast(msg){const t=$("#toast");t.textContent=msg;t.classList.remove("hidden");clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.add("hidden"),2800)}

/* ---------- state ---------- */
const LS="upze-web-v1";
const defaults={
  liked:[],playlists:[],history:[],plays:[],searchHistory:[],
  queues:[{id:"q1",name:"Up next",tracks:[],index:-1}],activeQueue:"q1",
  settings:{theme:"dark",accent:"#b9c3ff",preset:"",corner:1,textScale:1,density:1,
    quality:320,crossfade:0,autoplay:true,shuffle:false,repeat:0,speed:1,volume:.9,
    artShape:"square",motionLyrics:false,lyricOffset:0,reduceMotion:false,
    eqOn:true,eqBands:[0,0,0,0,0,0,0,0,0,0],preamp:0,bass:0,widener:0,spatial:0,limiter:true,eqPreset:"Flat",
    sources:{saavn:true,youtube:true,audius:true,archive:true,radio:true,hearthis:true,itunes:true,jamendo:false},
    sourceOrder:["saavn","youtube","audius","archive","radio","hearthis","itunes","jamendo"],
    jamendoId:"",subsonic:{url:"",user:"",pass:""},jellyfin:{url:"",userId:"",apiKey:""}}
};
let S;
try{S=JSON.parse(localStorage.getItem(LS))||structuredClone(defaults)}catch(e){S=structuredClone(defaults)}
S.settings={...structuredClone(defaults.settings),...S.settings};
S.settings.sources={...defaults.settings.sources,...(S.settings.sources||{})};
if(!S.queues?.length)S.queues=structuredClone(defaults.queues);
let saveTimer;
function save(){clearTimeout(saveTimer);saveTimer=setTimeout(()=>{try{localStorage.setItem(LS,JSON.stringify(S))}catch(e){}},150)}
const set=S.settings;
if(set.accent==="#ffb3c1")set.accent="#b9c3ff"; // old web default -> Android Ms.Accent
if(!set.sourceOrder.includes("youtube")){set.sourceOrder.splice(1,0,"youtube");set.sources.youtube=true}
const queue=()=>S.queues.find(q=>q.id===S.activeQueue)||S.queues[0];
const trackKey=t=>t.source+":"+t.id;
const isLiked=t=>S.liked.some(x=>trackKey(x)===trackKey(t));

/* ---------- themes ---------- */
const PRESETS={
  Obsidian:{bg:"#0a0a0c",bg2:"#121216",surface:"#17171c",surface2:"#22222a",card:"#141419",text:"#f4f4f6",muted:"#a7a7b3",accent:"#e8e8ee",accent2:"#8b8b9e",onAccent:"#111"},
  Paper:{bg:"#faf6ef",bg2:"#f3ecdf",surface:"#fffdf8",surface2:"#efe6d6",card:"#fffdf8",text:"#241d16",muted:"#7a6c5c",accent:"#b3541e",accent2:"#d97742",onAccent:"#fff"},
  Nord:{bg:"#2e3440",bg2:"#242933",surface:"#3b4252",surface2:"#434c5e",card:"#353c4a",text:"#eceff4",muted:"#a9b4c6",accent:"#88c0d0",accent2:"#5e81ac",onAccent:"#1c2129"},
  Vaporwave:{bg:"#1a0533",bg2:"#24074a",surface:"#2b0a52",surface2:"#3a1170",card:"#27094c",text:"#ffe6f7",muted:"#c9a0dc",accent:"#ff71ce",accent2:"#01cdfe",onAccent:"#2b0530"},
  AMOLED:{bg:"#000000",bg2:"#000000",surface:"#0d0d0f",surface2:"#1a1a1e",card:"#0a0a0c",text:"#ffffff",muted:"#9a9aa3",accent:"#b9c3ff",accent2:"#b9c3ff",onAccent:"#111a4a"},
  Solar:{bg:"#fdf6e3",bg2:"#f7ecd0",surface:"#fffaf0",surface2:"#f0e2c4",card:"#fffaf0",text:"#3a2f1d",muted:"#8a7a5c",accent:"#cb4b16",accent2:"#e08a2e",onAccent:"#fff"},
  Monochrome:{bg:"#101010",bg2:"#161616",surface:"#1c1c1c",surface2:"#2a2a2a",card:"#181818",text:"#f2f2f2",muted:"#a8a8a8",accent:"#ffffff",accent2:"#888888",onAccent:"#111"},
  Terminal:{bg:"#031207",bg2:"#04180a",surface:"#07240f",surface2:"#0b3317",card:"#06200d",text:"#c8ffd4",muted:"#6fae7e",accent:"#33ff66",accent2:"#00cc44",onAccent:"#031207"}
};
const ACCENTS=["#b9c3ff","#a8d8ff","#a7e8c5","#ffe1a8","#d3b8ff","#ffc4a3","#a3ecec","#f1f1f4","#ffb3c1","#c5e8a3","#fde68a","#fca5a5"];
function applyTheme(){
  const r=document.documentElement.style;
  let v={};
  if(set.preset&&PRESETS[set.preset])v={...PRESETS[set.preset]};
  else if(set.theme==="light")v={bg:"#f8f8fa",bg2:"#f8f8fa",surface:"#f1f1f4",surface2:"#e9e9ee",card:"#ffffff",text:"#16161a",muted:"#4a4a54",accent:"#3f4fb8",accent2:"#3f4fb8",onAccent:"#ffffff"};
  else if(set.theme==="black")v={bg:"#000000",bg2:"#000000",surface:"#0b0b0d",surface2:"#141417",card:"#0b0b0d",text:"#f1f1f4",muted:"#adadb6",accent2:"#b9c3ff",onAccent:"#111a4a"};
  else if(set.theme==="mono")v={...PRESETS.Monochrome};
  else v={bg:"#0f0f12",bg2:"#0f0f12",surface:"#16161a",surface2:"#1d1d22",card:"#16161a",text:"#f1f1f4",muted:"#adadb6",accent2:"#b9c3ff",onAccent:"#111a4a"};
  if(!set.preset)v.accent=set.accent;
  const map={bg:"--bg",bg2:"--bg2",surface:"--surface",surface2:"--surface2",card:"--card",text:"--text",muted:"--muted",accent:"--accent",accent2:"--accent2",onAccent:"--on-accent"};
  for(const k in map)if(v[k])r.setProperty(map[k],v[k]);
  r.setProperty("--border",set.theme==="light"&&!set.preset?"rgba(0,0,0,.08)":"rgba(255,255,255,.08)");
  r.setProperty("--surface3",v.surface3||v.surface2);
  r.setProperty("--corner",set.corner);r.setProperty("--textscale",set.textScale);r.setProperty("--density",set.density);
  document.querySelector('meta[name=theme-color]').content=v.bg||"#0f0f12";
}

/* ---------- sources ---------- */
const SAAVN=["https://saavn.sumit.co/api","https://jiosaavn-api-privatecvc2.vercel.app"];
async function fetchJson(url,opts){const r=await fetch(url,opts);if(!r.ok)throw new Error(r.status+" "+url);return r.json()}
async function saavn(path){
  let last;
  for(const base of SAAVN){try{const d=await fetchJson(base+path);if(d&&(d.success||d.status==="SUCCESS"||d.data))return d.data}catch(e){last=e}}
  throw last||new Error("JioSaavn unavailable");
}
const bestImg=imgs=>{if(!imgs)return"";if(typeof imgs==="string")return imgs;const a=[...imgs].sort((x,y)=>parseInt(y.quality)-parseInt(x.quality));return a[0]?.url||""};
function saavnTrack(s){
  const urls=(s.downloadUrl||[]).map(d=>({q:parseInt(d.quality)||0,url:d.url})).filter(d=>d.url).sort((a,b)=>a.q-b.q);
  const artists=(s.artists?.primary||[]).map(a=>a.name).join(", ")||s.primaryArtists||"Unknown artist";
  return{id:String(s.id),title:decodeHtml(s.name||s.title),artist:decodeHtml(artists),
    album:decodeHtml(s.album?.name||""),art:bestImg(s.image),dur:+s.duration||0,
    source:"JioSaavn",urls,url:pickQuality(urls),cors:true,language:s.language||"",year:s.year||""};
}
function pickQuality(urls){
  if(!urls?.length)return"";
  const want=set.quality;let best=urls[0];
  for(const u of urls)if(u.q<=want)best=u;
  return best.url;
}
/* ---------- YouTube: Invidious first, Piped fallback ----------
   Healthy path is unchanged (Invidious yt.chocolatemoo53.com). If it fails
   or times out (~6s), fall back to the two verified Piped instances, in
   order. A working fallback backend is cached for 5 minutes so a dead
   Invidious isn't re-waited on every call; after that Invidious is retried
   first again. Piped /streams sometimes 500s (bot check) or returns no
   audioStreams — then its progressive (muxed) videoStream plays in the
   plain audio element. */
/* yt-fallback:start */
const YT_BACKENDS=[
  {kind:"invidious",base:"https://yt.chocolatemoo53.com"},
  {kind:"piped",base:"https://pipedapi.ducks.party"},
  {kind:"piped",base:"https://api.piped.private.coffee"}];
const YT_TIMEOUT=6000,YT_CACHE_MS=5*60*1000;
let ytCache={index:0,until:0};
const ytRelatedCache=new Map();
async function fetchJsonTimeout(url,ms){
  const ctl=typeof AbortController!=="undefined"?new AbortController():null;
  const timer=ctl?setTimeout(()=>ctl.abort(),ms||YT_TIMEOUT):null;
  try{const r=await fetch(url,ctl?{signal:ctl.signal}:undefined);
    if(!r.ok)throw new Error(r.status+" "+url);return await r.json()}
  finally{if(timer)clearTimeout(timer)}
}
function ytOrder(){
  const all=YT_BACKENDS.map((b,i)=>({b,i}));
  if(ytCache.index>0&&Date.now()<ytCache.until)
    return[all[ytCache.index],...all.filter(x=>x.i>0&&x.i!==ytCache.index),all[0]];
  return all;
}
async function ytTry(fn,valid){
  const ok=valid||(v=>v!=null&&!(Array.isArray(v)&&!v.length));
  let last;
  for(const{b,i}of ytOrder()){
    try{const v=await fn(b);
      if(!ok(v))throw new Error("empty result from "+b.base);
      ytCache=i>0?{index:i,until:Date.now()+YT_CACHE_MS}:{index:0,until:0};
      return v;
    }catch(e){last=e}
  }
  throw last||new Error("YouTube unavailable");
}
const ytSongLike=d=>d>40&&d<1200;
function invidiousTrack(x){
  return{id:x.videoId,title:decodeHtml(x.title),artist:decodeHtml(x.author||"YouTube"),
    album:"YouTube",art:"https://i.ytimg.com/vi/"+x.videoId+"/hqdefault.jpg",dur:x.lengthSeconds||0,
    source:"YouTube",ytId:x.videoId,cors:false};
}
function pipedId(url){const m=String(url||"").match(/[?&]v=([\w-]{6,})/);return m?m[1]:""}
function pipedTrack(x){
  const id=pipedId(x&&x.url);if(!id)return null;
  return{id,title:decodeHtml(x.title),artist:decodeHtml(x.uploaderName||x.uploader||"YouTube"),
    album:"YouTube",art:"https://i.ytimg.com/vi/"+id+"/hqdefault.jpg",dur:x.duration||0,
    source:"YouTube",ytId:id,cors:false};
}
const pipedTracks=items=>(items||[]).map(pipedTrack).filter(t=>t&&ytSongLike(t.dur));
async function ytSearch(q){
  try{return await ytTry(async b=>{
    if(b.kind==="invidious"){
      const d=await fetchJsonTimeout(b.base+"/api/v1/search?q="+encodeURIComponent(q+" song")+"&type=video");
      return(Array.isArray(d)?d:[]).filter(x=>x.videoId&&ytSongLike(x.lengthSeconds)).slice(0,15).map(invidiousTrack);
    }
    const d=await fetchJsonTimeout(b.base+"/search?q="+encodeURIComponent(q+" song")+"&filter=videos");
    return pipedTracks(d.items).slice(0,15);
  })}catch(e){return[]}
}
async function ytTrending(){
  try{return await ytTry(async b=>{
    if(b.kind==="invidious"){
      // Verified 2026-12-11: /trending?region=IN&type=music ignores the music
      // type and returns live streams (lengthSeconds 0) — same junk as Piped
      // /trending. Keep song-like items, else top up from a music search on
      // the same backend (also avoids caching a fallback backend needlessly).
      let t=[];
      try{const d=await fetchJsonTimeout(b.base+"/api/v1/trending?region=IN&type=music");
        t=(Array.isArray(d)?d:[]).filter(x=>x.videoId&&ytSongLike(x.lengthSeconds)).map(invidiousTrack)}catch(e){}
      if(t.length>=3)return t.slice(0,15);
      const d=await fetchJsonTimeout(b.base+"/api/v1/search?q="+encodeURIComponent("trending hindi songs")+"&type=video");
      return(Array.isArray(d)?d:[]).filter(x=>x.videoId&&ytSongLike(x.lengthSeconds)).slice(0,15).map(invidiousTrack);
    }
    let t=[];
    try{const d=await fetchJsonTimeout(b.base+"/trending?region=IN");
      t=pipedTracks(Array.isArray(d)?d:d.items)}catch(e){}
    if(t.length>=3)return t.slice(0,15);
    const d=await fetchJsonTimeout(b.base+"/search?q="+encodeURIComponent("trending hindi songs")+"&filter=videos");
    return pipedTracks(d.items).slice(0,15);
  })}catch(e){return[]}
}
async function ytSuggestions(q){
  try{return await ytTry(async b=>{
    if(b.kind==="invidious"){
      const d=await fetchJsonTimeout(b.base+"/api/v1/search/suggestions?q="+encodeURIComponent(q));
      return(d.suggestions||[]).filter(s=>typeof s==="string").slice(0,8);
    }
    const d=await fetchJsonTimeout(b.base+"/suggestions?query="+encodeURIComponent(q));
    return(Array.isArray(d)?d:[]).filter(s=>typeof s==="string").slice(0,8);
  })}catch(e){return[]}
}
function pipedPickStream(d){
  const audio=(d.audioStreams||[]).filter(a=>a.url)
    .sort((x,y)=>(+y.bitrate||0)-(+x.bitrate||0));
  // Prefer m4a/mp4 audio (plays everywhere, incl. Safari) over higher-bitrate
  // opus/webm — same call as the Invidious itag-140 preference below.
  const mp4=audio.find(a=>/mp4|m4a/i.test((a.mimeType||"")+" "+(a.quality||"")));
  if(mp4||audio[0])return(mp4||audio[0]).url;
  // No audio-only stream: progressive (muxed audio+video) plays in <audio>.
  // Skip non-numeric qualities (e.g. "LBRY"); prefer the best up to 720p.
  const prog=(d.videoStreams||[]).filter(v=>v.url&&!v.videoOnly&&/^\d+p/.test(v.quality||""))
    .sort((x,y)=>parseInt(x.quality)-parseInt(y.quality));
  const pick=[...prog].reverse().find(v=>parseInt(v.quality)<=720)||prog[0];
  return pick?pick.url:"";
}
async function ytStreamUrl(id){
  // A backend that only yields related (no playable stream) must not stop
  // the fallback chain, so require a URL here specifically.
  const v=await ytTry(b=>ytVideoFrom(b,id),v=>!!(v&&v.url));
  if(v.related.length)ytRelatedCache.set(id,v.related);
  return v.url;
}
async function ytVideoFrom(b,id){
  if(b.kind==="invidious"){
    const d=await fetchJsonTimeout(b.base+"/api/v1/videos/"+encodeURIComponent(id));
    const audio=(d.adaptiveFormats||[]).filter(f=>String(f.type).startsWith("audio")&&f.url)
      .sort((x,y)=>(+y.bitrate||0)-(+x.bitrate||0));
    const pick=audio.find(f=>String(f.itag)==="140")||audio[0];
    const related=(d.recommendedVideos||[]).filter(x=>x.videoId&&ytSongLike(x.lengthSeconds))
      .slice(0,10).map(invidiousTrack);
    return{url:pick?pick.url:"",related};
  }
  const d=await fetchJsonTimeout(b.base+"/streams/"+encodeURIComponent(id));
  return{url:pipedPickStream(d),related:pipedTracks(d.relatedStreams).slice(0,10)};
}
async function ytRelated(id){
  if(ytRelatedCache.has(id))return ytRelatedCache.get(id);
  try{const v=await ytTry(b=>ytVideoFrom(b,id),v=>!!(v&&v.related.length));
    ytRelatedCache.set(id,v.related);return v.related;
  }catch(e){return[]}
}
/* yt-fallback:end */
const Sources={
  async saavn(q){const d=await saavn("/search/songs?query="+encodeURIComponent(q)+"&limit=20");return(d.results||[]).map(saavnTrack)},
  async youtube(q){return ytSearch(q)},
  async audius(q){const d=await fetchJson("https://api.audius.co/v1/tracks/search?query="+encodeURIComponent(q)+"&app_name=UpZeWeb");
    return(d.data||[]).map(t=>({id:t.id,title:t.title,artist:t.user?.name||"Audius",album:t.genre||"",art:t.artwork?.["480x480"]||t.artwork?.["150x150"]||"",dur:t.duration||0,source:"Audius",url:"https://api.audius.co/v1/tracks/"+t.id+"/stream?app_name=UpZeWeb",cors:true}))},
  async archive(q){const u="https://archive.org/advancedsearch.php?q="+encodeURIComponent("("+q+") AND mediatype:audio")+"&fl[]=identifier&fl[]=title&fl[]=creator&fl[]=downloads&rows=15&sort[]=downloads+desc&output=json";
    const d=await fetchJson(u);return(d.response?.docs||[]).map(x=>({id:x.identifier,title:decodeHtml(x.title||x.identifier),artist:decodeHtml([].concat(x.creator||"Internet Archive").join(", ")),album:"Internet Archive",art:"https://archive.org/services/img/"+x.identifier,dur:0,source:"Archive",archiveId:x.identifier,cors:true}))},
  async radio(q){const d=await fetchJson("https://de1.api.radio-browser.info/json/stations/search?name="+encodeURIComponent(q)+"&limit=15&order=clickcount&reverse=true&hidebroken=true");
    return d.filter(s=>s.url_resolved).map(s=>({id:s.stationuuid,title:s.name.trim(),artist:(s.country||"Live radio")+(s.tags?" · "+s.tags.split(",").slice(0,2).join(", "):""),album:"Live radio",art:s.favicon||"",dur:0,source:"Radio",url:s.url_resolved,cors:false,live:true}))},
  async hearthis(q){const d=await fetchJson("https://api-v2.hearthis.at/search/?t="+encodeURIComponent(q)+"&page=1&count=12");
    return(Array.isArray(d)?d:[]).filter(t=>t.stream_url).map(t=>({id:String(t.id),title:decodeHtml(t.title),artist:t.user?.username||"hearthis.at",album:t.genre||"",art:t.artwork_url||t.thumb||"",dur:+t.duration||0,source:"hearthis",url:t.stream_url,cors:false}))},
  async itunes(q){const d=await fetchJson("https://itunes.apple.com/search?term="+encodeURIComponent(q)+"&media=music&entity=song&limit=12");
    return(d.results||[]).filter(t=>t.previewUrl).map(t=>({id:String(t.trackId),title:t.trackName,artist:t.artistName,album:t.collectionName||"",art:(t.artworkUrl100||"").replace("100x100","500x500"),dur:30,source:"Preview",url:t.previewUrl,cors:false}))},
  async jamendo(q){if(!set.jamendoId)return[];
    const d=await fetchJson("https://api.jamendo.com/v3.0/tracks/?client_id="+encodeURIComponent(set.jamendoId)+"&format=json&limit=15&search="+encodeURIComponent(q)+"&audioformat=mp32");
    return(d.results||[]).map(t=>({id:String(t.id),title:t.name,artist:t.artist_name,album:t.album_name||"",art:t.album_image||t.image||"",dur:+t.duration||0,source:"Jamendo",url:t.audio,cors:true}))},
  async subsonic(q){const c=set.subsonic;if(!c.url||!c.user)return[];
    const base=c.url.replace(/\/$/,"")+"/rest/search3.view?u="+encodeURIComponent(c.user)+"&p="+encodeURIComponent(c.pass)+"&v=1.16.1&c=UpZeWeb&f=json&songCount=15&query="+encodeURIComponent(q);
    const d=await fetchJson(base);const songs=d["subsonic-response"]?.searchResult3?.song||[];
    return songs.map(s=>({id:String(s.id),title:s.title,artist:s.artist||"",album:s.album||"",art:c.url.replace(/\/$/,"")+"/rest/getCoverArt.view?u="+encodeURIComponent(c.user)+"&p="+encodeURIComponent(c.pass)+"&v=1.16.1&c=UpZeWeb&id="+s.coverArt,dur:s.duration||0,source:"My server",url:c.url.replace(/\/$/,"")+"/rest/stream.view?u="+encodeURIComponent(c.user)+"&p="+encodeURIComponent(c.pass)+"&v=1.16.1&c=UpZeWeb&id="+s.id,cors:false}))},
  async jellyfin(q){const c=set.jellyfin;if(!c.url||!c.apiKey)return[];
    const base=c.url.replace(/\/$/,"");const d=await fetchJson(base+"/Items?searchTerm="+encodeURIComponent(q)+"&IncludeItemTypes=Audio&Recursive=true&Limit=15&api_key="+encodeURIComponent(c.apiKey));
    return(d.Items||[]).map(s=>({id:s.Id,title:s.Name,artist:(s.Artists||[]).join(", "),album:s.Album||"",art:base+"/Items/"+s.Id+"/Images/Primary?api_key="+encodeURIComponent(c.apiKey),dur:Math.round((s.RunTimeTicks||0)/1e7),source:"Jellyfin",url:base+"/Audio/"+s.Id+"/stream?static=true&api_key="+encodeURIComponent(c.apiKey),cors:false}))}
};
const SOURCE_LABEL={saavn:"JioSaavn",youtube:"YouTube",audius:"Audius",archive:"Internet Archive",radio:"Live Radio",hearthis:"hearthis.at",itunes:"iTunes Preview",jamendo:"Jamendo"};
async function resolveTrack(t){
  if(t.url)return t;
  if(t.ytId){
    try{t.url=await ytStreamUrl(t.ytId);return t}
    catch(e){throw new Error("YouTube stream unavailable right now — try JioSaavn")}
  }
  if(t.archiveId){
    const d=await fetchJson("https://archive.org/metadata/"+t.archiveId);
    const files=(d.files||[]).filter(f=>/\.(mp3|ogg|m4a|flac)$/i.test(f.name)).sort((a,b)=>(/mp3$/i.test(b.name)?1:0)-(/mp3$/i.test(a.name)?1:0));
    if(!files.length)throw new Error("No playable file in this Archive item");
    t.url="https://archive.org/download/"+t.archiveId+"/"+files[0].name.split("/").map(encodeURIComponent).join("/");
    t.dur=parseFloat(files[0].length)||t.dur;
    return t;
  }
  throw new Error("No stream for this track");
}

/* ---------- audio engine (EQ / 3D / limiter via WebAudio) ---------- */
const EQ_FREQS=[31,62,125,250,500,1000,2000,4000,8000,16000];
const EQ_PRESETS={Flat:[0,0,0,0,0,0,0,0,0,0],Bass:[6,5,4,2,0,0,0,0,1,2],Treble:[-2,-1,0,0,1,2,4,5,6,6],
  Vocal:[-3,-2,-1,2,4,4,3,2,0,-1],Rock:[5,4,2,0,-1,1,3,4,5,5],Pop:[-1,2,4,4,2,0,-1,-1,2,3],
  Jazz:[4,3,1,2,-1,-1,0,2,3,4],Classical:[4,3,2,1,-1,-1,0,2,3,4],Electronic:[6,5,2,0,-2,1,2,3,5,6],
  "Lo-fi":[3,4,3,1,-2,-3,-4,-5,-6,-8]};
let AC=null,eqNodes=[],preampNode,bassNode,widenerGain,spatialPanner,limiterNode,analyser,masterGain;
const graphEls=[]; // two CORS elements for crossfade
let plainEl=null;
function makeEl(cors){
  const a=new Audio();a.preload="auto";if(cors)a.crossOrigin="anonymous";
  a.addEventListener("timeupdate",paintProgress);a.addEventListener("ended",onEnded);
  a.addEventListener("error",onAudioError);a.addEventListener("play",syncPlayUI);
  a.addEventListener("pause",syncPlayUI);a.addEventListener("loadedmetadata",syncPlayUI);
  return a;
}
function ensureGraph(){
  if(AC)return;
  AC=new(window.AudioContext||window.webkitAudioContext)();
  preampNode=AC.createGain();bassNode=AC.createBiquadFilter();bassNode.type="lowshelf";bassNode.frequency.value=120;
  let head=preampNode;head.connect(bassNode);head=bassNode;
  eqNodes=EQ_FREQS.map(f=>{const n=AC.createBiquadFilter();n.type="peaking";n.frequency.value=f;n.Q.value=1.1;head.connect(n);head=n;return n});
  // stereo widener: mid/side via splitter + inverted side gain
  const splitter=AC.createChannelSplitter(2),merger=AC.createChannelMerger(2);
  widenerGain=AC.createGain();
  const inv=AC.createGain();inv.gain.value=-1;
  head.connect(splitter);
  splitter.connect(merger,0,0);splitter.connect(merger,1,1);
  splitter.connect(widenerGain,0);widenerGain.connect(inv);inv.connect(merger,0,1);
  splitter.connect(widenerGain,1); // side contribution (approx. widener)
  spatialPanner=AC.createStereoPanner();
  limiterNode=AC.createDynamicsCompressor();
  limiterNode.threshold.value=-3;limiterNode.ratio.value=12;limiterNode.attack.value=.003;limiterNode.release.value=.25;
  analyser=AC.createAnalyser();analyser.fftSize=256;
  masterGain=AC.createGain();
  merger.connect(spatialPanner);spatialPanner.connect(limiterNode);limiterNode.connect(analyser);
  analyser.connect(masterGain);masterGain.connect(AC.destination);
  for(const g of graphEls){const src=AC.createMediaElementSource(g.el);g.gain=AC.createGain();src.connect(g.gain);g.gain.connect(preampNode)}
  applySound();
}
function applySound(){
  if(!AC)return;
  const on=set.eqOn;
  eqNodes.forEach((n,i)=>n.gain.value=on?set.eqBands[i]:0);
  preampNode.gain.value=Math.pow(10,(on?set.preamp:0)/20);
  bassNode.gain.value=on?set.bass:0;
  widenerGain.gain.value=on?set.widener*.5:0;
  limiterNode.threshold.value=set.limiter?-3:0;
  limiterNode.ratio.value=set.limiter?12:1;
  if(masterGain)masterGain.gain.value=set.volume;
}
let spatialTimer=null;
function spatialTick(){
  if(!AC||!spatialPanner)return;
  const t=performance.now()/1000;
  spatialPanner.pan.value=set.spatial>0?Math.sin(t*.7)*set.spatial*.6:0;
}
/* player state */
let cur=null,curEl=null,curIsGraph=false,fading=false,errorSkips=0,sleepAt=0,sleepTimer=null;
graphEls.push({el:makeEl(true),gain:null},{el:makeEl(true),gain:null});
plainEl=makeEl(false);
const activeEl=()=>curEl;
function pickEl(track){
  if(track.cors){ensureGraph();const g=graphEls.find(g=>g.el!==curEl)||graphEls[0];return{el:g.el,graph:true,gain:g.gain}}
  return{el:plainEl,graph:false,gain:null};
}
async function playTrack(track,opts={}){
  try{await resolveTrack(track)}catch(e){toast(e.message);return false}
  if(track.urls?.length)track.url=pickQuality(track.urls);
  const{el,graph,gain}=pickEl(track);
  if(curEl&&curEl!==el){curEl.pause()}
  cur=track;curEl=el;curIsGraph=graph;fading=false;
  el.src=track.url;el.playbackRate=set.speed;el.preservesPitch=true;
  if(graph){if(AC.state==="suspended")await AC.resume();if(gain)gain.gain.value=1;el.volume=1}
  else el.volume=set.volume;
  try{await el.play()}catch(e){toast("Playback blocked — tap play"); }
  errorSkips=0;
  recordPlay(track);updateNowPlaying();save();
  if(opts.openPlayer)openPlayer();
  return true;
}
function playFromList(list,index,open=false){
  const q=queue();q.tracks=list.map(t=>({...t}));q.index=index;save();
  playTrack(q.tracks[index],{openPlayer:open});
}
function togglePlay(){
  if(!cur){const q=queue();if(q.tracks.length)playTrack(q.tracks[Math.max(0,q.index)]);return}
  if(curEl.paused){if(curIsGraph&&AC&&AC.state==="suspended")AC.resume();curEl.play()}else curEl.pause();
}
function nextIndex(auto=false){
  const q=queue();if(!q.tracks.length)return-1;
  if(set.repeat===2&&auto)return q.index;
  if(set.shuffle&&q.tracks.length>1){let n;do{n=Math.floor(Math.random()*q.tracks.length)}while(n===q.index);return n}
  const n=q.index+1;
  if(n<q.tracks.length)return n;
  if(set.repeat===1)return 0;
  return-1;
}
async function next(auto=false){
  const q=queue();let n=nextIndex(auto);
  if(n<0){
    if(auto&&set.autoplay&&cur){const rel=await relatedTracks(cur);if(rel.length){q.tracks.push(...rel);n=q.index+1;toast("Infinite play — more like this")}}
    if(n<0){syncPlayUI();return}
  }
  q.index=n;save();playTrack(q.tracks[n]);
}
function prev(){
  const q=queue();if(!q.tracks.length)return;
  if(curEl&&curEl.currentTime>4){curEl.currentTime=0;return}
  q.index=(q.index-1+q.tracks.length)%q.tracks.length;save();playTrack(q.tracks[q.index]);
}
function onEnded(){if(curEl!==event.target)return;next(true)}
function onAudioError(){
  if(curEl!==event.target||!cur||!curEl.src)return;
  if(cur.urls&&cur.urls.length>1){
    const i=cur.urls.findIndex(u=>u.url===cur.url);
    const alt=cur.urls[i-1]||cur.urls.find(u=>u.url!==cur.url);
    if(alt&&alt.url!==cur.url){cur.url=alt.url;curEl.src=alt.url;curEl.play().catch(()=>{});toast("Stream failed — trying "+alt.q+" kbps");return}
  }
  if(errorSkips<3){errorSkips++;toast("Couldn't play — skipping");next(true)}
  else toast("Playback failed for this source");
}
function recordPlay(t){
  S.history=[{...t,at:Date.now()},...S.history.filter(h=>trackKey(h)!==trackKey(t))].slice(0,200);
  S.plays.push({k:trackKey(t),title:t.title,artist:t.artist,art:t.art,at:Date.now()});
  if(S.plays.length>5000)S.plays=S.plays.slice(-5000);
}
async function relatedTracks(t){
  if(t.ytId){
    const rel=(await ytRelated(t.ytId)).filter(x=>trackKey(x)!==trackKey(t));
    if(rel.length)return rel.slice(0,10);
  }
  try{
    const artist=(t.artist||"").split(",")[0].trim();
    if(!artist)return[];
    const list=await Sources.saavn(artist);
    return list.filter(x=>trackKey(x)!==trackKey(t)).slice(0,10);
  }catch(e){return[]}
}
/* crossfade + sleep + progress tick */
setInterval(()=>{
  spatialTick();
  if(!cur||!curEl)return;
  const el=curEl,d=el.duration||cur.dur||0;
  if(!el.paused&&d>0){
    const remain=d-el.currentTime;
    if(set.crossfade>0&&remain<=set.crossfade&&remain>0&&!fading&&set.repeat!==2){
      const q=queue(),n=nextIndex(true);
      if(n>=0&&n!==q.index)startCrossfade(q.tracks[n],n,remain);
    }
    if(sleepAt&&Date.now()>sleepAt){el.pause();sleepAt=0;toast("Sleep timer — good night 🌙");updateSleepBadge()}
    else if(sleepAt){const left=(sleepAt-Date.now())/1000;if(left<10&&!curIsGraph)el.volume=set.volume*left/10}
  }
  paintProgress();
},500);
async function startCrossfade(track,index,secs){
  fading=true;
  try{await resolveTrack(track)}catch(e){fading=false;return}
  if(track.urls?.length)track.url=pickQuality(track.urls);
  const oldEl=curEl,oldGraph=curIsGraph;
  const{el,graph,gain}=pickEl(track);
  if(el===oldEl){fading=false;return}
  el.src=track.url;el.playbackRate=set.speed;el.preservesPitch=true;
  const setVol=(e,isG,g,v)=>{if(isG&&g)g.gain.value=v;else e.volume=v*set.volume};
  if(graph){if(gain)gain.gain.value=0;el.volume=1}else el.volume=0;
  try{await el.play()}catch(e){fading=false;return}
  const q=queue();q.index=index;cur=track;curEl=el;curIsGraph=graph;
  recordPlay(track);updateNowPlaying();save();
  const t0=performance.now(),oldGain=graphEls.find(g=>g.el===oldEl)?.gain;
  const step=()=>{const p=Math.min(1,(performance.now()-t0)/(secs*1000));
    setVol(el,graph,gain,p);setVol(oldEl,oldGraph,oldGain,1-p);
    if(p<1)requestAnimationFrame(step);else{oldEl.pause();setVol(oldEl,oldGraph,oldGain,1);fading=false}};
  step();
}
function paintProgress(){
  if(!cur||!curEl)return;
  const d=curEl.duration||cur.dur||0,t=curEl.currentTime||0;
  $("#miniProgress i").style.width=(d?t/d*100:0)+"%";
  const seek=$("#seek");
  if(document.activeElement!==seek){seek.value=d?Math.round(t/d*1000):0;seek.style.setProperty("--fill",(d?t/d*100:0)+"%")}
  $("#timeNow").textContent=fmt(t);$("#timeTotal").textContent=cur.live?"LIVE":fmt(d);
  paintLyrics(t);
}

/* ---------- UI helpers ---------- */
let currentTab="home",viewState={};
const view=$("#view");
const FALLBACK_ART="icon.png";
const ic=n=>`<svg class="ic"><use href="#i-${n}"/></svg>`;
function rowHtml(t,i,listId){
  const playing=cur&&trackKey(cur)===trackKey(t);
  return `<div class="row ${playing?"playing":""}" data-row="${listId}:${i}">
    <img src="${esc(t.art||FALLBACK_ART)}" alt="" loading="lazy" onerror="this.src='${FALLBACK_ART}'">
    <button class="meta" data-play="${listId}:${i}" style="text-align:left;padding:0">
      <strong>${playing&&curEl&&!curEl.paused?'<span class="eq-bars"><i></i><i></i><i></i></span> ':""}${esc(t.title)}</strong>
      <small>${esc(t.artist)}${t.album?" · "+esc(t.album):""}</small>
    </button>
    <span class="src">${esc(t.source)}</span>
    <span class="dur">${t.live?"LIVE":t.dur?fmt(t.dur):""}</span>
    <button class="dots" data-menu="${listId}:${i}" aria-label="Options">${ic("more")}</button>
  </div>`;
}
function cardHtml(t,i,listId){
  return `<button class="card" data-play="${listId}:${i}">
    <img src="${esc(t.art||FALLBACK_ART)}" alt="" loading="lazy" onerror="this.src='${FALLBACK_ART}'">
    <strong>${esc(t.title)}</strong><small>${esc(t.artist)}</small></button>`;
}
const lists={};
function registerList(id,tracks){lists[id]=tracks;return id}
document.addEventListener("click",e=>{
  const play=e.target.closest("[data-play]");
  if(play){const[id,i]=play.dataset.play.split(":");const list=lists[id];if(list)playFromList(list,+i);return}
  const menu=e.target.closest("[data-menu]");
  if(menu){const[id,i]=menu.dataset.menu.split(":");const t=lists[id]?.[+i];if(t)trackMenu(t);return}
  const nav=e.target.closest("[data-nav]");
  if(nav){go(nav.dataset.nav,JSON.parse(nav.dataset.arg||"{}"));return}
});
function trackMenu(t){
  openSheet(`<h2>${esc(t.title)}</h2><p class="sub">${esc(t.artist)} · ${esc(t.source)}</p>
    <button class="sheet-item" data-act="play">Play</button>
    <button class="sheet-item" data-act="next">Play next</button>
    <button class="sheet-item" data-act="queue">Add to queue</button>
    <button class="sheet-item" data-act="like">${isLiked(t)?"Remove from Liked":"Add to Liked"}</button>
    <button class="sheet-item" data-act="playlist">Add to playlist…</button>
    <button class="sheet-item" data-act="download">Download for offline</button>
    <button class="sheet-item" data-act="related">More like this</button>
    <button class="sheet-item" data-act="share">Share</button>`);
  $("#sheetCard").onclick=async e=>{
    const b=e.target.closest("[data-act]");if(!b)return;const act=b.dataset.act;closeSheet();
    const q=queue();
    if(act==="play"){q.tracks=[{...t}];q.index=0;playTrack(q.tracks[0])}
    if(act==="next"){q.tracks.splice(q.index+1,0,{...t});save();toast("Playing next")}
    if(act==="queue"){q.tracks.push({...t});save();toast("Added to queue")}
    if(act==="like")toggleLike(t);
    if(act==="playlist")addToPlaylistSheet(t);
    if(act==="download")downloadTrack(t);
    if(act==="related"){go("search",{q:(t.artist||"").split(",")[0]})}
    if(act==="share")shareTrack(t);
  };
}
function toggleLike(t){
  if(isLiked(t)){S.liked=S.liked.filter(x=>trackKey(x)!==trackKey(t));toast("Removed from Liked")}
  else{S.liked.unshift({...t});toast("Added to Liked")}
  save();syncPlayUI();if(currentTab==="library")render();
}
function addToPlaylistSheet(t){
  openSheet(`<h2>Add to playlist</h2>
    ${S.playlists.map((p,i)=>`<button class="sheet-item" data-pl="${i}">${esc(p.name)} <small style="color:var(--muted)">${p.tracks.length} songs</small></button>`).join("")||'<p class="sub">No playlists yet.</p>'}
    <button class="sheet-item" data-pl="new">New playlist</button>`);
  $("#sheetCard").onclick=e=>{
    const b=e.target.closest("[data-pl]");if(!b)return;
    if(b.dataset.pl==="new"){const name=prompt("Playlist name");if(!name)return;S.playlists.push({id:uid(),name,tracks:[{...t}]})}
    else{const p=S.playlists[+b.dataset.pl];if(!p.tracks.some(x=>trackKey(x)===trackKey(t)))p.tracks.push({...t})}
    save();closeSheet();toast("Saved to playlist");
  };
}
async function shareTrack(t){
  const text=t.title+" — "+t.artist+" (via UpZe Web)";
  if(navigator.share){try{await navigator.share({title:t.title,text,url:location.href})}catch(e){}}
  else{await navigator.clipboard.writeText(text+" "+location.href);toast("Copied to clipboard")}
}
function openSheet(html){$("#sheetCard").innerHTML=html;$("#sheet").classList.remove("hidden")}
function closeSheet(){$("#sheet").classList.add("hidden");$("#sheetCard").onclick=null}
$("#sheet").addEventListener("click",e=>{if(e.target.id==="sheet")closeSheet()});
const skel=n=>Array.from({length:n||5},()=>'<div class="skel"></div>').join("");
const empty=(icon,msg)=>`<div class="empty"><span class="big">${icon}</span>${esc(msg)}</div>`;

/* ---------- downloads (IndexedDB) ---------- */
function idb(){return new Promise((res,rej)=>{const r=indexedDB.open("upze-web",1);
  r.onupgradeneeded=()=>r.result.createObjectStore("downloads",{keyPath:"key"});
  r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}
async function idbAll(){const db=await idb();return new Promise(res=>{const out=[];const c=db.transaction("downloads").objectStore("downloads").openCursor();
  c.onsuccess=()=>{const cur=c.result;if(cur){out.push(cur.value);cur.continue()}else res(out)}})}
async function downloadTrack(t){
  try{
    toast("Downloading…");await resolveTrack(t);
    if(t.urls?.length)t.url=pickQuality(t.urls);
    const r=await fetch(t.url);if(!r.ok)throw new Error("HTTP "+r.status);
    const blob=await r.blob();const db=await idb();
    await new Promise((res,rej)=>{const tx=db.transaction("downloads","readwrite");
      tx.objectStore("downloads").put({key:trackKey(t),track:{...t,url:""},blob,at:Date.now()});
      tx.oncomplete=res;tx.onerror=()=>rej(tx.error)});
    toast("Downloaded for offline");
  }catch(e){toast("Download failed — this source blocks browser downloads")}
}
async function downloadedTracks(){
  const all=await idbAll();
  return all.map(d=>({...d.track,url:URL.createObjectURL(d.blob),cors:true,source:"Downloaded",dlKey:d.key}));
}

/* ---------- views ---------- */
function go(tab,arg={}){currentTab=tab;viewState=arg;
  $$(".dock-btn").forEach(b=>b.classList.toggle("active",b.dataset.tab===tab));
  $("#dockSearch").classList.toggle("active",tab==="search");
  render();window.scrollTo({top:0});
}
function render(){
  ({home:renderHome,explore:renderExplore,search:renderSearch,library:renderLibrary,
    settings:renderSettings,detail:renderDetail,stats:renderStats,collection:renderCollection}[currentTab]||renderHome)();
}
const MOODS=[["Focus","lofi focus beats","#7c3aed"],["Chill","chill hindi songs","#0ea5e9"],["Romantic","romantic hindi songs","#e11d48"],
  ["Workout","workout motivation songs","#ea580c"],["Party","party dance hindi","#db2777"],["Sad","sad hindi songs","#334155"],
  ["Devotional","bhajan devotional","#d97706"],["Punjabi","punjabi hits","#16a34a"],["90s Hits","90s bollywood hits","#9333ea"],
  ["Lo-fi","lofi hindi","#0891b2"],["Ghazal","ghazal jagjit singh","#854d0e"],["Old Classics","old hindi classics kishore","#57534e"]];
async function shelfSection(el,title,sub,loader){
  el.innerHTML=`<h2>${esc(title)}</h2><p class="sub">${esc(sub)}</p><div class="shelf">${skel(3)}</div>`;
  try{const tracks=await loader();const id=registerList(uid(),tracks);
    el.querySelector(".shelf").innerHTML=tracks.length?tracks.map((t,i)=>cardHtml(t,i,id)).join(""):empty("♪","Nothing here right now");
  }catch(e){el.querySelector(".shelf").innerHTML=empty("⚠","Couldn't load — check connection")}
}
function renderHome(){
  const h=new Date().getHours();
  const greet=h<12?"Good morning":h<17?"Good afternoon":"Good evening";
  const ctx=cur?("Now playing · "+cur.title):S.history[0]?("Jump back in · "+S.history[0].title):"Your music, no ads, no account";
  view.innerHTML=`
    <div class="home-head"><div><h1>${greet}</h1><p class="ctx">${esc(ctx)}</p></div>
      <button class="icon-btn" id="homeTune" aria-label="Customize">${ic("tune")}</button></div>
    <div class="deck" id="homeDeck">${skel(1)}</div>
    <div class="chips">${MOODS.slice(0,8).map(m=>`<button class="chip" data-mood="${esc(m[1])}">${m[0]}</button>`).join("")}</div>
    <div id="homeRepeat"></div><div id="homeQuick"></div><div id="homeTrending"></div><div id="homeYt"></div><div id="homeNew"></div><div id="homeRadio"></div>`;
  $("#homeTune").onclick=()=>go("settings");
  view.querySelectorAll("[data-mood]").forEach(b=>b.onclick=()=>go("search",{q:b.dataset.mood}));
  // Bento deck: recent songs, else trending — big artwork cards like the Android FocusBentoHero
  (async()=>{
    let tracks=S.history.slice(0,10);
    if(tracks.length<3){try{const d=await saavn("/playlists?id=47599074&limit=12");tracks=(d.songs||[]).map(saavnTrack)}catch(e){}}
    if(!tracks.length)tracks=await Sources.saavn("top hindi songs").catch(()=>[]);
    const id=registerList("deck",tracks);const deck=$("#homeDeck");if(!deck)return;
    deck.innerHTML=tracks.map((t,i)=>{
      const loaded=cur&&trackKey(cur)===trackKey(t);
      return `<button class="deck-card ${loaded?"loaded":""}" data-play="${id}:${i}">
        <img src="${esc(t.art||FALLBACK_ART)}" alt="" onerror="this.src='${FALLBACK_ART}'">
        ${loaded?`<span class="deck-np"><span class="eq-bars"><i></i><i></i><i></i></span></span>`:""}
        <span class="deck-meta"><strong>${esc(t.title)}</strong><small>${esc(t.artist)}</small></span>
        <span class="deck-play">${ic(loaded&&curEl&&!curEl.paused?"pause":"play")}</span></button>`}).join("");
  })();
  const repeat=topTracks(5);
  if(repeat.length){const id=registerList("repeat",repeat);
    $("#homeRepeat").innerHTML=`<h2>On repeat</h2><p class="sub">Your most-played favorites</p>
      <div class="rows">${repeat.map((t,i)=>rowHtml(t,i,id).replace('<img','<span class="num">'+(i+1)+'</span><img')).join("")}</div>`}
  shelfSection($("#homeQuick"),"Quick picks","For your vibe right now",()=>Sources.saavn("arijit singh hits"));
  shelfSection($("#homeTrending"),"Trending in India","What India is playing",async()=>{
    try{const d=await saavn("/playlists?id=47599074&limit=20");const t=(d.songs||[]).map(saavnTrack);if(t.length)return t}catch(e){}
    return Sources.saavn("top hindi songs")});
  if(set.sources.youtube)shelfSection($("#homeYt"),"Trending on YouTube","Music trending in India",()=>ytTrending());
  shelfSection($("#homeNew"),"New releases","Latest releases and hits",()=>Sources.saavn("new hindi songs"));
  shelfSection($("#homeRadio"),"Live radio","Stations from Radio Browser",()=>Sources.radio("hindi"));
}
function renderExplore(){
  view.innerHTML=`<h1>Explore</h1>
    <div class="mood-grid">${MOODS.map(m=>`<button class="mood" data-mood="${esc(m[1])}"><i style="background:${m[2]}"></i>${m[0]}</button>`).join("")}</div>
    <div id="exCharts"></div><div id="exAudius"></div><div id="exArchive"></div><div id="exRadio"></div>`;
  view.querySelectorAll("[data-mood]").forEach(b=>b.onclick=()=>go("search",{q:b.dataset.mood}));
  shelfSection($("#exCharts"),"Top charts","Bollywood & Hindi hits",()=>Sources.saavn("top 50 hindi"));
  shelfSection($("#exAudius"),"Audius trending","Independent artists, full songs",async()=>{
    const d=await fetchJson("https://api.audius.co/v1/tracks/trending?app_name=UpZeWeb&limit=15");
    return(d.data||[]).map(t=>({id:t.id,title:t.title,artist:t.user?.name||"Audius",album:t.genre||"",art:t.artwork?.["480x480"]||"",dur:t.duration||0,source:"Audius",url:"https://api.audius.co/v1/tracks/"+t.id+"/stream?app_name=UpZeWeb",cors:true}))});
  shelfSection($("#exArchive"),"From the Archive","Free & public-domain audio",()=>Sources.archive("hindi film songs"));
  shelfSection($("#exRadio"),"Radio near you","Live stations, tap to play",()=>Sources.radio("india"));
}
let searchSeq=0;
function renderSearch(){
  const q=viewState.q||"";
  view.innerHTML=`<h1>Search</h1>
    <form class="searchbar" id="searchForm"><input id="searchInput" placeholder="Songs, artists, albums, radio…" value="${esc(q)}" autocomplete="off">
    <button type="button" id="voiceBtn" title="Voice search">${ic("mic")}</button><button type="submit" title="Search">${ic("search")}</button></form>
    <div class="chips" id="searchSuggest"></div>
    <div class="chips" id="srcChips">
      <button class="chip active" data-src="all">All sources</button>
      ${set.sourceOrder.filter(k=>set.sources[k]).map(k=>`<button class="chip" data-src="${k}">${SOURCE_LABEL[k]}</button>`).join("")}
    </div>
    <div id="searchBody">${q?skel(6):searchHomeHtml()}</div>`;
  const input=$("#searchInput");
  $("#searchForm").onsubmit=e=>{e.preventDefault();doSearch(input.value.trim(),"all")};
  let deb,sugDeb,sugSeq=0;
  input.oninput=()=>{
    const q=input.value.trim();
    clearTimeout(deb);deb=setTimeout(()=>{if(q.length>1)doSearch(q,viewState.src||"all")},550);
    clearTimeout(sugDeb);sugDeb=setTimeout(async()=>{
      const box=$("#searchSuggest");if(!box)return;
      if(q.length<2||!set.sources.youtube){box.innerHTML="";return}
      const seq=++sugSeq,list=await ytSuggestions(q);
      if(seq!==sugSeq||input.value.trim()!==q)return;
      const b2=$("#searchSuggest");if(!b2)return;
      b2.innerHTML=list.slice(0,6).map(s=>`<button class="chip" data-sug="${esc(s)}">${esc(s)}</button>`).join("");
      b2.querySelectorAll("[data-sug]").forEach(c=>c.onclick=()=>{input.value=c.dataset.sug;b2.innerHTML="";doSearch(c.dataset.sug,viewState.src||"all")});
    },350);
  };
  $("#voiceBtn").onclick=()=>{
    const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
    if(!SR){toast("Voice search isn't supported in this browser");return}
    const r=new SR();r.lang="hi-IN";r.onresult=e=>{input.value=e.results[0][0].transcript;doSearch(input.value,"all")};
    r.onerror=()=>toast("Couldn't hear that — try again");r.start();toast("Listening…");
  };
  $$("#srcChips .chip").forEach(c=>c.onclick=()=>{
    $$("#srcChips .chip").forEach(x=>x.classList.remove("active"));c.classList.add("active");
    viewState.src=c.dataset.src;if(input.value.trim())doSearch(input.value.trim(),c.dataset.src);
  });
  bindSearchHome();
  if(q)doSearch(q,viewState.src||"all");
  else setTimeout(()=>input.focus(),50);
}
function searchHomeHtml(){
  const hist=S.searchHistory.slice(0,8);
  return `${hist.length?`<h2>Recent searches</h2><div class="chips">${hist.map(h=>`<button class="chip" data-hist="${esc(h)}">${esc(h)}</button>`).join("")}</div>`:""}
    <h2>Browse moods</h2><div class="mood-grid">${MOODS.slice(0,8).map(m=>`<button class="mood" data-mood="${esc(m[1])}"><i style="background:${m[2]}"></i>${m[0]}</button>`).join("")}</div>`;
}
function bindSearchHome(){
  view.querySelectorAll("[data-hist]").forEach(b=>b.onclick=()=>{$("#searchInput").value=b.dataset.hist;doSearch(b.dataset.hist,"all")});
  view.querySelectorAll("[data-mood]").forEach(b=>b.onclick=()=>{$("#searchInput").value=b.dataset.mood;doSearch(b.dataset.mood,"all")});
}
async function doSearch(q,src){
  if(!q)return;
  const seq=++searchSeq;viewState.q=q;
  S.searchHistory=[q,...S.searchHistory.filter(h=>h!==q)].slice(0,20);save();
  const body=$("#searchBody");if(!body)return;body.innerHTML=skel(6);
  const keys=src==="all"?set.sourceOrder.filter(k=>set.sources[k]):[src];
  const jobs=keys.map(k=>Sources[k](q).then(t=>({k,t})).catch(()=>({k,t:[]})));
  if(set.subsonic.url)jobs.push(Sources.subsonic(q).then(t=>({k:"subsonic",t})).catch(()=>({k:"subsonic",t:[]})));
  if(set.jellyfin.url)jobs.push(Sources.jellyfin(q).then(t=>({k:"jellyfin",t})).catch(()=>({k:"jellyfin",t:[]})));
  const extra=(src==="all"&&set.sources.saavn)?Promise.all([
    saavn("/search/albums?query="+encodeURIComponent(q)+"&limit=8").catch(()=>({results:[]})),
    saavn("/search/artists?query="+encodeURIComponent(q)+"&limit=8").catch(()=>({results:[]})),
    saavn("/search/playlists?query="+encodeURIComponent(q)+"&limit=8").catch(()=>({results:[]}))
  ]):Promise.resolve(null);
  const[results,cat]=await Promise.all([Promise.all(jobs),extra]);
  if(seq!==searchSeq||currentTab!=="search")return;
  let html="";
  const all=results.flatMap(r=>r.t);
  if(!all.length&&!cat)html=empty("♪","No results for “"+q+"” — try another spelling");
  if(cat){
    const[albums,artists,playlists]=cat;
    const catCard=(kind,x)=>`<button class="card" data-cat="${kind}:${esc(x.id)}" data-name="${esc(decodeHtml(x.name))}" data-art="${esc(bestImg(x.image))}">
      <img src="${esc(bestImg(x.image)||FALLBACK_ART)}" alt="" loading="lazy" onerror="this.src='${FALLBACK_ART}'">
      <strong>${esc(decodeHtml(x.name))}</strong><small>${kind}${x.year?" · "+x.year:""}</small></button>`;
    const qWords=q.toLowerCase().split(/\s+/).filter(w=>w.length>2);
    artists.results=(artists.results||[]).filter(x=>qWords.some(w=>decodeHtml(x.name).toLowerCase().includes(w)));
    if(artists.results.length)html+=`<h2>Artists</h2><div class="shelf">${artists.results.map(x=>catCard("artist",x)).join("")}</div>`;
    if(albums.results?.length)html+=`<h2>Albums</h2><div class="shelf">${albums.results.map(x=>catCard("album",x)).join("")}</div>`;
    if(playlists.results?.length)html+=`<h2>Playlists</h2><div class="shelf">${playlists.results.map(x=>catCard("playlist",x)).join("")}</div>`;
  }
  for(const{k,t}of results){
    if(!t.length)continue;
    const id=registerList(uid(),t);
    html+=`<h2>${esc(SOURCE_LABEL[k]||(k==="subsonic"?"My server":"Jellyfin"))}</h2><div class="rows">${t.map((x,i)=>rowHtml(x,i,id)).join("")}</div>`;
  }
  body.innerHTML=html||empty("♪","No results for “"+q+"”");
  body.querySelectorAll("[data-cat]").forEach(b=>b.onclick=()=>{
    const[kind,id]=b.dataset.cat.split(":");go("detail",{kind,id,name:b.dataset.name,art:b.dataset.art})});
}
async function renderDetail(){
  const{kind,id,name,art}=viewState;
  view.innerHTML=`<button class="btn ghost small" id="backBtn">Back</button>
    <div class="detail-head"><img src="${esc(art||FALLBACK_ART)}" onerror="this.src='${FALLBACK_ART}'" alt="">
    <div><p class="eyebrow">${esc(kind)}</p><h1>${esc(name)}</h1><p class="sub" id="detailSub">Loading…</p>
    <button class="btn" id="detailPlay">Play</button> <button class="btn ghost" id="detailShuffle">⇄ Shuffle</button></div></div>
    <div id="detailBody">${skel(6)}</div>`;
  $("#backBtn").onclick=()=>go("search",{q:viewState.q||""});
  let tracks=[];
  try{
    if(kind==="album"){const d=await saavn("/albums?id="+encodeURIComponent(id));tracks=(d.songs||[]).map(saavnTrack)}
    else if(kind==="playlist"){const d=await saavn("/playlists?id="+encodeURIComponent(id)+"&limit=50");tracks=(d.songs||[]).map(saavnTrack)}
    else if(kind==="artist"){const d=await saavn("/artists/"+encodeURIComponent(id)+"/songs?page=0&sortBy=popularity&sortOrder=desc");tracks=(d.songs||[]).map(saavnTrack)}
  }catch(e){}
  const lid=registerList(uid(),tracks);
  $("#detailSub").textContent=tracks.length?tracks.length+" songs":"Couldn't load songs";
  $("#detailBody").innerHTML=tracks.length?`<div class="rows">${tracks.map((t,i)=>rowHtml(t,i,lid)).join("")}</div>`:empty("♪","No songs found");
  $("#detailPlay").onclick=()=>tracks.length&&playFromList(tracks,0);
  $("#detailShuffle").onclick=()=>{set.shuffle=true;save();tracks.length&&playFromList(tracks,Math.floor(Math.random()*tracks.length))};
}

function topTracks(n,since=0){
  const map=new Map();
  for(const p of S.plays){if(p.at<since)continue;const e=map.get(p.k)||{...p,count:0};e.count++;map.set(p.k,e)}
  return[...map.values()].sort((a,b)=>b.count-a.count).slice(0,n)
    .map(p=>S.history.find(h=>trackKey(h)===p.k)||{id:p.k.split(":").slice(1).join(":"),title:p.title,artist:p.artist,art:p.art,source:p.k.split(":")[0],dur:0});
}
function renderLibrary(){
  view.innerHTML=`<h1>Library</h1>
    <div class="lib-tiles">
      <button class="tile" data-nav="collection" data-arg='{"kind":"liked"}'><span class="ticon">${ic("heart")}</span><strong>Liked songs</strong><small>${S.liked.length} songs</small></button>
      <button class="tile" data-nav="collection" data-arg='{"kind":"history"}'><span class="ticon">${ic("history")}</span><strong>History</strong><small>${S.history.length} played</small></button>
      <button class="tile" data-nav="collection" data-arg='{"kind":"downloads"}'><span class="ticon">${ic("down")}</span><strong>Downloads</strong><small>Offline songs</small></button>
      <button class="tile" id="deviceTile"><span class="ticon">${ic("folder")}</span><strong>On this device</strong><small>Play your own files</small></button>
      <button class="tile" data-nav="stats"><span class="ticon">${ic("stats")}</span><strong>Your stats</strong><small>Wrapped, anytime</small></button>
      <button class="tile" id="queuesTile"><span class="ticon">${ic("queue")}</span><strong>Queues</strong><small>${S.queues.length} of 10</small></button>
    </div>
    <h2>Playlists</h2><p class="sub">Made by you, saved in this browser</p>
    <button class="btn ghost small" id="newPlaylist">New playlist</button>
    <div class="rows" style="margin-top:10px">
    ${S.playlists.map((p,i)=>`<div class="row"><img src="${esc(p.tracks[0]?.art||FALLBACK_ART)}" onerror="this.src='${FALLBACK_ART}'" alt="">
      <button class="meta" data-pl-open="${i}" style="text-align:left;padding:0"><strong>${esc(p.name)}</strong><small>${p.tracks.length} songs</small></button>
      <button class="dots" data-pl-menu="${i}">${ic("more")}</button></div>`).join("")||empty("♪","No playlists yet — tap New playlist")}
    </div>`;
  $("#newPlaylist").onclick=()=>{const name=prompt("Playlist name");if(name){S.playlists.push({id:uid(),name,tracks:[]});save();render()}};
  $("#deviceTile").onclick=()=>$("#filePicker").click();
  $("#queuesTile").onclick=queuesSheet;
  view.querySelectorAll("[data-pl-open]").forEach(b=>b.onclick=()=>go("collection",{kind:"playlist",index:+b.dataset.plOpen}));
  view.querySelectorAll("[data-pl-menu]").forEach(b=>b.onclick=()=>{
    const p=S.playlists[+b.dataset.plMenu];
    openSheet(`<h2>${esc(p.name)}</h2>
      <button class="sheet-item" data-a="play">Play</button>
      <button class="sheet-item" data-a="rename">✎ Rename</button>
      <button class="sheet-item" data-a="delete">🗑 Delete playlist</button>`);
    $("#sheetCard").onclick=e=>{const a=e.target.closest("[data-a]")?.dataset.a;if(!a)return;closeSheet();
      if(a==="play"&&p.tracks.length)playFromList(p.tracks,0);
      if(a==="rename"){const n=prompt("New name",p.name);if(n){p.name=n;save();render()}}
      if(a==="delete"&&confirm("Delete playlist “"+p.name+"”?")){S.playlists=S.playlists.filter(x=>x!==p);save();render()}};
  });
}
function queuesSheet(){
  openSheet(`<h2>Queues</h2><p class="sub">Up to 10 named queues, each keeps its own songs and position.</p>
    ${S.queues.map(q=>`<button class="sheet-item" data-q="${q.id}">${q.id===S.activeQueue?"●":"○"} ${esc(q.name)} <small style="color:var(--muted)">${q.tracks.length} songs</small></button>`).join("")}
    <button class="sheet-item" data-q="new">＋ New queue</button>
    <button class="sheet-item" data-q="savepl">Save current queue as playlist</button>`);
  $("#sheetCard").onclick=e=>{
    const id=e.target.closest("[data-q]")?.dataset.q;if(!id)return;
    if(id==="new"){if(S.queues.length>=10){toast("Maximum 10 queues");return}
      const name=prompt("Queue name");if(!name)return;
      const q={id:uid(),name,tracks:[],index:-1};S.queues.push(q);S.activeQueue=q.id}
    else if(id==="savepl"){const q=queue();if(q.tracks.length){S.playlists.push({id:uid(),name:q.name,tracks:[...q.tracks]});toast("Saved as playlist")}}
    else S.activeQueue=id;
    save();closeSheet();if(currentTab==="library")render();
  };
}
async function renderCollection(){
  const{kind,index}=viewState;
  let title="",tracks=[];
  if(kind==="liked"){title="Liked songs";tracks=S.liked}
  if(kind==="history"){title="History";tracks=S.history}
  if(kind==="playlist"){const p=S.playlists[index];title=p?p.name:"Playlist";tracks=p?p.tracks:[]}
  if(kind==="downloads"){title="Downloads";view.innerHTML=`<button class="btn ghost small" onclick="go('library')">Library</button><h1>${title}</h1>${skel(4)}`;
    tracks=await downloadedTracks()}
  const id=registerList(uid(),tracks);
  view.innerHTML=`<button class="btn ghost small" id="backLib">Library</button>
    <div class="detail-head"><img src="${esc(tracks[0]?.art||FALLBACK_ART)}" onerror="this.src='${FALLBACK_ART}'" alt="">
    <div><h1>${esc(title)}</h1><p class="sub">${tracks.length} songs</p>
    <button class="btn" id="colPlay">Play</button> <button class="btn ghost" id="colShuffle">⇄ Shuffle</button></div></div>
    ${tracks.length?`<div class="rows">${tracks.map((t,i)=>rowHtml(t,i,id)).join("")}</div>`
      :empty("♪",kind==="downloads"?"No downloads yet — use ⬇ on any song":"Nothing here yet")}`;
  $("#backLib").onclick=()=>go("library");
  $("#colPlay").onclick=()=>tracks.length&&playFromList(tracks,0);
  $("#colShuffle").onclick=()=>{set.shuffle=true;save();tracks.length&&playFromList(tracks,Math.floor(Math.random()*tracks.length))};
}
function renderStats(){
  const range=viewState.range||"all";
  const since=range==="week"?Date.now()-7*864e5:range==="month"?Date.now()-30*864e5:range==="year"?Date.now()-365*864e5:0;
  const plays=S.plays.filter(p=>p.at>=since);
  const days=new Set(plays.map(p=>new Date(p.at).toDateString()));
  let streak=0;const dayMs=864e5;let d=new Date();d.setHours(0,0,0,0);
  const daySet=new Set(S.plays.map(p=>{const x=new Date(p.at);x.setHours(0,0,0,0);return x.getTime()}));
  if(!daySet.has(d.getTime()))d=new Date(d.getTime()-dayMs);
  while(daySet.has(d.getTime())){streak++;d=new Date(d.getTime()-dayMs)}
  const artists=new Map();plays.forEach(p=>{const a=(p.artist||"").split(",")[0];artists.set(a,(artists.get(a)||0)+1)});
  const topArtist=[...artists.entries()].sort((a,b)=>b[1]-a[1])[0];
  const hours=new Array(24).fill(0);plays.forEach(p=>hours[new Date(p.at).getHours()]++);
  const favHour=hours.indexOf(Math.max(...hours));
  const top=topTracks(10,since);const id=registerList(uid(),top);
  view.innerHTML=`<button class="btn ghost small" id="backLib">Library</button>
    <h1>Your stats</h1><p class="sub">Wrapped, anytime</p>
    <div class="chips">${[["week","Week"],["month","Month"],["year","Year"],["all","All time"]].map(([k,l])=>
      `<button class="chip ${range===k?"active":""}" data-range="${k}">${l}</button>`).join("")}</div>
    <div class="stat-grid">
      <div class="stat"><b>${plays.length}</b><small>Total plays</small></div>
      <div class="stat"><b>${days.size}</b><small>Listening days</small></div>
      <div class="stat"><b>${streak} 🔥</b><small>Day streak</small></div>
      <div class="stat"><b>${esc(topArtist?topArtist[0]:"—")}</b><small>Top artist${topArtist?" · "+topArtist[1]+" plays":""}</small></div>
      <div class="stat"><b>${plays.length?((favHour%12)||12)+" "+(favHour<12?"AM":"PM"):"—"}</b><small>Favourite time</small></div>
      <div class="stat"><b>${S.liked.length}</b><small>Liked songs</small></div>
    </div>
    <h2>Top songs</h2>
    ${top.length?`<div class="rows">${top.map((t,i)=>rowHtml(t,i,id)).join("")}</div>`:empty("♪","Play some music and your stats will grow here")}`;
  $("#backLib").onclick=()=>go("library");
  view.querySelectorAll("[data-range]").forEach(b=>b.onclick=()=>{viewState.range=b.dataset.range;render()});
}

function eqHtml(){
  return `<div class="chips">${Object.keys(EQ_PRESETS).map(p=>`<button class="chip ${set.eqPreset===p?"active":""}" data-eqpreset="${p}">${p}</button>`).join("")}</div>
  <div class="eq-wrap">${EQ_FREQS.map((f,i)=>`<div class="eq-band"><b id="eqVal${i}">${set.eqBands[i]>0?"+":""}${set.eqBands[i]}</b>
    <input type="range" min="-12" max="12" step="1" value="${set.eqBands[i]}" data-eq="${i}" aria-label="${f} Hz">
    <small>${f>=1000?f/1000+"k":f}</small></div>`).join("")}</div>
  <div class="set-group">
    ${sliderRow("Preamp","Auto headroom gain","preamp",-12,12,set.preamp," dB")}
    ${sliderRow("Bass boost","","bass",0,12,set.bass," dB")}
    ${sliderRow("Stereo widener","","widener",0,100,Math.round(set.widener*100),"%")}
    ${sliderRow("3D Sound","Headphone spatial movement — not Atmos","spatial",0,100,Math.round(set.spatial*100),"%")}
    ${switchRow("Peak limiter","Stops clipping at high EQ","limiter",set.limiter)}
    ${switchRow("EQ on","A/B bypass when off","eqOn",set.eqOn)}
  </div>
  <p class="sub">EQ applies to JioSaavn, Audius, Archive, Jamendo, downloads and your files. Live radio and previews play direct (browser security), so EQ can't touch those streams.</p>`;
}
function sliderRow(label,sub,key,min,max,val,unit){
  return `<div class="set-row"><div><strong>${label}</strong>${sub?`<small>${sub}</small>`:""}</div>
    <span style="display:flex;gap:10px;align-items:center"><input type="range" min="${min}" max="${max}" value="${val}" data-setslider="${key}" style="width:130px">
    <b data-setval="${key}">${val}${unit||""}</b></span></div>`;
}
function switchRow(label,sub,key,on){
  return `<div class="set-row"><div><strong>${label}</strong>${sub?`<small>${sub}</small>`:""}</div>
    <button class="switch ${on?"on":""}" data-switch="${key}" aria-label="${label}"></button></div>`;
}
function bindSoundControls(root){
  root.querySelectorAll("[data-eq]").forEach(inp=>{
    const paint=()=>inp.style.setProperty("--fill",((inp.value+12)/24*100)+"%");paint();
    inp.oninput=()=>{set.eqBands[+inp.dataset.eq]=+inp.value;set.eqPreset="Custom";paint();
      const v=$("#eqVal"+inp.dataset.eq);if(v)v.textContent=(inp.value>0?"+":"")+inp.value;applySound();save()};
  });
  root.querySelectorAll("[data-eqpreset]").forEach(b=>b.onclick=()=>{
    set.eqPreset=b.dataset.eqpreset;set.eqBands=[...EQ_PRESETS[b.dataset.eqpreset]];applySound();save();render();refreshPane()});
  root.querySelectorAll("[data-setslider]").forEach(inp=>{
    const key=inp.dataset.setslider;
    inp.oninput=()=>{let v=+inp.value;
      if(key==="widener"||key==="spatial")set[key]=v/100;else set[key]=v;
      const lab=root.querySelector(`[data-setval="${key}"]`);if(lab)lab.textContent=v+(key==="preamp"||key==="bass"?" dB":"%");
      applySound();save()};
  });
  root.querySelectorAll("[data-switch]").forEach(b=>b.onclick=()=>{
    const k=b.dataset.switch;set[k]=!set[k];b.classList.toggle("on",set[k]);applySound();save()});
}
function renderSettings(){
  view.innerHTML=`<h1>Settings</h1>
  <h2>Appearance</h2><div class="set-group">
    <div class="set-row"><div><strong>Theme</strong><small>Dark, Light, Pure black, Monochrome</small></div>
      <span class="chips" style="padding:0">${["dark","light","black","mono"].map(t=>`<button class="chip ${!set.preset&&set.theme===t?"active":""}" data-theme="${t}">${t[0].toUpperCase()+t.slice(1)}</button>`).join("")}</span></div>
    <div class="set-row"><div><strong>Theme presets</strong><small>8 curated looks, like the Android app</small></div></div>
    <div class="chips">${Object.keys(PRESETS).map(p=>`<button class="chip ${set.preset===p?"active":""}" data-preset="${p}">${p}</button>`).join("")}</div>
    <div class="set-row"><div><strong>Accent colour</strong><small>12 swatches or your own hex</small></div></div>
    <div class="swatches">${ACCENTS.map(c=>`<button class="swatch ${set.accent===c?"active":""}" data-accent="${c}" style="background:${c}" aria-label="${c}"></button>`).join("")}
      <input type="color" id="accentHex" value="${set.accent}" style="width:44px;height:44px;padding:2px;border-radius:50%"></div>
    ${sliderRow("Corner roundness","","corner",50,150,Math.round(set.corner*100),"%")}
    ${sliderRow("Text size","","textScale",85,115,Math.round(set.textScale*100),"%")}
    <div class="set-row"><div><strong>Player artwork</strong><small>Aura player cover shape</small></div>
      <span class="chips" style="padding:0">${["square","circle","vinyl"].map(s=>`<button class="chip ${set.artShape===s?"active":""}" data-artshape="${s}">${s[0].toUpperCase()+s.slice(1)}</button>`).join("")}</span></div>
  </div>
  <h2>Playback</h2><div class="set-group">
    <div class="set-row"><div><strong>Stream quality</strong><small>JioSaavn AAC bitrate</small></div>
      <span class="chips" style="padding:0">${[96,160,320].map(q=>`<button class="chip ${set.quality===q?"active":""}" data-quality="${q}">${q} kbps</button>`).join("")}</span></div>
    ${sliderRow("Crossfade","0 = gapless switch","crossfade",0,12,set.crossfade," s")}
    ${switchRow("Infinite play","Keep playing related songs when the queue ends","autoplay",set.autoplay)}
    ${switchRow("Motion Lyrics","Big beat-reactive lyric line in the player","motionLyrics",set.motionLyrics)}
  </div>
  <h2>Sound engine</h2>${eqHtml()}
  <h2>Sources</h2><div class="set-group" id="sourceRows">
    ${set.sourceOrder.map((k,i)=>`<div class="set-row"><div><strong>${SOURCE_LABEL[k]}</strong><small>${k==="saavn"?"Full catalogue, up to 320 kbps":k==="youtube"?"Songs via Invidious (Piped fallback) — EQ/download not available on YT streams":k==="itunes"?"30-second previews only":k==="jamendo"?"Needs your free client_id below":"Official / open catalogue"}</small></div>
      <span style="display:flex;gap:6px;align-items:center">
      <button class="icon-btn" data-src-up="${i}" aria-label="Move up">↑</button>
      <button class="switch ${set.sources[k]?"on":""}" data-src-toggle="${k}" aria-label="${SOURCE_LABEL[k]}"></button></span></div>`).join("")}
    <div class="set-row"><div><strong>Jamendo client_id</strong><small>Free from developer.jamendo.com</small></div>
      <input id="jamendoId" placeholder="client_id" value="${esc(set.jamendoId)}" style="width:170px"></div>
  </div>
  <h2>Your own server</h2><div class="set-group">
    <div class="set-row"><div><strong>Subsonic / Navidrome</strong><small>Server URL, username, password — stored only in this browser</small></div></div>
    <div style="display:grid;gap:10px;padding-bottom:14px">
      <input id="subUrl" placeholder="https://music.example.com" value="${esc(set.subsonic.url)}">
      <input id="subUser" placeholder="Username" value="${esc(set.subsonic.user)}">
      <input id="subPass" type="password" placeholder="Password" value="${esc(set.subsonic.pass)}">
      <button class="btn ghost small" id="subSave">Save Subsonic</button></div>
    <div class="set-row"><div><strong>Jellyfin</strong><small>Server URL + API key — stored only in this browser</small></div></div>
    <div style="display:grid;gap:10px;padding-bottom:14px">
      <input id="jelUrl" placeholder="https://jellyfin.example.com" value="${esc(set.jellyfin.url)}">
      <input id="jelKey" type="password" placeholder="API key" value="${esc(set.jellyfin.apiKey)}">
      <button class="btn ghost small" id="jelSave">Save Jellyfin</button></div>
  </div>
  <h2>Backup</h2><div class="set-group">
    <div class="set-row"><div><strong>Export backup</strong><small>Liked, playlists, history, stats, settings (JSON)</small></div>
      <button class="btn ghost small" id="exportBtn">Export</button></div>
    <div class="set-row"><div><strong>Import backup</strong><small>Restore an UpZe Web backup file</small></div>
      <button class="btn ghost small" id="importBtn">Import</button></div>
  </div>
  <h2>About</h2><div class="set-group">
    <div class="set-row"><div><strong>UpZe Web</strong><small>Browser port of the UpZe Android app by Ravi. No ads, no account, no telemetry — everything is saved in your browser.</small></div></div>
    <div class="set-row"><div><strong>Android app</strong><small>Full Kotlin app with YouTube Music, downloads, widgets & more</small></div>
      <a class="btn ghost small" href="https://github.com/kulana121-bit/UpZe-music" target="_blank" rel="noopener">GitHub</a></div>
    <div class="set-row"><div><strong>Web limits (honest)</strong><small>YouTube Music & Spotify streaming, Android Auto, home widgets, USB-DAC bit-perfect and song recognition need the Android app — browsers block them (CORS / sign-in cookies / OS APIs). Everything else here really plays.</small></div></div>
  </div>`;
  view.querySelectorAll("[data-theme]").forEach(b=>b.onclick=()=>{set.theme=b.dataset.theme;set.preset="";applyTheme();save();render()});
  view.querySelectorAll("[data-preset]").forEach(b=>b.onclick=()=>{set.preset=set.preset===b.dataset.preset?"":b.dataset.preset;applyTheme();save();render()});
  view.querySelectorAll("[data-accent]").forEach(b=>b.onclick=()=>{set.accent=b.dataset.accent;set.accentCustom=true;set.preset="";applyTheme();save();render()});
  $("#accentHex").oninput=e=>{set.accent=e.target.value;set.accentCustom=true;set.preset="";applyTheme();save()};
  view.querySelectorAll("[data-artshape]").forEach(b=>b.onclick=()=>{set.artShape=b.dataset.artshape;save();render();updateNowPlaying()});
  view.querySelectorAll("[data-quality]").forEach(b=>b.onclick=()=>{set.quality=+b.dataset.quality;save();render();toast("Quality "+set.quality+" kbps")});
  view.querySelectorAll("[data-src-toggle]").forEach(b=>b.onclick=()=>{const k=b.dataset.srcToggle;set.sources[k]=!set.sources[k];b.classList.toggle("on",set.sources[k]);save()});
  view.querySelectorAll("[data-src-up]").forEach(b=>b.onclick=()=>{const i=+b.dataset.srcUp;if(i>0){[set.sourceOrder[i-1],set.sourceOrder[i]]=[set.sourceOrder[i],set.sourceOrder[i-1]];save();render()}});
  $("#jamendoId").onchange=e=>{set.jamendoId=e.target.value.trim();if(set.jamendoId)set.sources.jamendo=true;save();toast("Jamendo saved")};
  $("#subSave").onclick=()=>{set.subsonic={url:$("#subUrl").value.trim(),user:$("#subUser").value.trim(),pass:$("#subPass").value};save();toast("Subsonic saved — search to test")};
  $("#jelSave").onclick=()=>{set.jellyfin={url:$("#jelUrl").value.trim(),userId:"",apiKey:$("#jelKey").value.trim()};save();toast("Jellyfin saved — search to test")};
  $("#exportBtn").onclick=()=>{
    const blob=new Blob([JSON.stringify({app:"UpZeWeb",version:1,exportedAt:new Date().toISOString(),data:S},null,2)],{type:"application/json"});
    const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="upze-web-backup.json";a.click()};
  $("#importBtn").onclick=()=>$("#importPicker").click();
  // appearance sliders reuse data-setslider with % scaling
  view.querySelectorAll('[data-setslider="corner"],[data-setslider="textScale"],[data-setslider="crossfade"]').forEach(inp=>{
    inp.oninput=()=>{const k=inp.dataset.setslider;set[k]=k==="crossfade"?+inp.value:+inp.value/100;
      const lab=view.querySelector(`[data-setval="${k}"]`);if(lab)lab.textContent=inp.value+(k==="crossfade"?" s":"%");
      applyTheme();save()};
  });
  bindSoundControls(view);
}

/* ---------- now playing UI ---------- */
let pane="";
function updateNowPlaying(){
  if(!cur)return;
  $("#miniPlayer").classList.remove("hidden");
  $("#miniArt").src=cur.art||FALLBACK_ART;$("#miniTitle").textContent=cur.title;$("#miniArtist").textContent=cur.artist;
  $("#playerArt").src=cur.art||FALLBACK_ART;$("#playerTitle").textContent=cur.title;
  $("#playerArtist").textContent=cur.artist+(cur.album?" · "+cur.album:"");
  $("#playerSource").textContent=cur.source;
  $("#qualityBadge").textContent=cur.live?"LIVE":cur.source==="JioSaavn"?(Math.min(set.quality,320)+" kbps AAC"):cur.source==="YouTube"?"YouTube audio":cur.source;
  $("#artWrap").className=set.artShape==="square"?"":set.artShape;
  const bg=$("#bgArt");
  if(cur.art){bg.style.backgroundImage=`url("${cur.art}")`;bg.classList.add("has-art");dynamicAccent(cur.art)}
  document.title="▶ "+cur.title+" — UpZe Web";
  if("mediaSession"in navigator){
    navigator.mediaSession.metadata=new MediaMetadata({title:cur.title,artist:cur.artist,album:cur.album||"UpZe",
      artwork:cur.art?[{src:cur.art,sizes:"500x500"}]:[]});
    navigator.mediaSession.setActionHandler("play",togglePlay);
    navigator.mediaSession.setActionHandler("pause",togglePlay);
    navigator.mediaSession.setActionHandler("nexttrack",()=>next());
    navigator.mediaSession.setActionHandler("previoustrack",prev);
  }
  syncPlayUI();loadLyrics(cur);refreshPane();
}

/* Dynamic colour from artwork, like the Android app (dynamicColor on by default):
   average the cover, soften it toward the periwinkle family, use as accent. */
let dynFor="";
function dynamicAccent(url){
  if(set.accentCustom||set.preset||set.theme==="light"||dynFor===url)return;dynFor=url;
  const img=new Image();img.crossOrigin="anonymous";
  img.onload=()=>{try{
    const c=document.createElement("canvas");c.width=c.height=24;
    const x=c.getContext("2d");x.drawImage(img,0,0,24,24);
    const d=x.getImageData(0,0,24,24).data;let r=0,g=0,b=0,n=0;
    for(let i=0;i<d.length;i+=4){const mx=Math.max(d[i],d[i+1],d[i+2]),mn=Math.min(d[i],d[i+1],d[i+2]);
      if(mx<40||mx>245)continue;const w=1+(mx-mn)/128;r+=d[i]*w;g+=d[i+1]*w;b+=d[i+2]*w;n+=w}
    if(!n)return;r/=n;g/=n;b/=n;
    // soften: lift toward pastel so it reads on graphite, keep hue
    const lift=v=>Math.round(v+(255-v)*0.45);
    const hex="#"+[lift(r),lift(g),lift(b)].map(v=>v.toString(16).padStart(2,"0")).join("");
    document.documentElement.style.setProperty("--accent",hex);
    document.documentElement.style.setProperty("--accent2",hex);
  }catch(e){}};
  img.src=url;
}
function syncPlayUI(){
  const playing=curEl&&!curEl.paused;
  $("#miniPlay").innerHTML=ic(playing?"pause":"play");
  $("#btnPlay").innerHTML=ic(playing?"pause":"play");
  $("#btnPlay").classList.toggle("playing",!!playing);
  $("#artWrap").classList.toggle("paused",!playing);
  const like=cur&&isLiked(cur);
  $("#playerLike").classList.toggle("liked",!!like);
  $("#btnShuffle").classList.toggle("on",set.shuffle);
  $("#btnRepeat").classList.toggle("on",set.repeat>0);
  $("#btnRepeat").style.opacity=set.repeat===2?"1":"";$("#btnRepeat").title=set.repeat===2?"Repeat one":"Repeat";
  if(!playing&&cur)document.title=cur.title+" — UpZe Web";
}
function openPlayer(){if(cur)$("#playerSheet").classList.remove("hidden")}
function closePlayer(){$("#playerSheet").classList.add("hidden")}
function refreshPane(){
  const el=$("#playerPane");if(!el)return;
  $$(".player-chips button").forEach(b=>b.classList.toggle("active",b.dataset.pane===pane));
  if(!pane){el.innerHTML="";return}
  if(pane==="lyrics")el.innerHTML=lyricsHtml();
  if(pane==="queue")el.innerHTML=queueHtml();
  if(pane==="related"){el.innerHTML=skel(4);relatedTracks(cur).then(list=>{
    if(pane!=="related")return;const id=registerList(uid(),list);
    el.innerHTML=list.length?`<div class="rows">${list.map((t,i)=>rowHtml(t,i,id)).join("")}</div>`:empty("♪","No related songs found")})}
  if(pane==="sleep")el.innerHTML=`<div class="chips">${[5,10,15,30,45,60].map(m=>`<button class="chip" data-sleep="${m}">${m} min</button>`).join("")}
    <button class="chip" data-sleep="0">Off</button></div><p class="sub">Music fades and stops when the timer ends.</p>`;
  if(pane==="sound")el.innerHTML=eqHtml();
  bindPane(el);
}
function queueHtml(){
  const q=queue();
  return `<div style="display:flex;justify-content:space-between;align-items:center">
    <strong>${esc(q.name)}</strong><span><button class="btn ghost small" id="queueSwitch">Queues</button>
    <button class="btn ghost small" id="queueClear">Clear</button></span></div>
    <div class="rows">${q.tracks.map((t,i)=>`<div class="row ${i===q.index?"playing":""}">
      <img src="${esc(t.art||FALLBACK_ART)}" onerror="this.src='${FALLBACK_ART}'" alt="">
      <button class="meta" data-qjump="${i}" style="text-align:left;padding:0"><strong>${esc(t.title)}</strong><small>${esc(t.artist)}</small></button>
      <button class="dots" data-qup="${i}" aria-label="Move up">${ic("expand")}</button>
      <button class="dots" data-qdel="${i}" aria-label="Remove">${ic("close")}</button></div>`).join("")||empty("♪","Queue is empty")}</div>`;
}
function bindPane(el){
  el.querySelectorAll("[data-sleep]").forEach(b=>b.onclick=()=>{
    const m=+b.dataset.sleep;sleepAt=m?Date.now()+m*60000:0;updateSleepBadge();
    toast(m?"Sleep timer: "+m+" minutes 🌙":"Sleep timer off")});
  el.querySelectorAll("[data-qjump]").forEach(b=>b.onclick=()=>{const q=queue();q.index=+b.dataset.qjump;save();playTrack(q.tracks[q.index])});
  el.querySelectorAll("[data-qdel]").forEach(b=>b.onclick=()=>{const q=queue();q.tracks.splice(+b.dataset.qdel,1);save();refreshPane()});
  el.querySelectorAll("[data-qup]").forEach(b=>b.onclick=()=>{const q=queue(),i=+b.dataset.qup;
    if(i>0){[q.tracks[i-1],q.tracks[i]]=[q.tracks[i],q.tracks[i-1]];if(q.index===i)q.index=i-1;save();refreshPane()}});
  const qs=el.querySelector("#queueSwitch");if(qs)qs.onclick=queuesSheet;
  const qc=el.querySelector("#queueClear");if(qc)qc.onclick=()=>{const q=queue();q.tracks=cur?[cur]:[];q.index=cur?0:-1;save();refreshPane()};
  el.querySelectorAll(".lyric-line").forEach(l=>l.onclick=()=>{if(curEl&&l.dataset.t)curEl.currentTime=+l.dataset.t});
  const off=el.querySelectorAll("[data-lyroff]");
  off.forEach(b=>b.onclick=()=>{set.lyricOffset=Math.max(-3,Math.min(3,set.lyricOffset+ +b.dataset.lyroff));save();refreshPane()});
  bindSoundControls(el);
}
function updateSleepBadge(){
  const b=$("#sleepBadge");
  if(sleepAt){b.classList.remove("hidden");b.textContent="🌙 "+Math.ceil((sleepAt-Date.now())/60000)+" min"}
  else b.classList.add("hidden");
}
setInterval(updateSleepBadge,20000);
/* lyrics via LRCLIB */
let lyricLines=[],lyricPlain="",lyricFor="";
async function loadLyrics(t){
  const key=trackKey(t);if(lyricFor===key)return;lyricFor=key;lyricLines=[];lyricPlain="";
  try{
    const artist=(t.artist||"").split(",")[0].trim();
    const clean=t.title.replace(/\s*\(.*?\)\s*/g,"").trim();
    let d=await fetchJson("https://lrclib.net/api/get?track_name="+encodeURIComponent(clean)+
      "&artist_name="+encodeURIComponent(artist)+(t.dur?"&duration="+Math.round(t.dur):"")).catch(()=>null);
    if(!d||(!d.syncedLyrics&&!d.plainLyrics)){
      const list=await fetchJson("https://lrclib.net/api/search?track_name="+encodeURIComponent(clean)+
        "&artist_name="+encodeURIComponent(artist)).catch(()=>[]);
      d=(list||[]).find(x=>x.syncedLyrics)||(list||[])[0]||null;
    }
    if(lyricFor!==key)return;
    if(d?.syncedLyrics){
      lyricLines=d.syncedLyrics.split("\n").map(line=>{
        const m=line.match(/\[(\d+):(\d+(?:\.\d+)?)\]\s*(.*)/);
        return m?{t:+m[1]*60+ +m[2],text:m[3]}:null}).filter(Boolean);
    }
    lyricPlain=d?.plainLyrics||"";
  }catch(e){}
  if(pane==="lyrics")refreshPane();
}
function lyricsHtml(){
  const tools=`<div style="display:flex;gap:8px;align-items:center;margin-bottom:8px">
    <button class="btn ghost small" data-lyroff="-0.5">−0.5s</button>
    <small style="color:var(--muted)">offset ${set.lyricOffset>0?"+":""}${set.lyricOffset}s</small>
    <button class="btn ghost small" data-lyroff="0.5">+0.5s</button>
    <small style="color:var(--muted)">via LRCLIB</small></div>`;
  if(lyricLines.length){
    if(set.motionLyrics)return tools+`<div class="lyric-line motion" id="motionLine">♪</div>`;
    return tools+lyricLines.map((l,i)=>`<div class="lyric-line" data-t="${l.t}" data-li="${i}">${esc(l.text)||"♪"}</div>`).join("");
  }
  if(lyricPlain)return tools+lyricPlain.split("\n").map(l=>`<div class="lyric-line" style="cursor:default">${esc(l)||"&nbsp;"}</div>`).join("");
  return tools+empty("♪","No lyrics found for this song");
}
let lastLyricIdx=-1;
function paintLyrics(t){
  if(pane!=="lyrics"||!lyricLines.length)return;
  const tt=t+set.lyricOffset;let idx=-1;
  for(let i=0;i<lyricLines.length;i++){if(lyricLines[i].t<=tt)idx=i;else break}
  if(idx===lastLyricIdx)return;lastLyricIdx=idx;
  if(set.motionLyrics){const m=$("#motionLine");if(m)m.textContent=idx>=0?lyricLines[idx].text||"♪":"♪";return}
  $$("#playerPane .lyric-line").forEach((el,i)=>el.classList.toggle("active",i===idx));
  const active=$(`#playerPane .lyric-line[data-li="${idx}"]`);
  if(active)active.scrollIntoView({block:"center",behavior:set.reduceMotion?"auto":"smooth"});
}
/* visualizer */
(function viz(){
  const canvas=$("#visualizer"),ctx=canvas.getContext("2d");
  function frame(){
    requestAnimationFrame(frame);
    if($("#playerSheet").classList.contains("hidden"))return;
    ctx.clearRect(0,0,canvas.width,canvas.height);
    const accent=getComputedStyle(document.documentElement).getPropertyValue("--accent")||"#b9c3ff";
    ctx.fillStyle=accent;
    const bars=48,w=canvas.width/bars;
    let data=null;
    if(analyser&&curIsGraph&&curEl&&!curEl.paused){data=new Uint8Array(analyser.frequencyBinCount);analyser.getByteFrequencyData(data)}
    for(let i=0;i<bars;i++){
      const v=data?data[Math.floor(i/bars*data.length*.7)]/255:(curEl&&!curEl.paused?.15+.1*Math.sin(Date.now()/300+i):.04);
      const h=Math.max(3,v*canvas.height);
      ctx.beginPath();ctx.roundRect(i*w+2,canvas.height-h,w-4,h,3);ctx.fill();
    }
  }
  frame();
})();

/* ---------- wiring ---------- */
$$(".dock-btn").forEach(b=>b.onclick=()=>go(b.dataset.tab));
$("#dockSearch").onclick=()=>go("search",{});
$("#miniMain").onclick=openPlayer;
$("#miniPlay").onclick=togglePlay;
$("#miniNext").onclick=()=>next();
$("#playerClose").onclick=closePlayer;
$("#playerMenu").onclick=()=>cur&&trackMenu(cur);
$("#btnPlay").onclick=togglePlay;
$("#btnNext").onclick=()=>next();
$("#btnPrev").onclick=prev;
$("#playerLike").onclick=()=>cur&&toggleLike(cur);
$("#btnShuffle").onclick=()=>{set.shuffle=!set.shuffle;save();syncPlayUI();toast("Shuffle "+(set.shuffle?"on":"off"))};
$("#btnRepeat").onclick=()=>{set.repeat=(set.repeat+1)%3;save();syncPlayUI();
  toast(["Repeat off","Repeat all","Repeat one"][set.repeat])};
$$(".player-chips button").forEach(b=>b.onclick=()=>{
  pane=pane===b.dataset.pane?"":b.dataset.pane;lastLyricIdx=-1;refreshPane()});
$("#lyricsPeek").onclick=()=>{pane="lyrics";refreshPane()};
$("#seek").addEventListener("input",e=>{
  if(!curEl||cur.live)return;const d=curEl.duration||cur.dur||0;
  e.target.style.setProperty("--fill",e.target.value/10+"%");
  $("#timeNow").textContent=fmt(d*e.target.value/1000)});
$("#seek").addEventListener("change",e=>{
  if(!curEl||cur.live)return;const d=curEl.duration||cur.dur||0;
  curEl.currentTime=d*e.target.value/1000});
$("#speedSel").onchange=e=>{set.speed=+e.target.value;save();
  if(curEl){curEl.playbackRate=set.speed;curEl.preservesPitch=true}};
$("#vol").addEventListener("input",e=>{set.volume=e.target.value/100;save();applySound();
  if(curEl&&!curIsGraph)curEl.volume=set.volume});
$("#btnDownload").onclick=()=>cur&&downloadTrack(cur);
$("#btnShare").onclick=()=>cur&&shareTrack(cur);
$("#btnAddPlaylist").onclick=()=>cur&&addToPlaylistSheet(cur);
$("#filePicker").addEventListener("change",e=>{
  const files=[...e.target.files];if(!files.length)return;
  const tracks=files.map(f=>({id:f.name+"-"+f.size,title:f.name.replace(/\.[^.]+$/,"").replace(/[-_]+/g," "),
    artist:"On this device",album:f.name.split(".").pop().toUpperCase()+" file",art:"",
    dur:0,source:"Device",url:URL.createObjectURL(f),cors:true}));
  playFromList(tracks,0,true);toast(tracks.length+" file(s) added");
  e.target.value="";
});
document.addEventListener("dragover",e=>e.preventDefault());
document.addEventListener("drop",e=>{
  e.preventDefault();const files=[...e.dataTransfer.files].filter(f=>f.type.startsWith("audio")||/\.(mp3|m4a|flac|wav|ogg|opus)$/i.test(f.name));
  if(!files.length)return;
  const tracks=files.map(f=>({id:f.name+"-"+f.size,title:f.name.replace(/\.[^.]+$/,""),artist:"On this device",
    album:"Dropped file",art:"",dur:0,source:"Device",url:URL.createObjectURL(f),cors:true}));
  playFromList(tracks,0,true);
});
$("#importPicker").addEventListener("change",async e=>{
  const f=e.target.files[0];if(!f)return;
  try{const d=JSON.parse(await f.text());const data=d.data||d;
    if(!data.settings)throw new Error("bad file");
    S=data;localStorage.setItem(LS,JSON.stringify(S));location.reload();
  }catch(err){toast("That backup file couldn't be read")}
  e.target.value="";
});
document.addEventListener("keydown",e=>{
  if(/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName))return;
  if(e.code==="Space"){e.preventDefault();togglePlay()}
  if(e.key==="ArrowRight"&&curEl&&!cur.live)curEl.currentTime+=10;
  if(e.key==="ArrowLeft"&&curEl&&!cur.live)curEl.currentTime-=10;
  if(e.key==="n")next();if(e.key==="p")prev();
  if(e.key==="Escape"){closePlayer();closeSheet()}
});
/* init */
applyTheme();
$("#speedSel").value=String(set.speed);
$("#vol").value=Math.round(set.volume*100);
$("#vol").style.setProperty("--fill",set.volume*100+"%");
go("home");
if("serviceWorker"in navigator&&location.protocol.startsWith("http")){
  navigator.serviceWorker.register("sw.js").then(r=>r.update()).catch(()=>{});
  let swReloaded=false;
  navigator.serviceWorker.addEventListener("controllerchange",()=>{
    if(swReloaded||sessionStorage.getItem("upze-sw-reloaded"))return;
    swReloaded=true;sessionStorage.setItem("upze-sw-reloaded","1");location.reload();
  });
}

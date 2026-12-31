// Watch the downloaded clips and mark the steps: node review.mjs
// Then open http://127.0.0.1:4180. Only this computer can reach the page.
import { createServer } from "node:http";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const clips = fileURLToPath(new URL("./clips/", import.meta.url));
const ids = () =>
  readdirSync(clips)
    .filter((f) => /^[0-9a-f-]{36}\.(mp4|webm)$/.test(f))
    .map((video) => {
      const id = video.slice(0, 36);
      const { details, created_at } = JSON.parse(
        readFileSync(join(clips, id + ".json")),
      );
      const marks = join(clips, id + ".steps.json");
      const steps = existsSync(marks) ? JSON.parse(readFileSync(marks)) : null;
      return { id, video, details, created_at, steps };
    });
const page = `<!doctype html><meta charset=utf-8><title>Sync clips</title>
<style>body{font:15px system-ui;background:#100a2e;color:#eee;display:grid;grid-template-columns:250px 1fr;gap:20px;margin:20px}
button{display:block;width:100%;text-align:left;margin:0 0 4px;padding:7px;background:#23175a;color:inherit;border:0;border-radius:6px}
button.on{outline:2px solid #5fe6ff}video{height:62vh;max-width:100%;background:#000}canvas{display:block;width:100%;height:90px;margin:10px 0}
nav{max-height:92vh;overflow:auto}kbd{background:#3b2a86;padding:1px 6px;border-radius:4px}</style>
<nav></nav><main><video controls muted></video><canvas width=1400 height=90></canvas>
<p>Hold <kbd>F</kbd> while the left foot moves and <kbd>J</kbd> while the right foot moves. <kbd>Space</kbd> plays, <kbd>1</kbd>–<kbd>4</kbd> set the speed,
<kbd>Backspace</kbd> removes the last step, <kbd>S</kbd> saves. The grey ticks are blocks, the small dots are steps the game noticed.</p>
<p id=id></p></main><script>
const v=document.querySelector('video'),nav=document.querySelector('nav'),c=document.querySelector('canvas'),g=c.getContext('2d');
let clip,steps=[],held={};const lanes={f:0,j:1};
fetch('/list').then(r=>r.json()).then(list=>{for(const k of list){const b=document.createElement('button');
b.textContent=(k.steps?'✓ ':'')+k.details.song+' · '+k.details.level+' · '+k.details.accuracy+'%';k.b=b;
b.onclick=()=>{clip?.b.classList.remove('on');b.classList.add('on');clip=k;steps=k.steps||[];v.src='/clip/'+k.video;v.playbackRate=.5;document.getElementById('id').textContent='Clip '+k.id};nav.append(b)}
if(!list.length)nav.textContent='No clips yet. Run fetch.mjs first.'});
onkeydown=e=>{const k=e.key.toLowerCase();if(!clip)return;if(k in lanes){if(!e.repeat)held[k]=v.currentTime*1000}
else if(k===' '){e.preventDefault();v.paused?v.play():v.pause()}else if(k==='backspace')steps.pop();
else if('1234'.includes(k))v.playbackRate=[.25,.5,.75,1][k-1];
else if(k==='s')fetch('/steps/'+clip.id,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(steps)}).then(r=>{if(r.ok){clip.steps=steps;if(clip.b.textContent[0]!=='✓')clip.b.textContent='✓ '+clip.b.textContent}else alert('Not saved')})};
onkeyup=e=>{const k=e.key.toLowerCase();if(held[k]===undefined)return;const to=v.currentTime*1000;if(to>held[k]+30)steps.push([lanes[k],Math.round(held[k]),Math.round(to)]);delete held[k]};
(function draw(){requestAnimationFrame(draw);g.clearRect(0,0,1400,90);if(!clip||!v.duration)return;const x=t=>1400*t/1000/v.duration,d=clip.details;
g.fillStyle='#888';for(const n of d.notes)g.fillRect(x(d.start+n[0]),n[1]*45+4,2,36);
g.fillStyle='#ffdf30';for(const s of d.steps)g.fillRect(x(s[1])-2,s[0]*45+38,5,5);
for(const s of steps){g.fillStyle=s[0]?'#5fe6ff99':'#ff4f8f99';g.fillRect(x(s[1]),s[0]*45+8,Math.max(3,x(s[2]-s[1])),26)}
g.fillStyle='#fff';g.fillRect(x(v.currentTime*1000),0,2,90)})();
</script>`;
createServer(async (req, res) => {
  const [, what, name] = new URL(req.url, "http://x").pathname.split("/");
  // Other websites must not be able to read or change anything here.
  if (!/^(127\.0\.0\.1|localhost):4180$/.test(req.headers.host))
    return res.writeHead(403).end();
  if (!what) {
    res.writeHead(200, { "Content-Type": "text/html" });
    return res.end(page);
  }
  if (what === "list") {
    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(JSON.stringify(ids()));
  }
  const clip = ids().find((c) => name === c.video || name === c.id);
  if (!clip) return res.writeHead(404).end();
  if (what === "clip") {
    const file = readFileSync(join(clips, clip.video));
    const range = /bytes=(\d+)-(\d*)/.exec(req.headers.range || "");
    const type = { "Content-Type": "video/" + clip.video.split(".")[1] };
    if (!range)
      return res
        .writeHead(200, { ...type, "Accept-Ranges": "bytes" })
        .end(file);
    const from = +range[1],
      to = range[2] ? +range[2] : file.length - 1;
    res.writeHead(206, {
      ...type,
      "Content-Range": `bytes ${from}-${to}/${file.length}`,
    });
    return res.end(file.subarray(from, to + 1));
  }
  const json = req.headers["content-type"] === "application/json";
  if (what !== "steps" || req.method !== "POST" || !json)
    return res.writeHead(405).end();
  let body = "";
  for await (const part of req) body += part;
  const steps = JSON.parse(body);
  if (!steps.every((s) => s.length === 3 && s.every(Number.isFinite)))
    return res.writeHead(400).end();
  writeFileSync(join(clips, clip.id + ".steps.json"), JSON.stringify(steps));
  res.writeHead(204).end();
}).listen(4180, "127.0.0.1", () =>
  console.log("Open http://127.0.0.1:4180 in a browser"),
);

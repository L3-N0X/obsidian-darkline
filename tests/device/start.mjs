// start.mjs: how long the plugin adds to Obsidian's start, unpacks, and opens a first and a second PDF
import { execFileSync as x } from "node:child_process";

const run = (...a) =>
    x("node", [import.meta.dirname + "/tab.mjs", ...a])
      .toString()
      .trim(),
  zz = (ms) => new Promise((r) => setTimeout(r, ms));
run("eval", "app.workspace.detachLeavesOfType('darkline')");
await zz(2500);
run("reload");
await zz(9000);
console.log(
  run(
    "eval",
    `(async()=>{const r=[];for(const f of ['arxiv.pdf','Sample.pdf','big.pdf']){window.__dlLog=[];const l=app.workspace.getLeaf(false);await l.setViewState({type:'empty'});await l.openFile(app.vault.getAbstractFileByPath(f));for(let i=0;i<150&&!window.__dlLog.some(x=>x.ev==='present');i++)await new Promise(r=>setTimeout(r,50));await new Promise(r=>setTimeout(r,800));r.push(f+': '+window.__dlLog.filter(x=>/engine|present|error|reject/.test(x.ev)).map(x=>x.ev+(x.m??'')+' '+x.ms).join(', '))}const a=performance.now();const s=await app.vault.adapter.read(app.vault.configDir+'/plugins/darkline-pdf/main.js');const b=performance.now();new Function('module','exports','require',s);return {r,readMs:Math.round(b-a),parseMs:Math.round(performance.now()-b),MB:+(s.length/1048576).toFixed(1)}})()`,
  ),
);

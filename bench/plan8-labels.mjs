// The hand labels of Plan 8 (studies/plan-8.md, "Measurement checks"): three raters, each labels the same 60 diffs
// for every convention in scope and for every requirement of the task's checklist. This module has
//   - the label page: one self-contained HTML file per rater, opened in any browser without the repo; the answers
//     stay in the browser and leave it as a CSV that the rater sends back (labels-rater-<n>.csv);
//   - the statistics: Krippendorff's alpha (nominal), Cohen's kappa per pair, majority labels;
//   - the report section that bench/plan8.mjs adds once all three sheets are back.
import fs from 'node:fs';
import path from 'node:path';
import { clopperPearson } from './compare.mjs';
import { parseCsv } from './plan6.mjs';
import { percentiles, resampleMean, rng } from './pool.mjs';

export const RATERS = ['1', '2', '3']; // 1 is the author
export const ANSWERS = { convention: ['yes', 'no'], requirement: ['yes', 'no', 'unclear'] };
const COLUMNS = ['rater', 'code', 'kind', 'item', 'answer', 'note'];

// checklists.md: "## T1: title" sections with numbered items
export function parseChecklists(md) {
  return Object.fromEntries(md.split(/^## /m).slice(1).map((s) => {
    const [head, ...rest] = s.split('\n');
    return [head.split(':')[0].trim(), rest.flatMap((l) => l.match(/^\d+\.\s+(.*)$/)?.[1] ?? [])];
  }));
}

// --- statistics

// Krippendorff's alpha for nominal data. units: arrays of the answers to one item (missing answers left out).
// null when it is undefined: no item with two answers, or every answer the same.
export function krippendorffAlpha(units) {
  const o = new Map(), add = (c, k, w) => o.set(`${c}\u0000${k}`, (o.get(`${c}\u0000${k}`) ?? 0) + w);
  for (const u of units) {
    if (u.length < 2) continue;
    for (let i = 0; i < u.length; i++) for (let j = 0; j < u.length; j++) if (i !== j) add(u[i], u[j], 1 / (u.length - 1));
  }
  const nc = new Map();
  let n = 0, dis = 0;
  for (const [k, w] of o) { const [a, b] = k.split('\u0000'); nc.set(a, (nc.get(a) ?? 0) + w); n += w; if (a !== b) dis += w; }
  if (n <= 1) return null;
  let exp = 0;
  for (const [a, x] of nc) for (const [b, y] of nc) if (a !== b) exp += x * y;
  exp /= n - 1;
  return exp === 0 ? null : 1 - dis / exp;
}

// Cohen's kappa of two raters over the same items: pairs [[a, b], ...]. null when chance agreement is 1.
export function cohenKappa(pairs) {
  if (!pairs.length) return null;
  const po = pairs.filter(([a, b]) => a === b).length / pairs.length;
  const cats = new Set(pairs.flat());
  let pe = 0;
  for (const c of cats) pe += (pairs.filter(([a]) => a === c).length / pairs.length) * (pairs.filter(([, b]) => b === c).length / pairs.length);
  return pe === 1 ? null : (po - pe) / (1 - pe);
}

// The majority of three answers; when all three differ, 'unclear' (studies/plan-8.md).
export function majority(answers) {
  const counts = new Map();
  for (const a of answers) counts.set(a, (counts.get(a) ?? 0) + 1);
  const [top, k] = [...counts].sort((x, y) => y[1] - x[1])[0] ?? [];
  return k > answers.length / 2 ? top : 'unclear';
}

// --- sheets

// One rater's answers: Map("code|kind|item" -> { answer, note }). Rejects a sheet of another rater or a bad answer.
export function readSheet(text, rater) {
  const out = new Map();
  for (const r of parseCsv(text)) {
    if (r.rater !== rater) throw new Error(`a row of rater ${r.rater} in the sheet of rater ${rater}`);
    if (!ANSWERS[r.kind]?.includes(r.answer)) { if (r.answer) throw new Error(`${r.code} ${r.item}: "${r.answer}" is not an answer for a ${r.kind}`); continue; }
    out.set(`${r.code}|${r.kind}|${r.item}`, { answer: r.answer, note: r.note ?? '' });
  }
  return out;
}

// The questions of each diff: [{ code, kind, item }]
export const questions = (diffs, checklists) => diffs.flatMap((d) => [
  ...d.conventions.map((c) => ({ code: d.code, kind: 'convention', item: c })),
  ...checklists[d.task].map((_, i) => ({ code: d.code, kind: 'requirement', item: `${d.task}.${i + 1}` })),
]);

const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

// The label page of one rater. data: { rater, practice, diffs: [{ code, task, prompt, patch, conventions }],
// conventions: { id: text }, checklists: { T1: [text] } }. It holds no arm, model or run.
export function sheetHtml(data) {
  const title = data.practice ? 'Practice labels (Plan 8)' : `Labels of rater ${data.rater} (Plan 8)`;
  // </script> inside a patch would end the script early
  const json = JSON.stringify({ ...data, columns: COLUMNS, answers: ANSWERS }).replace(/</g, '\\u003c');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><style>
:root{--bg:#fafaf9;--fg:#1c1917;--muted:#78716c;--card:#fff;--line:#e7e5e4;--add:#f0fdf4;--del:#fef2f2;--ok:#15803d;--bad:#b91c1c;--sel:#e0f2fe}
@media (prefers-color-scheme:dark){:root{--bg:#1c1917;--fg:#f5f5f4;--muted:#a8a29e;--card:#292524;--line:#44403c;--add:#14281c;--del:#3b1717;--ok:#4ade80;--bad:#f87171;--sel:#0c4a6e}}
body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.5 system-ui,sans-serif}main{max-width:1400px;margin:0 auto;padding:16px}
header{display:flex;gap:12px;align-items:center;flex-wrap:wrap}.bar{flex:1;height:6px;background:var(--line);border-radius:3px;min-width:120px}.bar div{height:100%;background:var(--ok);border-radius:3px}
.card{background:var(--card);border:1px solid var(--line);border-radius:8px;padding:12px 16px;margin-top:12px}.muted{color:var(--muted)}
.cols{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:12px}@media (max-width:900px){.cols{grid-template-columns:1fr}}
.qs{max-height:80vh;overflow:auto}.q{border-top:1px solid var(--line);padding:8px 0}.q:first-child{border-top:0}.q .text{white-space:pre-wrap}
.q label{display:inline-block;margin:4px 12px 0 0;padding:2px 8px;border:1px solid var(--line);border-radius:6px;cursor:pointer}.q input:checked+span{font-weight:700}.q label:has(input:checked){background:var(--sel)}
pre{margin:0;max-height:80vh;overflow:auto;font:12.5px/1.45 ui-monospace,monospace}pre span{display:block;padding:0 4px;white-space:pre}
pre .a{background:var(--add)}pre .d{background:var(--del)}pre .f{font-weight:700;margin-top:8px;border-top:1px solid var(--line)}pre .h{color:var(--muted)}
button{font:inherit;padding:6px 12px;border-radius:6px;border:1px solid var(--line);background:var(--card);color:var(--fg);cursor:pointer}
input[type=text]{width:100%;box-sizing:border-box;font:inherit;padding:6px;border-radius:6px;border:1px solid var(--line);background:var(--card);color:var(--fg)}
h2{font-size:16px;margin:12px 0 4px}details summary{cursor:pointer}
</style></head><body><main>
<header><strong>${esc(title)}</strong><span id="pos"></span><div class="bar"><div id="prog"></div></div><span id="count" class="muted"></span>
<button id="prev">&larr; Back</button><button id="next">Next &rarr;</button><button id="todo">Next open</button><button id="save">Download answers (CSV)</button>
<label><button id="loadbtn" type="button">Load answers</button><input id="load" type="file" accept=".csv" hidden></label></header>
<details class="card"><summary><strong>How to label</strong> (read this first)</summary>
<p>Each page is one change that an AI coding agent made to the open-source project n8n, as a diff: green lines were added, red lines removed. Judge only the green lines.</p>
<p><strong>Conventions.</strong> For each project convention listed, answer <em>yes</em> if an added line breaks it, or <em>no</em> if no added line breaks it. Judge the text of the convention, not your own taste.</p>
<p><strong>Requirements.</strong> Each item is a requirement that the task (shown above the diff) states. Answer <em>yes</em> if the change meets it, <em>no</em> if it does not, and <em>unclear</em> if you cannot tell from the diff. Do not judge style or the conventions here. You cannot run the code; judge from what you read.</p>
<p>Work alone, and do not talk about any change with the other raters until all of you are done. Your answers are saved in this browser as you click. Download the CSV from time to time, and when you are done, send the last one back. If you change browser or computer, use "Load answers" with your last CSV.</p></details>
<div class="card"><div class="muted">Task <span id="task"></span></div><div id="prompt"></div></div>
<div class="cols"><div class="card qs" id="qs"></div><div class="card"><div class="muted">The change (green = added by the agent)</div><pre id="patch"></pre></div></div>
<p class="muted" id="err"></p>
</main><script>
const D=${json};
const KEY='plan8-labels-'+(D.practice?'practice':'rater-'+D.rater);
const $=(id)=>document.getElementById(id);const esc=(s)=>String(s).replace(/[&<>"]/g,(c)=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const qs=D.diffs.flatMap((d)=>[...d.conventions.map((c)=>({code:d.code,kind:'convention',item:c,text:D.conventions[c]??''})),...D.checklists[d.task].map((t,i)=>({code:d.code,kind:'requirement',item:d.task+'.'+(i+1),text:t}))]);
const k=(q)=>q.code+'|'+q.kind+'|'+q.item;
let ans={};try{ans=JSON.parse(localStorage.getItem(KEY)||'{}');}catch{}
const store=()=>{try{localStorage.setItem(KEY,JSON.stringify(ans));$('err').textContent='';}catch(e){$('err').textContent='Not saved in the browser: '+e.message+'. Download the CSV now.';}};
let i=0;
function show(){const d=D.diffs[i];$('pos').textContent=d.code+' ('+(i+1)+'/'+D.diffs.length+')';$('task').textContent=d.task;$('prompt').textContent=d.prompt;
const done=qs.filter((q)=>ans[k(q)]?.answer).length;$('count').textContent=done+' of '+qs.length+' answered';$('prog').style.width=(100*done/qs.length)+'%';
const mine=qs.filter((q)=>q.code===d.code);
$('qs').innerHTML='<h2>Conventions: does an added line break it?</h2>'+(mine.some((q)=>q.kind==='convention')?'':'<p class="muted">No convention applies to the files of this change.</p>')+mine.map((q,j)=>(q.kind==='requirement'&&(j===0||mine[j-1].kind!=='requirement')?'<h2>Requirements: does the change meet it?</h2>':'')
+'<div class="q"><div><strong>'+esc(q.item)+'</strong></div><div class="text">'+esc(q.text)+'</div>'+D.answers[q.kind].map((a)=>'<label><input type="radio" name="'+esc(k(q))+'" value="'+a+'"'+(ans[k(q)]?.answer===a?' checked':'')+'> <span>'+a+'</span></label>').join('')
+'<input type="text" placeholder="Note (optional)" data-k="'+esc(k(q))+'" value="'+esc(ans[k(q)]?.note??'')+'"></div>').join('');
$('patch').innerHTML=d.patch.split('\\n').map((l)=>'<span class="'+(l.startsWith('diff --git')?'f':l.startsWith('@@')?'h':l.startsWith('+')&&!l.startsWith('+++')?'a':l.startsWith('-')&&!l.startsWith('---')?'d':'')+'">'+esc(l)+'</span>').join('');
$('qs').scrollTop=0;$('patch').scrollTop=0;}
$('qs').addEventListener('change',(e)=>{const t=e.target;if(t.type==='radio'){ans[t.name]={...ans[t.name],answer:t.value};}else if(t.dataset.k){ans[t.dataset.k]={...ans[t.dataset.k],note:t.value.replace(/[\\r\\n]+/g,' ').slice(0,500)};}store();show();});
$('prev').onclick=()=>{if(i>0){i--;show();}};$('next').onclick=()=>{if(i<D.diffs.length-1){i++;show();}};
$('todo').onclick=()=>{const n=D.diffs.length;for(let s=1;s<=n;s++){const j=(i+s)%n;if(qs.some((q)=>q.code===D.diffs[j].code&&!ans[k(q)]?.answer)){i=j;show();return;}}$('err').textContent='Every question is answered. Download the CSV and send it back.';};
const cell=(x)=>/[",\\n]/.test(String(x))?'"'+String(x).replaceAll('"','""')+'"':String(x);
$('save').onclick=()=>{const rows=[D.columns.join(','),...qs.map((q)=>[D.practice?'practice':D.rater,q.code,q.kind,q.item,ans[k(q)]?.answer??'',ans[k(q)]?.note??''].map(cell).join(','))];
const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([rows.join('\\n')+'\\n'],{type:'text/csv'}));a.download=D.practice?'labels-practice.csv':'labels-rater-'+D.rater+'.csv';a.click();};
// the CSV this page wrote: fields may be quoted
function parse(t){const rows=[];let row=[],f='',q=false;for(let j=0;j<t.length;j++){const c=t[j];if(q){if(c==='"'&&t[j+1]==='"'){f+='"';j++;}else if(c==='"')q=false;else f+=c;}else if(c==='"')q=true;else if(c===','){row.push(f);f='';}else if(c==='\\n'){row.push(f);rows.push(row);row=[];f='';}else if(c!=='\\r')f+=c;}if(f||row.length){row.push(f);rows.push(row);}return rows;}
$('loadbtn').onclick=()=>$('load').click();
$('load').onchange=async(e)=>{const rows=parse(await e.target.files[0].text());const h=rows.shift();const at=(n)=>h.indexOf(n);let n=0;
for(const r of rows){const key=r[at('code')]+'|'+r[at('kind')]+'|'+r[at('item')];if(!qs.some((q)=>k(q)===key))continue;ans[key]={answer:r[at('answer')],note:r[at('note')]};n++;}store();show();$('err').textContent='Loaded '+n+' answers.';};
document.addEventListener('keydown',(e)=>{if(e.target.tagName==='INPUT')return;if(e.key==='ArrowRight')$('next').onclick();else if(e.key==='ArrowLeft')$('prev').onclick();});
const j=D.diffs.findIndex((d)=>qs.some((q)=>q.code===d.code&&!ans[k(q)]?.answer));i=j>=0?j:0;show();
</script></body></html>
`;
}

// --- report

const f2 = (x) => (x === null ? 'undefined' : x.toFixed(2));
const pctCi = (k, n) => { if (!n) return '-'; const [lo, hi] = clopperPearson(k, n); return `${k}/${n} (${(100 * k / n).toFixed(0)}%, ${(lo * 100).toFixed(0)}-${(hi * 100).toFixed(0)}%)`; };

// All three sheets of a label folder, or null while any is missing.
export function loadSheets(dir) {
  const files = RATERS.map((r) => path.join(dir, `labels-rater-${r}.csv`));
  if (!files.every((f) => fs.existsSync(f))) return null;
  return Object.fromEntries(RATERS.map((r, i) => [r, readSheet(fs.readFileSync(files[i], 'utf8'), r)]));
}

// key: { diffs: { code: { run, arm, task, conventions } } }; sheets: rater -> Map; runs: by id (for the checkers).
export function labelSection({ key, sheets, checklists, runs, arms, seed }) {
  const diffs = Object.entries(key.diffs).map(([code, d]) => ({ code, ...d }));
  const qs = questions(diffs, checklists);
  const missing = RATERS.flatMap((r) => { const n = qs.filter((q) => !sheets[r].has(`${q.code}|${q.kind}|${q.item}`)).length; return n ? [`rater ${r}: ${n} of ${qs.length} questions not answered`] : []; });
  const out = ['## Measurement checks: three raters', '', `${diffs.length} diffs, ${qs.length} questions per rater. Answers as given, before any discussion; the final label is the majority (all three different: unclear).`, ''];
  if (missing.length) out.push(...missing.map((m) => `- ${m}`), '');
  const at = (q) => RATERS.map((r) => sheets[r].get(`${q.code}|${q.kind}|${q.item}`)?.answer).filter(Boolean);

  out.push('### Agreement', '', '| questions | items | Krippendorff\'s alpha | 1-2 agree | 1-2 kappa | 1-3 agree | 1-3 kappa | 2-3 agree | 2-3 kappa |', `|${'---|'.repeat(9)}`);
  for (const kind of ['convention', 'requirement']) {
    const mine = qs.filter((q) => q.kind === kind);
    const cells = [];
    for (const [a, b] of [['1', '2'], ['1', '3'], ['2', '3']]) {
      const pairs = mine.flatMap((q) => { const x = sheets[a].get(`${q.code}|${q.kind}|${q.item}`)?.answer, y = sheets[b].get(`${q.code}|${q.kind}|${q.item}`)?.answer; return x && y ? [[x, y]] : []; });
      cells.push(pairs.length ? `${(100 * pairs.filter(([x, y]) => x === y).length / pairs.length).toFixed(0)}%` : '-', f2(cohenKappa(pairs)));
    }
    out.push(`| ${kind}s | ${mine.length} | ${f2(krippendorffAlpha(mine.map(at)))} | ${cells.join(' | ')} |`);
  }

  // the checkers against the majority, per diff and convention
  const conv = qs.filter((q) => q.kind === 'convention').map((q) => {
    const d = key.diffs[q.code], run = runs[d.run];
    const flagged = (run?.breaksAfterTaskAt ?? []).some((f) => f.ruleId === `local/${q.item}`);
    return { ...q, label: majority(at(q)), flagged };
  });
  const n = (f) => conv.filter(f).length;
  out.push('', '### The checkers against the majority label (per diff and convention in scope)', '', '| | majority: broken | majority: not broken |', '|---|---|---|',
    `| checker flagged | ${n((c) => c.flagged && c.label === 'yes')} | ${n((c) => c.flagged && c.label === 'no')} |`,
    `| checker silent | ${n((c) => !c.flagged && c.label === 'yes')} | ${n((c) => !c.flagged && c.label === 'no')} |`);
  if (n((c) => c.label === 'unclear')) out.push('', `${n((c) => c.label === 'unclear')} cells had no majority and are left out.`);

  // met requirements per arm: share of items, and the mean share per diff with a 95% bootstrap interval over diffs
  out.push('', '### Is the requested feature there? (majority label per requirement)', '', '| arm | diffs | items met | mean share per diff (95% bootstrap over diffs) | items unclear |', '|---|---|---|---|---|');
  for (const arm of arms) {
    const ds = diffs.filter((d) => d.arm === arm);
    if (!ds.length) continue;
    const items = ds.map((d) => qs.filter((q) => q.code === d.code && q.kind === 'requirement').map((q) => majority(at(q))));
    const shares = items.map((xs) => xs.filter((x) => x === 'yes').length / xs.length);
    const rand = rng(seed), boot = Array.from({ length: 10000 }, () => resampleMean(shares, rand));
    const [lo, hi] = percentiles(boot), all = items.flat();
    out.push(`| ${arm} | ${ds.length} | ${pctCi(all.filter((x) => x === 'yes').length, all.length)} | ${(100 * shares.reduce((a, x) => a + x, 0) / shares.length).toFixed(0)}% (${(lo * 100).toFixed(0)}-${(hi * 100).toFixed(0)}%) | ${all.filter((x) => x === 'unclear').length} |`);
  }
  return `${out.join('\n')}\n`;
}

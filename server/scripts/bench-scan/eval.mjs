// usage: node eval.mjs ocr [filter]  -> lit les documents (OCR) et met le texte en cache ; node eval.mjs score [filter] -> parse + notes
import fs from 'node:fs'; import path from 'node:path';
const TD=process.env.TD||'/tmp/bench/texts'; fs.mkdirSync(TD,{recursive:true});
const S='/tmp/src/mhfac/server/src/modules/purchase-scan/';
const { readDocument, shutdownOcr } = await import(S+'ocr.js'); const { parseInvoiceText } = await import(S+'parse.js'); const { normalize } = await import(S+'normalize.js');
const mode=process.argv[2]; const filt=process.argv[3]||''; const D='/tmp/bench/docs/'; const truth=JSON.parse(fs.readFileSync(D+'truth.json'));
const variants=[['pdf','.pdf','application/pdf'],['scan','.scan.png','image/png'],['photo','.photo.jpg','image/jpeg'],['low','.low.jpg','image/jpeg']];
const jobs=[]; for(const t of truth) for(const [v,ext,mime] of variants) if((t.id+'/'+v).includes(filt)) jobs.push({t,v,file:D+t.id+ext,mime,key:`${t.id}.${v}`});
if(mode==='ocr'){ for(const j of jobs){ const t0=Date.now(); try{ const r=await readDocument({buffer:fs.readFileSync(j.file),mime:j.mime}); fs.writeFileSync(`${TD}/${j.key}.txt`,r.text); console.log(j.key,r.method,Date.now()-t0,'ms'); }catch(e){ console.log(j.key,'ERR',e.message); } await shutdownOcr(); } process.exit(0); }
const norm=s=>String(s??'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const near=(a,b,tol=0.0115)=>a!=null&&b!=null&&Math.abs(a-b)<=tol;
function score(t,out){ const r={}; const s=out.supplier||{};
 r.supplier = norm(s.name).includes(norm(t.supplier.name).slice(0,10))||norm(t.supplier.name).includes(norm(s.name)) && norm(s.name).length>4;
 r.taxId = norm(s.taxId).startsWith(norm(t.supplier.taxId)) ; // 1234567/A
 r.number = norm(out.documentNumber)===norm(t.documentNumber);
 r.date = out.issueDate===t.issueDate;
 const used=new Set(); let hit=0; for(const l of t.lines){ const i=out.lines.findIndex((o,k)=>!used.has(k)&&near(o.quantity,l.quantity,0.0005)&&near(o.unitPriceExclTax,l.unitPriceExclTax)&&near(o.discountPct??0,l.discountPct,0.01)&&(o.taxRatePct==null||near(o.taxRatePct,l.taxRatePct,0.01))); if(i>=0){used.add(i);hit++;} }
 r.lineRecall=hit/t.lines.length; r.linesAll=hit===t.lines.length&&out.lines.length===t.lines.length;
 const o=out.totals||{}; r.ht=near(o.totalExclTax,t.totals.totalExclTax); r.tva=near(o.totalTax,t.totals.totalTax); r.ttc=near(o.totalInclTax,t.totals.totalInclTax); r.stamp=near(o.stampDuty,t.totals.stampDuty);
 r.usable=r.number&&r.date&&r.linesAll&&r.ht&&r.ttc; return r; }
const agg={}; const rows=[];
for(const j of jobs){ const f=`${TD}/${j.key}.txt`; if(!fs.existsSync(f)) continue; const out=normalize(parseInvoiceText(fs.readFileSync(f,'utf8'))); const r=score(j.t,out); rows.push([j.key,r]);
 for(const g of [j.v,'ALL',j.t.layout]){ (agg[g]??={n:0}); agg[g].n++; for(const [k,v] of Object.entries(r)) agg[g][k]=(agg[g][k]||0)+(typeof v==='boolean'?+v:v); } }
const keys=['supplier','taxId','number','date','lineRecall','linesAll','ht','tva','ttc','stamp','usable'];
console.log('groupe'.padEnd(10),'n'.padStart(3),keys.map(k=>k.slice(0,8).padStart(9)).join(''));
for(const g of Object.keys(agg)) console.log(g.padEnd(10),String(agg[g].n).padStart(3),keys.map(k=>((agg[g][k]/agg[g].n)*100).toFixed(0).padStart(8)+'%').join(''));
if(process.env.FAILS){ for(const [k,r] of rows) if(!r.usable) console.log('FAIL',k,Object.entries(r).filter(([a,b])=>b===false||(a==='lineRecall'&&b<1)).map(([a])=>a).join(',')); }

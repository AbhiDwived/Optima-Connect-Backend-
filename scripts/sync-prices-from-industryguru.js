// Re-sync price fields: IndustryGuru live (READ ONLY) -> Optima products, matched by _id.
// Only price fields are touched; names, images, categories etc. stay as they are in Optima.
//   node scripts/sync-prices-from-industryguru.js           # dry run, shows what would change
//   node scripts/sync-prices-from-industryguru.js --apply   # writes to Optima DB only
require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const mongoose = require('mongoose');
const APPLY = process.argv.includes('--apply');
const F = ['price','discount','discountPrice','discountPercentage','finalPrice','isPriceOnRequest','priceCurrency'];
const VF = ['baseprice','discount','finalprice','price'];
const same = (a,b) => (a==null&&b==null) || (typeof a==='number'&&typeof b==='number' ? Math.abs(a-b)<0.01 : JSON.stringify(a)===JSON.stringify(b));
(async () => {
  const s = await mongoose.createConnection(process.env.SOURCE_DATABASE_URL,{readPreference:'secondaryPreferred'}).asPromise();
  const t = await mongoose.createConnection(process.env.DATABASE_URL).asPromise();
  if (s.db.databaseName === t.db.databaseName) throw new Error('Target == source DB, refusing');
  console.log(`Source (read only): ${s.db.databaseName}  Target: ${t.db.databaseName}  Mode: ${APPLY?'APPLY':'DRY RUN'}`);
  const src = new Map((await s.db.collection('products').find({}).toArray()).map(p=>[String(p._id),p]));
  const dst = await t.db.collection('products').find({}).toArray();
  const ops=[]; let skipped=0; const sample=[];
  for (const d of dst) {
    const sp = src.get(String(d._id)); if (!sp) { skipped++; continue; }
    const set={}, unset={};
    for (const f of F) if (!same(d[f],sp[f])) { if (sp[f]===undefined) unset[f]=''; else set[f]=sp[f]; }
    const dv=d.variants||[], sv=sp.variants||[];
    if (dv.length||sv.length) {
      const svm=new Map(sv.map(v=>[String(v._id),v]));
      const matchAll = dv.length===sv.length && dv.every(v=>svm.has(String(v._id)));
      let nv;
      if (matchAll) nv = dv.map(v=>{const o=svm.get(String(v._id)); const c={...v}; VF.forEach(f=>{ if(o[f]===undefined) delete c[f]; else c[f]=o[f];}); return c;});
      else nv = sv; // variant structure changed on IG: take IG variants as-is
      if (!same(nv.map(v=>VF.map(f=>v[f])), dv.map(v=>VF.map(f=>v[f]))) || !matchAll) set.variants=nv;
    }
    if (Object.keys(set).length||Object.keys(unset).length) {
      const u={}; if(Object.keys(set).length) u.$set=set; if(Object.keys(unset).length) u.$unset=unset;
      ops.push({updateOne:{filter:{_id:d._id},update:u}});
      if (sample.length<15) sample.push({name:d.name, changes:Object.fromEntries(Object.keys({...set,...unset}).filter(k=>k!=='variants').map(k=>[k,`${d[k]} -> ${sp[k]}`])), variants:!!set.variants});
    }
  }
  console.log(`Optima products: ${dst.length}, to update: ${ops.length}, not found in IG: ${skipped}`);
  console.log(JSON.stringify(sample,null,1));
  if (APPLY) { for (let i=0;i<ops.length;i+=500) await t.db.collection('products').bulkWrite(ops.slice(i,i+500),{ordered:false}); console.log('Done. Next: npm run reindex:products (if Elasticsearch is configured).'); }
  else console.log('Dry run only. Re-run with --apply to write.');
  await s.close(); await t.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1);});

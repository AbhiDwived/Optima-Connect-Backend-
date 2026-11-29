// READ ONLY: compares price fields of Optima products vs IndustryGuru live (by _id). Writes nothing to any DB.
require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const mongoose = require('mongoose');
const fs = require('fs');
const F = ['price','discount','discountPrice','discountPercentage','finalPrice','isPriceOnRequest','mrp','sellingPrice'];
const VF = ['baseprice','discount','finalprice','price'];
const eq = (a,b) => (a==null&&b==null) || (typeof a==='number'&&typeof b==='number' ? Math.abs(a-b)<0.01 : a===b);
(async () => {
  const s = await mongoose.createConnection(process.env.SOURCE_DATABASE_URL,{readPreference:'secondaryPreferred'}).asPromise();
  const t = await mongoose.createConnection(process.env.DATABASE_URL,{readPreference:'secondaryPreferred'}).asPromise();
  const proj = {name:1,slug:1,isDeleted:1,status:1,variants:1}; F.forEach(f=>proj[f]=1);
  const src = await s.db.collection('products').find({},{projection:proj}).toArray();
  const dst = await t.db.collection('products').find({},{projection:proj}).toArray();
  const sm = new Map(src.map(p=>[String(p._id),p]));
  const out = {counts:{source:src.length,sourceLive:src.filter(p=>!p.isDeleted).length,optima:dst.length}, missingInSource:[], deletedInSource:[], mismatches:[], badMath:[], notInOptima:[]};
  const dm = new Set(dst.map(p=>String(p._id)));
  for (const p of src) if (!p.isDeleted && !dm.has(String(p._id))) out.notInOptima.push({id:String(p._id),name:p.name,price:p.price,finalPrice:p.finalPrice});
  for (const d of dst) {
    const id=String(d._id), sp=sm.get(id);
    if (!sp) { out.missingInSource.push({id,name:d.name}); continue; }
    if (sp.isDeleted) out.deletedInSource.push({id,name:d.name});
    const diffs={};
    for (const f of F) if (!eq(d[f],sp[f])) diffs[f]={optima:d[f],ig:sp[f]};
    const dv=d.variants||[], sv=sp.variants||[];
    if (dv.length!==sv.length) diffs.variantCount={optima:dv.length,ig:sv.length};
    const svm=new Map(sv.map(v=>[String(v._id||v.sku),v]));
    dv.forEach(v=>{const o=svm.get(String(v._id||v.sku)); if(!o){diffs['variant:'+(v.sku||v._id)]='missing in IG';return;}
      for (const f of VF) if(!eq(v[f],o[f])) diffs[`variant[${v.sku||v._id}].${f}`]={optima:v[f],ig:o[f]};});
    if (Object.keys(diffs).length) out.mismatches.push({id,name:d.name,diffs});
    // discount math check on Optima doc
    const P=d.price, fp=d.finalPrice ?? d.discountPrice, pct=d.discountPercentage;
    const issues=[];
    if (!d.isPriceOnRequest && !(P>0)) issues.push('price missing/0');
    if (P>0 && fp!=null && fp>P) issues.push(`finalPrice ${fp} > price ${P}`);
    if (P>0 && fp!=null && pct!=null && Math.abs((P-fp)/P*100 - pct) > 1) issues.push(`pct ${pct} vs calc ${((P-fp)/P*100).toFixed(1)}`);
    if (d.discountPrice!=null && d.finalPrice!=null && !eq(d.discountPrice,d.finalPrice)) issues.push(`discountPrice ${d.discountPrice} != finalPrice ${d.finalPrice}`);
    if (P>0 && d.discount!=null && fp!=null && Math.abs((P-fp)-d.discount)>1 && Math.abs(pct-d.discount)>1) issues.push(`discount field ${d.discount} unclear`);
    (d.variants||[]).forEach(v=>{ if(v.baseprice>0 && v.finalprice>v.baseprice) issues.push(`variant ${v.sku}: finalprice>baseprice`);
      if(v.baseprice>0 && v.discount!=null && v.finalprice!=null && Math.abs(v.baseprice*(1-v.discount/100)-v.finalprice)>1 && Math.abs(v.baseprice-v.discount-v.finalprice)>1) issues.push(`variant ${v.sku}: discount math off (${v.baseprice},${v.discount}%,${v.finalprice})`);});
    if (issues.length) out.badMath.push({id,name:d.name,price:P,finalPrice:d.finalPrice,discountPrice:d.discountPrice,pct,discount:d.discount,igSame:!diffs.price&&!diffs.finalPrice,issues});
  }
  const fieldCount={}; out.mismatches.forEach(m=>Object.keys(m.diffs).forEach(k=>{const kk=k.replace(/\[.*?\]/,'[]');fieldCount[kk]=(fieldCount[kk]||0)+1;}));
  out.summary={mismatchProducts:out.mismatches.length,fieldCount,badMath:out.badMath.length,missingInSource:out.missingInSource.length,deletedInSource:out.deletedInSource.length,notInOptima:out.notInOptima.length};
  fs.writeFileSync(require('path').resolve(__dirname,'../price-compare-report.json'),JSON.stringify(out,null,1));
  console.log(JSON.stringify({counts:out.counts,summary:out.summary},null,1));
  await s.close(); await t.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1);});

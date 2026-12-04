'use strict';
function memoryPage(rows,{filters={},after=null,take=51,q=null}={},searchFields=[]) {
  return [...rows].filter(row=>Object.entries(filters).every(([k,v])=>row[k]===v) && (after===null||row.id>after) && (!q||searchFields.some(k=>String(row[k]??'').toLowerCase().includes(q))))
    .sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0).slice(0,take);
}
function mongoPage(collection,{filters={},after=null,take=51,q=null}={},searchFields=[],projection) {
  const query={...filters}; if(after!==null)query.id={$gt:after};
  if(q){const literal=q.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');query.$or=searchFields.map(field=>({[field]:{$regex:literal,$options:'i'}}));}
  return collection.find(query,{collation:{locale:'simple'},...(projection?{projection}:{})}).sort({id:1}).limit(take).toArray();
}
module.exports={memoryPage,mongoPage};

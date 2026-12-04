'use strict';
function createSessionStore({now=Date.now, anonymousMs=600000, idleMs=1800000, absoluteMs=28800000, maxEntries=10000}={}) {
  if (![anonymousMs,idleMs,absoluteMs,maxEntries].every(n=>Number.isSafeInteger(n)&&n>0)) throw new Error('Invalid session limits.');
  const records=new Map();
  const expired=(r,t)=>t>=r.expiresAt || t-r.lastSeenAt >= (r.userId ? idleMs : anonymousMs);
  function purge(t=now()) { for(const [id,r] of records) if(expired(r,t)) records.delete(id); }
  return {
    get(id) { const r=records.get(id), t=now(); if(!r)return undefined; if(expired(r,t)){records.delete(id);return undefined;} r.lastSeenAt=t; return r; },
    set(id,session) {const t=now(); purge(t); if(!records.has(id)&&records.size>=maxEntries) throw Object.assign(new Error('Session capacity reached. Please retry later.'),{status:503,code:'SESSION_CAPACITY'}); records.set(id,{...session,issuedAt:t,lastSeenAt:t,expiresAt:t+(session.userId?absoluteMs:Math.min(anonymousMs,absoluteMs))});},
    delete(id){return records.delete(id);},
    revokeUser(userId){for(const [id,r] of records) if(r.userId===userId) records.delete(id);},
    get size(){purge();return records.size;},
  };
}
module.exports={createSessionStore};

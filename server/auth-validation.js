'use strict';
function invalid(message='Invalid account fields.') { return Object.assign(new Error(message),{status:400,code:'INVALID_REQUEST'}); }
function exactObject(body,keys) { return body && typeof body==='object' && !Array.isArray(body) && Object.keys(body).length===keys.length && keys.every(k=>Object.hasOwn(body,k)); }
function normalizeEmail(value) { if(typeof value!=='string')throw invalid('A valid email is required.'); const email=value.trim().toLowerCase(); if(email.length>254||!/^\S+@[^\s@]+\.[^\s@]+$/.test(email)||email.split('@').length!==2)throw invalid('A valid email is required.'); return email; }
function normalizeDisplayName(value) { if(typeof value!=='string'||value.trim().length<2||value.trim().length>100)throw invalid('Display name must contain 2–100 characters.'); return value.trim(); }
function validatePassword(value,min=8) { if(typeof value!=='string'||value.length<min||value.length>128)throw invalid(`Password must contain ${min}–128 characters.`); return value; }
function registration(body) { if(!exactObject(body,['displayName','email','password']))throw invalid('Only displayName, email and password are accepted.'); return {displayName:normalizeDisplayName(body.displayName),email:normalizeEmail(body.email),password:validatePassword(body.password)}; }
function credentials(body) { if(!exactObject(body,['email','password']))return null; try{return {email:normalizeEmail(body.email),password:validatePassword(body.password)};}catch{return null;} }
function createAuthThrottle({now=Date.now,windowMs=600000,maxKeys=10000}={}) {
 if(!Number.isSafeInteger(windowMs)||windowMs<1||!Number.isSafeInteger(maxKeys)||maxKeys<1)throw new Error('Invalid authentication limits.');
 const records=new Map();
 return { consume(key,limit) {const t=now();for(const [k,r] of records)if(t>=r.until)records.delete(k);const r=records.get(key);if(r&&r.count>=limit||!r&&records.size>=maxKeys)throw Object.assign(new Error('Too many authentication requests. Please retry later.'),{status:429,code:'RATE_LIMITED'});if(r)r.count++;else records.set(key,{count:1,until:t+windowMs});} };
}
module.exports={normalizeEmail,normalizeDisplayName,validatePassword,registration,credentials,createAuthThrottle};

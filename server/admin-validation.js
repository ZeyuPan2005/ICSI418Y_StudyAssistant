'use strict';
const {createHash}=require('node:crypto');
function domain(message,code='INVALID_REQUEST',status=400){return Object.assign(new Error(message),{code,status});}
function bodyFields(body,allowed,required=[]){if(!body||typeof body!=='object'||Array.isArray(body)||!Object.keys(body).length||Object.keys(body).some(k=>!allowed.includes(k))||required.some(k=>!Object.hasOwn(body,k)))throw domain('Invalid request fields.');return body;}
function text(value,min,max,label){if(typeof value!=='string'||value.trim().length<min||value.trim().length>max)throw domain(`${label} must contain ${min}–${max} characters.`);return value.trim();}
function oneOf(value,allowed,label){if(!allowed.includes(value))throw domain(`Invalid ${label}.`);return value;}
function identifier(value){return text(value,1,200,'Identifier');}
function pageQuery(scope,raw={},enums={},search=true){
 const allowed=['limit','cursor',...Object.keys(enums),...(search?['q']:[])];if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).some(k=>!allowed.includes(k)))throw domain('Invalid query fields.');
 const limit=raw.limit===undefined?50:typeof raw.limit==='string'&&/^\d{1,3}$/.test(raw.limit)?Number(raw.limit):NaN;if(!Number.isInteger(limit)||limit<1||limit>100)throw domain('Limit must be between 1 and 100.');
 const filters={};for(const [key,values] of Object.entries(enums))if(raw[key]!==undefined)filters[key]=oneOf(raw[key],values,key);
 const q=raw.q===undefined?null:text(raw.q,1,100,'Search').toLowerCase();
 const fingerprint=createHash('sha256').update(JSON.stringify([scope,filters,q])).digest('base64url');let after=null;
 if(raw.cursor!==undefined){try{if(typeof raw.cursor!=='string'||raw.cursor.length>1024||! /^[A-Za-z0-9_-]+$/.test(raw.cursor))throw Error();const decoded=JSON.parse(Buffer.from(raw.cursor,'base64url').toString('utf8'));if(!decoded||decoded.scope!==fingerprint||typeof decoded.id!=='string'||!decoded.id.length||decoded.id.length>200)throw Error();after=decoded.id;}catch{throw domain('Invalid or mismatched cursor.');}}
 return {filters,q,after,take:limit+1,limit,fingerprint};
}
function pageResult(rows,query,project){const visible=rows.slice(0,query.limit);return {data:{items:visible.map(project)},page:{nextCursor:rows.length>query.limit?Buffer.from(JSON.stringify({scope:query.fingerprint,id:visible.at(-1).id})).toString('base64url'):null}};}
function userView(u){return {userId:u.id,displayName:u.displayName,email:u.email,role:u.role,accountState:u.accountState};}
function courseView(c){return {courseId:c.id,code:c.code,name:c.name,academicYear:c.academicYear,term:c.term,section:c.section,calendarTimezone:c.calendarTimezone,state:c.state};}
function lifecycleOnly(body,stateField,otherFields){bodyFields(body,[stateField,...otherFields]);if(Object.hasOwn(body,stateField)&&Object.keys(body).length!==1)throw domain('Lifecycle updates must be separate.');return body;}
module.exports={domain,bodyFields,text,oneOf,identifier,pageQuery,pageResult,userView,courseView,lifecycleOnly};

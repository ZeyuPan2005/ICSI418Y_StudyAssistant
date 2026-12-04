'use strict';
const crypto=require('node:crypto');
const {normalizeDisplayName,normalizeEmail,validatePassword}=require('../auth-validation');
const {connectMongo,ensureIndexes,createMongoRepositories}=require('./mongo-repositories');
async function bootstrapAdmin(repositories,env=process.env){
 if(env.BOOTSTRAP_ADMIN!=='true')throw new Error('Admin bootstrap requires explicit BOOTSTRAP_ADMIN=true.');
 const email=normalizeEmail(env.ADMIN_BOOTSTRAP_EMAIL),displayName=normalizeDisplayName(env.ADMIN_BOOTSTRAP_DISPLAY_NAME),password=validatePassword(env.ADMIN_BOOTSTRAP_PASSWORD,12);
 const existing=await repositories.findUserByEmailAnyState(email);
 if(existing){if(existing.role!=='Admin')throw new Error('Admin bootstrap email conflicts with an existing non-Admin account.');return {created:false,userId:existing.id,accountState:existing.accountState};}
 const salt=crypto.randomBytes(16).toString('hex');const user={id:`user-${crypto.randomUUID()}`,displayName,email,normalizedEmail:email,role:'Admin',accountState:'active',authVersion:0,salt,passwordHash:crypto.scryptSync(password,salt,32).toString('hex')};
 try{await repositories.createUser(user);}catch(error){if(error?.code!==11000)throw error;const concurrent=await repositories.findUserByEmailAnyState(email);if(!concurrent||concurrent.role!=='Admin')throw new Error('Admin bootstrap identity conflict.');return {created:false,userId:concurrent.id,accountState:concurrent.accountState};}
 return {created:true,userId:user.id,accountState:'active'};
}
async function main(){
 require('dotenv').config({path:require('node:path').join(__dirname,'..','.env')});
 if(process.env.BOOTSTRAP_ADMIN!=='true'||!process.env.MONGO_URI)throw new Error('Explicit bootstrap opt-in and database configuration required.');
 // Validate before connecting; secrets are never logged.
 normalizeEmail(process.env.ADMIN_BOOTSTRAP_EMAIL);normalizeDisplayName(process.env.ADMIN_BOOTSTRAP_DISPLAY_NAME);validatePassword(process.env.ADMIN_BOOTSTRAP_PASSWORD,12);
 const connection=await connectMongo();try{await ensureIndexes(connection.db);const r=await bootstrapAdmin(createMongoRepositories(connection.db));console.log(r.created?'Admin account provisioned.':'Existing Admin account preserved.');}finally{await connection.close();}
}
if(require.main===module)main().catch(()=>{console.error('Admin bootstrap failed. Verify opt-in, credentials, database configuration and identity conflicts.');process.exitCode=1;});
module.exports={bootstrapAdmin};

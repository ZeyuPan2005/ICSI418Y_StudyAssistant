'use strict';
const express=require('express');
const {mountAdminCourseRoutes}=require('./course-management-router');
function createAdminRouter({service,courseService}){
 const router=express.Router();router.use((req,res,next)=>{if(!req.user)return res.status(401).json({error:{code:'UNAUTHENTICATED',message:'Authentication required.'}});if(req.authContext?.namespace!=='admin'||req.user.role!=='Admin')return res.status(403).json({error:{code:'FORBIDDEN',message:'Admin access is required.'}});next();});
 const run=fn=>(req,res,next)=>Promise.resolve(fn(req,res)).catch(next);
 for(const [plural,singular] of [['users','User'],['courses','Course']]){
  const path=`/${plural}`;
  router.get(path,run(async(req,res)=>res.json(await service[`list${singular}s`](req.user,req.query))));
  router.get(path+'/:id',run(async(req,res)=>res.json({data:await service[`get${singular}`](req.user,req.params.id)})));
  router.post(path,run(async(req,res)=>res.status(201).json({data:await service[`create${singular}`](req.user,req.body)})));
  router.patch(path+'/:id',run(async(req,res)=>res.json({data:await service[`update${singular}`](req.user,req.params.id,req.body)})));
 }
 if(courseService)mountAdminCourseRoutes(router,{service:courseService});
 return router;
}
module.exports={createAdminRouter};

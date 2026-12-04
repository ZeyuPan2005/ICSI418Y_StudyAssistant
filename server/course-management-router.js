'use strict';
const express=require('express');
const run=fn=>(req,res,next)=>Promise.resolve(fn(req,res)).catch(next);
function mountTopicRoutes(router,{service,role,path}){
 router.get(path,run(async(req,res)=>res.json(await service.listTopics(req.user,req.params.courseId,role,req.query))));
 router.post(path,run(async(req,res)=>res.status(201).json({data:await service.createTopic(req.user,req.params.courseId,role,req.body)})));
 router.patch(path+'/:topicId',run(async(req,res)=>res.json({data:await service.updateTopic(req.user,req.params.courseId,role,req.params.topicId,req.body)})));
}
function mountAdminCourseRoutes(router,{service}){
 mountTopicRoutes(router,{service,role:'admin',path:'/courses/:courseId/topics'});const path='/courses/:courseId/memberships';
 router.get(path,run(async(req,res)=>res.json(await service.listMemberships(req.user,req.params.courseId,req.query))));
 router.post(path,run(async(req,res)=>res.status(201).json({data:await service.createMembership(req.user,req.params.courseId,req.body)})));
 router.patch(path+'/:userId',run(async(req,res)=>res.json({data:await service.updateMembership(req.user,req.params.courseId,req.params.userId,req.body)})));
}
function createTeacherTopicsRouter({service}){const router=express.Router();mountTopicRoutes(router,{service,role:'teacher',path:'/courses/:courseId/topics'});return router;}
module.exports={mountAdminCourseRoutes,createTeacherTopicsRouter};

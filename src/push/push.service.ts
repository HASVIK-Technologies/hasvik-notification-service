import { Injectable, BadRequestException } from '@nestjs/common';
import { MongoService } from '@hasvik-technologies/shared-services/mongo';
import { PushDeviceSchema, PushInboxSchema } from '@hasvik-technologies/shared-services/mongo/schemas/push.schema';
import type { MongoModels } from '../mongo/mongo.models';
import { isObjectIdOrHexString } from 'mongoose';
import { getApps, initializeApp, cert } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';
PushInboxSchema.add({ businessName: String, templateCode: String });
@Injectable()
export class PushService {
 constructor(private readonly mongo:MongoService<MongoModels>) {}
 private get connection(){return this.mongo.models.notificationLog.db;}
 private get devices(){return this.connection.model('PushDevice',PushDeviceSchema);}
 private get inbox(){return this.connection.model('PushInbox',PushInboxSchema);}
 scope(tenantId:string,userId:string){if(!isObjectIdOrHexString(tenantId)||!isObjectIdOrHexString(userId)) throw new BadRequestException('Invalid identity');return {tenantId,userId};}
 async register(tenantId:string,userId:string,token:string,deviceId:string){const scope=this.scope(tenantId,userId); if(typeof token!=='string'||token.length<20||token.length>4096||typeof deviceId!=='string'||deviceId.length>128||!deviceId) throw new BadRequestException('Invalid device'); await this.devices.updateMany({...scope,deviceId,token:{$ne:token}},{$set:{active:false}}); await this.devices.updateOne({token},{$set:{...scope,deviceId,active:true}},{upsert:true});return {ok:true};}
 async remove(tenantId:string,userId:string,deviceId:string){await this.devices.updateMany({...this.scope(tenantId,userId),deviceId},{$set:{active:false}});return {ok:true};}
 async list(tenantId:string,userId:string,page:number){const scope=this.scope(tenantId,userId);const p=Math.max(1,Math.min(1000,Math.floor(Number(page)||1))); const [items,unread]=await Promise.all([this.inbox.find(scope).sort({createdAt:-1,_id:-1}).skip((p-1)*20).limit(20).lean(),this.inbox.countDocuments({...scope,isRead:false})]);return {items,unread};}
 async read(tenantId:string,userId:string,id?:string){const scope=this.scope(tenantId,userId);if(id&&!isObjectIdOrHexString(id))throw new BadRequestException('Invalid ID');await this.inbox.updateMany({...scope,...(id?{_id:id}:{}),isRead:false},{$set:{isRead:true,readAt:new Date()}});return {ok:true};}
 async deliver(tenantId:string,userId:string,notificationId:string,title:string,body:string,actionUrl:string,businessName = '',templateCode = ''){actionUrl = /^\/(follow-ups|businesses)\/[a-f0-9]{24}$/i.test(actionUrl) ? actionUrl : '';const scope=this.scope(tenantId,userId); await this.inbox.updateOne({notificationId},{$setOnInsert:{...scope,title,body,actionUrl,businessName,templateCode,isRead:false}},{upsert:true});const devices=await this.devices.find({...scope,active:true}).select('token').lean();if(!devices.length)return 'inbox-only';const app=getApps().find(a=>a.name==='hasvik-push')??initializeApp({credential:cert({projectId:process.env.FIREBASE_PROJECT_ID!,clientEmail:process.env.FIREBASE_CLIENT_EMAIL!,privateKey:process.env.FIREBASE_PRIVATE_KEY!.replace(/\\n/g,'\n').trim()})},'hasvik-push');let retry=false;for(let i=0;i<devices.length;i+=500){const chunk=devices.slice(i,i+500);const result=await getMessaging(app).sendEachForMulticast({tokens:chunk.map(d=>String(d.token)),data:{notificationId,title:'HASVIK CRM',body:'You have a new notification',actionUrl}});for(let j=0;j<result.responses.length;j++){const response=result.responses[j];if(response.success)continue;const code=response.error?.code;if(code==='messaging/registration-token-not-registered'||code==='messaging/invalid-registration-token')await this.devices.updateOne({...scope,token:chunk[j].token},{$set:{active:false}});else retry=true;}}if(retry)throw new Error('Push delivery incomplete');return 'firebase-accepted';}
}

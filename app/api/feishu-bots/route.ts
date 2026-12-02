import {env} from 'cloudflare:workers';
import {access,isCloudAdmin,success,failure} from '@/lib/http';
import {addFeishuBot,deleteFeishuBot,getFeishuSendEnabled,listFeishuBots,setFeishuSendEnabled,toggleFeishuBot} from '@/lib/feishu-bots';

export async function GET(req:Request){
  try{
    await access(req);
    const [rawBots,sendEnabled]=await Promise.all([listFeishuBots(env),getFeishuSendEnabled(env)]);
    const maskWebhook=process.env.NEXT_PUBLIC_RUNTIME_ENV==='cloud'&&!isCloudAdmin(req);
    const bots=maskWebhook?rawBots.map(b=>({...b,webhookUrl:''})):rawBots;
    return success({bots,sendEnabled});
  }catch(e){
    return failure(e);
  }
}

export async function POST(req:Request){
  try{
    await access(req);
    const body=await req.json() as {action?:string;name?:string;webhookUrl?:string;signingSecret?:string;id?:string;enabled?:boolean};
    if(body.action==='toggleSend'){
      const sendEnabled=await setFeishuSendEnabled(!!body.enabled);
      return success({sendEnabled});
    }
    if(body.action==='add'){
      const bot=await addFeishuBot({name:String(body.name??''),webhookUrl:String(body.webhookUrl??''),signingSecret:body.signingSecret?String(body.signingSecret):undefined});
      return success({bot});
    }
    if(body.action==='toggleBot'){
      if(!body.id)throw new Error('缺少机器人 ID');
      await toggleFeishuBot(body.id,!!body.enabled);
      return success({ok:true});
    }
    if(body.action==='delete'){
      if(!body.id)throw new Error('缺少机器人 ID');
      await deleteFeishuBot(body.id);
      return success({ok:true});
    }
    throw new Error('不支持的操作');
  }catch(e){
    return failure(e);
  }
}

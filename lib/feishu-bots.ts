import {getDb} from '@/db';
import {validateWebhook} from './feishu';

export type FeishuBotRecord={
  id:string;
  name:string;
  webhookUrl:string;
  signingConfigured:boolean;
  enabled:boolean;
  source:'db'|'env';
  createdAt:string;
};

export type FeishuBotTarget={
  id:string;
  name:string;
  webhookUrl:string;
  signingSecret?:string;
};

async function ensureTables(){
  const db=getDb();
  const client=(db as unknown as {$client?:{prepare:(sql:string)=>{run:()=>Promise<unknown>}}})?.$client;
  if(!client)return;
  await client.prepare(`CREATE TABLE IF NOT EXISTS feishu_bots (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    webhook_url TEXT NOT NULL,
    signing_secret TEXT,
    enabled INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  )`).run();
  await client.prepare(`CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`).run();
}

function getClient(){
  const db=getDb();
  return (db as unknown as {$client:{prepare:(sql:string)=>{bind:(...args:unknown[])=>{all:<T>()=>Promise<{results?:T[]}>;first:<T>()=>Promise<T|null>;run:()=>Promise<unknown>};all:<T>()=>Promise<{results?:T[]}>;first:<T>()=>Promise<T|null>;run:()=>Promise<unknown>}}}).$client;
}

export async function getFeishuSendEnabled(env:{FEISHU_SEND_ENABLED?:string}):Promise<boolean>{
  await ensureTables();
  const row=await getClient().prepare('SELECT value FROM app_settings WHERE key = ?').bind('feishu_send_enabled').first<{value:string}>();
  if(row)return row.value==='true';
  return env.FEISHU_SEND_ENABLED==='true';
}

export async function setFeishuSendEnabled(enabled:boolean):Promise<boolean>{
  await ensureTables();
  const now=new Date().toISOString();
  await getClient().prepare(
    'INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at'
  ).bind('feishu_send_enabled',enabled?'true':'false',now).run();
  return enabled;
}

export async function listFeishuBots(env:{FEISHU_WEBHOOK_URL?:string;FEISHU_SIGNING_SECRET?:string}):Promise<FeishuBotRecord[]>{
  await ensureTables();
  const res=await getClient().prepare('SELECT id, name, webhook_url, signing_secret, enabled, created_at FROM feishu_bots ORDER BY created_at ASC').all<{
    id:string;name:string;webhook_url:string;signing_secret:string|null;enabled:number;created_at:string;
  }>();
  const bots:FeishuBotRecord[]=(res.results??[]).map(r=>({
    id:r.id,
    name:r.name,
    webhookUrl:r.webhook_url,
    signingConfigured:!!r.signing_secret,
    enabled:r.enabled===1,
    source:'db',
    createdAt:r.created_at,
  }));
  if(env.FEISHU_WEBHOOK_URL){
    try{
      const valid=validateWebhook(env.FEISHU_WEBHOOK_URL);
      if(!bots.some(b=>b.webhookUrl===valid)){
        bots.unshift({
          id:'env-default',
          name:'环境变量默认机器人',
          webhookUrl:valid,
          signingConfigured:!!env.FEISHU_SIGNING_SECRET,
          enabled:true,
          source:'env',
          createdAt:'',
        });
      }
    }catch{}
  }
  return bots;
}

export async function listActiveFeishuTargets(env:{FEISHU_WEBHOOK_URL?:string;FEISHU_SIGNING_SECRET?:string}):Promise<FeishuBotTarget[]>{
  await ensureTables();
  const res=await getClient().prepare('SELECT id, name, webhook_url, signing_secret FROM feishu_bots WHERE enabled = 1 ORDER BY created_at ASC').all<{
    id:string;name:string;webhook_url:string;signing_secret:string|null;
  }>();
  const targets:FeishuBotTarget[]=(res.results??[]).map(r=>({
    id:r.id,
    name:r.name,
    webhookUrl:r.webhook_url,
    signingSecret:r.signing_secret??undefined,
  }));
  if(env.FEISHU_WEBHOOK_URL){
    try{
      const valid=validateWebhook(env.FEISHU_WEBHOOK_URL);
      if(!targets.some(t=>t.webhookUrl===valid)){
        targets.unshift({id:'env-default',name:'环境变量默认机器人',webhookUrl:valid,signingSecret:env.FEISHU_SIGNING_SECRET});
      }
    }catch{}
  }
  return targets;
}

export async function addFeishuBot(input:{name:string;webhookUrl:string;signingSecret?:string}):Promise<FeishuBotRecord>{
  await ensureTables();
  const name=input.name.trim();
  if(!name)throw new Error('请输入机器人名称');
  const webhookUrl=validateWebhook(input.webhookUrl.trim());
  const signingSecret=input.signingSecret?.trim()||null;
  const id=`bot_${Date.now()}_${Math.random().toString(36).slice(2,7)}`;
  const createdAt=new Date().toISOString();
  await getClient().prepare(
    'INSERT INTO feishu_bots (id, name, webhook_url, signing_secret, enabled, created_at) VALUES (?, ?, ?, ?, 1, ?)'
  ).bind(id,name,webhookUrl,signingSecret,createdAt).run();
  return {id,name,webhookUrl,signingConfigured:!!signingSecret,enabled:true,source:'db',createdAt};
}

export async function toggleFeishuBot(id:string,enabled:boolean):Promise<void>{
  await ensureTables();
  await getClient().prepare('UPDATE feishu_bots SET enabled = ? WHERE id = ?').bind(enabled?1:0,id).run();
}

export async function deleteFeishuBot(id:string):Promise<void>{
  await ensureTables();
  await getClient().prepare('DELETE FROM feishu_bots WHERE id = ?').bind(id).run();
}

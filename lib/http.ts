import {env} from 'cloudflare:workers';

function workerEnv(key:string){
  const bag=env as unknown as Record<string,string|undefined>|undefined;
  return (bag?.[key]??process.env[key]??'').trim();
}
export function hasCloudAdminConfigured(){
  return Boolean(workerEnv('CLOUD_ADMIN_TOKEN'));
}
export function isCloudAdmin(req:Request){
  const adminExpected=workerEnv('CLOUD_ADMIN_TOKEN');
  const adminProvided=(req.headers.get('x-cloud-admin-token')||'').trim();
  return Boolean(adminExpected&&adminProvided===adminExpected);
}
export async function access(req:Request){
  if(req.method!=='GET'){
    if(process.env.NEXT_PUBLIC_RUNTIME_ENV==='cloud'){
      const expected=workerEnv('CLOUD_CRON_TOKEN');
      const provided=(req.headers.get('x-cloud-cron-token')||'').trim();
      if((expected&&provided===expected)||isCloudAdmin(req))return;
      const err=new Error('云端只读看板模式，禁止外部写入操作') as Error&{status?:number};
      err.status=403;
      throw err;
    }
    const origin=req.headers.get('origin');
    if(origin&&origin!==new URL(req.url).origin)throw new Error('拒绝跨站写入');
  }
}
export const success=(data:unknown)=>Response.json({data},{headers:{'Cache-Control':'no-store'}});
export function failure(e:unknown){
  const status=typeof e==='object'&&e!==null&&'status' in e&&typeof (e as {status?:unknown}).status==='number'?(e as {status:number}).status:400;
  const message=e instanceof Error?e.message:'服务暂不可用';
  console.error('FearDesk request:',message);
  return Response.json({error:message},{status,headers:{'Cache-Control':'no-store'}});
}

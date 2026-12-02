import {hasCloudAdminConfigured,isCloudAdmin,success,failure} from '@/lib/http';

export async function POST(req:Request){
  try{
    if(process.env.NEXT_PUBLIC_RUNTIME_ENV!=='cloud'){
      return success({unlocked:true});
    }
    if(!hasCloudAdminConfigured()){
      const err=new Error('云端未配置管理员口令') as Error&{status?:number};
      err.status=403;
      throw err;
    }
    if(!isCloudAdmin(req)){
      const err=new Error('管理员口令错误') as Error&{status?:number};
      err.status=403;
      throw err;
    }
    return success({unlocked:true});
  }catch(e){
    return failure(e);
  }
}

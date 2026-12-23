import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {validateSnapshot,readSnapshot,protectSnapshot,writeSnapshotAtomic} from './wiki_snapshot.mjs';
const DATA='data/ta_wiki_entries.json';
const approved=new Set(['https://github.com/treasureGrove/TAWEBTOOL.git','git@github.com:treasureGrove/TAWEBTOOL.git','ssh://git@github.com/treasureGrove/TAWEBTOOL.git']);
const env={...process.env,GIT_TERMINAL_PROMPT:'0',GIT_SSH_COMMAND:'ssh -o BatchMode=yes -o StrictHostKeyChecking=yes -o ConnectTimeout=15'};
function git(dir,args,options={}) {
  return execFileSync('git',['-C',dir,'-c','core.autocrlf=false',...args],{env,encoding:'utf8',maxBuffer:16*1024*1024,stdio:['ignore','pipe','pipe'],...options});
}
const bytes = x=>Buffer.from(JSON.stringify(x,null,2)+'\n');
function same(a,b){return bytes(a).equals(bytes(b));}
export async function preflightWiki({remote,liveFile,workingRoot=os.tmpdir(),testLocal=false}) {
  if (!testLocal && !approved.has(remote)) throw new Error('Unapproved Wiki remote');
  const dir=await fs.mkdtemp(path.join(workingRoot,'ta-wiki-preflight-'));
  await fs.chmod(dir,0o700);
  try {
    git(dir,['init','--quiet']);
    git(dir,['remote','add','origin',remote]);
    git(dir,['config','remote.origin.promisor','true']);
    git(dir,['config','remote.origin.partialclonefilter','blob:none']);
    git(dir,['fetch','--depth=1','--filter=blob:none','origin','refs/heads/main']);
    const ref=git(dir,['rev-parse','FETCH_HEAD']).trim();
    const remoteEntries=validateSnapshot(JSON.parse(git(dir,['show',ref+':'+DATA])),'remote preflight');
    if(!same(remoteEntries,await readSnapshot(liveFile))) throw new Error('Remote and live Wiki differ; preserve pending and last-good for recovery');
    return {commit:ref,count:remoteEntries.length};
  } finally { await fs.rm(dir,{recursive:true,force:true}); }
}
export async function syncWiki({remote,liveFile,beforeFile,stagedFile,userName,userEmail,workingRoot=os.tmpdir(),beforePush=null,afterPush=null,testLocal=false,verifyUrl=null}) {
  if (!testLocal && !approved.has(remote)) throw new Error('Unapproved Wiki remote');
  const liveBytes=await fs.readFile(liveFile);
  const prior=await readSnapshot(beforeFile);
  const staged=await readSnapshot(stagedFile);
  if (!same(await readSnapshot(liveFile),prior)) throw new Error('Live changed while collecting');
  const protectedEntries=protectSnapshot(prior,staged).entries;
  if(!same(protectedEntries,staged)) throw new Error('Unprotected staged candidate; no sync');
  const dir=await fs.mkdtemp(path.join(workingRoot,'ta-wiki-git-'));
  await fs.chmod(dir,0o700);
  try {
    git(dir,['init','--quiet']);
    git(dir,['remote','add','origin',remote]);
    git(dir,['config','remote.origin.promisor','true']);
    git(dir,['config','remote.origin.partialclonefilter','blob:none']);
    git(dir,['fetch','--depth=1','--filter=blob:none','origin','refs/heads/main']);
    const base=git(dir,['rev-parse','FETCH_HEAD']).trim();
    const original=validateSnapshot(JSON.parse(git(dir,['show',base+':'+DATA])),'remote baseline');
    if (!same(original,prior)) throw new Error('Remote Wiki differs from pre-collect snapshot; manual reconciliation needed');
    git(dir,['update-ref','HEAD',base]);
    git(dir,['read-tree',base]);
    await fs.mkdir(path.join(dir,'data'),{recursive:true});
    await fs.writeFile(path.join(dir,DATA),bytes(staged));
    git(dir,['add','--',DATA]);
    const names=git(dir,['diff','--cached','--name-only']).trim().split(/\r?\n/).filter(Boolean);
    if (names.some(x=>x!==DATA)) throw new Error('Unexpected staged paths; refusing push');
    let target=base;
    if(names.length){
      // This clone has only an index plus the Wiki file. Commit-tree avoids refreshing
      // the absent deployment working tree or lazily fetching unrelated assets.
      const stagedObject=git(dir,['ls-files','--stage','--',DATA]).trim().split(/\s+/)[1];
      git(dir,['cat-file','-e',stagedObject+'^{blob}']);
      // All unchanged paths are inherited from the verified promisor parent tree.
      const tree=git(dir,['write-tree','--missing-ok']).trim();
      target=git(dir,['-c','user.name='+userName,'-c','user.email='+userEmail,'commit-tree',tree,'-p',base,'-m','Update TA Wiki snapshot']).trim();
      git(dir,['update-ref','HEAD',target,base]);
      if(beforePush) await beforePush();
      if(!(await fs.readFile(liveFile)).equals(liveBytes)) throw new Error('Live changed before push');
      git(dir,['push','origin','HEAD:refs/heads/main']);
      if(afterPush) await afterPush();
    }
    const observed=git(dir,['ls-remote','origin','refs/heads/main']).trim().split(/\s+/)[0];
    if(observed!==target) throw new Error('Remote moved after push; keep live last-good for reconciliation');
    const committed=Buffer.from(git(dir,['show',target+':'+DATA]));
    if(!committed.equals(bytes(staged))) throw new Error('Committed and staged bytes differ');
    if(!(await fs.readFile(liveFile)).equals(liveBytes)) throw new Error('Live changed before publish');
    const published=await writeSnapshotAtomic(liveFile,staged,liveBytes);
    if(!published.equals(committed) || !(await fs.readFile(liveFile)).equals(committed)) throw new Error('Live/remote byte check failed');
    const finalRef=git(dir,['ls-remote','origin','refs/heads/main']).trim().split(/\s+/)[0];
    if(finalRef!==target) throw new Error('Remote advanced during publish; verify before next collection');
    if(verifyUrl){
      const targetUrl=new URL(verifyUrl);
      targetUrl.searchParams.set('wiki-sync',target);
      const response=await fetch(targetUrl,{cache:'no-store',signal:AbortSignal.timeout(20000)});
      if(!response.ok || !Buffer.from(await response.arrayBuffer()).equals(committed)) throw new Error('Public Wiki readback mismatch; file and Git committed, inspect serving/cache');
    }
    return {commit:target,count:staged.length,changed:names.length>0};
  } finally {
    // Only the process-created temporary directory is removed. Never touch the deployed worktree.
    await fs.rm(dir,{recursive:true,force:true});
  }
}
async function main(){
  if(process.argv[2]==='--preflight'){
    const site=process.argv[3];
    if(!site) throw new Error('usage: wiki_git_sync.mjs --preflight SITE');
    console.log(JSON.stringify(await preflightWiki({remote:git(site,['remote','get-url','origin']).trim(),liveFile:path.join(site,DATA)})));
    return;
  }
  const [site,beforeFile,stagedFile]=process.argv.slice(2);
  if(!site||!beforeFile||!stagedFile) throw new Error('usage: wiki_git_sync.mjs SITE BEFORE STAGED');
  const remote=git(site,['remote','get-url','origin']).trim();
  const userName=git(site,['config','user.name']).trim();
  const userEmail=git(site,['config','user.email']).trim();
  console.log(JSON.stringify(await syncWiki({remote,liveFile:path.join(site,DATA),beforeFile,stagedFile,userName,userEmail,verifyUrl:'https://tools.treasuregrove.art/data/ta_wiki_entries.json'})));
}
if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) main().catch(e=>{console.error('[wiki sync] '+e.message.split('\n')[0]);process.exitCode=1});

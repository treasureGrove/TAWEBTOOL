import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {validateSnapshot, readSnapshot, readSources, protectSnapshot,writeSnapshotAtomic,REVIEWED_WIKI_IDS,AI_FIELDS} from '../wiki_snapshot.mjs';
import {syncWiki,preflightWiki} from '../wiki_git_sync.mjs';
const item=(id,quality='ai-draft')=>({id,title:id,source:'rss',sourceId:'source',sourceUrl:'https://example.invalid/'+id,summary:'a good summary',content:'a solid technical article',quality,aiModel:'test',aiUpdatedAt:'2026-12-21'});
const serial=x=>JSON.stringify(x,null,2)+'\n';
const git=(d,...args)=>execFileSync('git',['-C',d,'-c','core.autocrlf=false',...args],{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
test('live snapshot and actual source JSON validate',async()=>{
 assert.ok((await readSnapshot('data/ta_wiki_entries.json')).length>0);
 assert.ok((await readSources('data/wiki_sources.json')).sources.length);
});
test('protect fallback and missing IDs while preserving a new record',()=>{
 const old=[item('a'),item('b')];
 const changed={...item('a','draft'),summary:'bad',content:'raw fallback',aiUpdatedAt:'2026-12-23'};
 const next=protectSnapshot(old,[changed,item('c','draft')]);
 assert.equal(next.entries.length,3);
 assert.deepEqual(next.entries.find(x=>x.id==='a'),old[0]);
 assert.deepEqual(next.entries.find(x=>x.id==='b'),old[1]);
 assert.deepEqual(next.entries.find(x=>x.id==='c'),item('c','draft'));
 assert.throws(()=>protectSnapshot(old,[{...item('a'),sourceUrl:'https://other.invalid/a'}]),/identity/);
 assert.throws(()=>validateSnapshot([]),/empty/);
 assert.throws(()=>validateSnapshot([item('a'),item('a')]),/duplicate/);
});
test('atomic last-good remains unchanged on invalid or conflicting writes',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'wiki-atomic-test-'));
 const file=path.join(dir,'snapshot.json'); const initial=[item('a')];
 try{
  const b=Buffer.from(serial(initial)); await fs.writeFile(file,b);
  await assert.rejects(writeSnapshotAtomic(file,[]));
  await assert.rejects(writeSnapshotAtomic(file,[item('b')],Buffer.from('old')),/concurrently/);
  assert.deepEqual(await fs.readFile(file),b);
  await writeSnapshotAtomic(file,[...initial,item('b')],b);
  assert.equal((await readSnapshot(file)).length,2);
 }finally{await fs.rm(dir,{recursive:true,force:true})}
});
async function fixture(){
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'wiki-sync-test-'));
 const remote=path.join(dir,'remote.git'), seed=path.join(dir,'seed'), site=path.join(dir,'site');
 await Promise.all([fs.mkdir(remote),fs.mkdir(seed),fs.mkdir(site)]);
 git(remote,'init','--bare');git(seed,'init','-b','main');
 git(seed,'config','user.name','test');git(seed,'config','user.email','test@example.invalid');
 await fs.mkdir(path.join(seed,'data'));
 const old=[item('a')], next=[...old,item('b','draft')];
 await fs.writeFile(path.join(seed,'data','ta_wiki_entries.json'),serial(old));
 await fs.writeFile(path.join(seed,'unrelated.txt'),'keep');
 git(seed,'add','.');git(seed,'commit','-m','base');git(seed,'remote','add','origin',remote);git(seed,'push','-u','origin','main');
 const liveFile=path.join(site,'wiki.json'),beforeFile=path.join(site,'before.json'),stagedFile=path.join(site,'stage.json');
 await fs.writeFile(liveFile,serial(old));await fs.writeFile(beforeFile,serial(old));await fs.writeFile(stagedFile,serial(next));
 return {dir,remote,seed,site,old,next,opts:{remote,liveFile,beforeFile,stagedFile,userName:'test',userEmail:'test@example.invalid',workingRoot:dir,testLocal:true}};
}
test('isolated Git sync only commits Wiki, preserves unrelated source, confirms identical bytes',async()=>{
 const f=await fixture();try{
  const r=await syncWiki(f.opts);assert.equal(r.count,2);
  assert.equal(git(f.seed,'ls-remote','origin','refs/heads/main').split(/\s+/)[0],r.commit);
  git(f.seed,'fetch','origin','main');
  assert.equal(git(f.seed,'show','FETCH_HEAD:unrelated.txt'),'keep');
  assert.equal(git(f.seed,'diff-tree','--no-commit-id','--name-only','-r','FETCH_HEAD'),'data/ta_wiki_entries.json');
  assert.equal(await fs.readFile(f.opts.liveFile,'utf8'),serial(f.next));
  assert.equal(git(f.seed,'show','FETCH_HEAD:data/ta_wiki_entries.json'),serial(f.next).trim());
 }finally{await fs.rm(f.dir,{recursive:true,force:true})}
});
test('remote divergent Wiki refuses sync and leaves last-good live',async()=>{
 const f=await fixture();try{
  await fs.writeFile(path.join(f.seed,'data','ta_wiki_entries.json'),serial([item('a'),item('remote-edit')]));
  git(f.seed,'add','data');git(f.seed,'commit','-m','remote editor');git(f.seed,'push');
  await assert.rejects(syncWiki(f.opts),/Remote Wiki differs/);
  assert.equal(await fs.readFile(f.opts.liveFile,'utf8'),serial(f.old));
 }finally{await fs.rm(f.dir,{recursive:true,force:true})}
});
test('concurrent remote commit rejects non-fast-forward and leaves last-good live',async()=>{
 const f=await fixture();try{
  await assert.rejects(syncWiki({...f.opts,beforePush:async()=>{
   await fs.writeFile(path.join(f.seed,'unrelated.txt'),'concurrent edit');git(f.seed,'add','unrelated.txt');git(f.seed,'commit','-m','concurrent');git(f.seed,'push');
  }}));
  assert.equal(await fs.readFile(f.opts.liveFile,'utf8'),serial(f.old));
 }finally{await fs.rm(f.dir,{recursive:true,force:true})}
});
test('concurrent live edit is not overwritten',async()=>{
 const f=await fixture();try{
  const other=[item('a'),item('local-edit')];
  await assert.rejects(syncWiki({...f.opts,beforePush:async()=>fs.writeFile(f.opts.liveFile,serial(other))}),/Live changed before push/);
  assert.equal(await fs.readFile(f.opts.liveFile,'utf8'),serial(other));
 }finally{await fs.rm(f.dir,{recursive:true,force:true})}
});

test('preflight prevents collector/pending overwrite after push succeeds but publish fails',async()=>{
 const f=await fixture();try{
  const opt={remote:f.remote,liveFile:f.opts.liveFile,workingRoot:f.dir,testLocal:true};
  assert.equal((await preflightWiki(opt)).count,1);
  await assert.rejects(syncWiki({...f.opts,afterPush:async()=>{throw new Error('simulated post-push failure')}}),/post-push failure/);
  assert.equal(await fs.readFile(f.opts.liveFile,'utf8'),serial(f.old));
  assert.equal(await fs.readFile(f.opts.beforeFile,'utf8'),serial(f.old));
  assert.equal(await fs.readFile(f.opts.stagedFile,'utf8'),serial(f.next));
  await assert.rejects(preflightWiki(opt),/preserve pending and last-good/);
  git(f.seed,'fetch','origin','main');assert.equal(git(f.seed,'show','FETCH_HEAD:data/ta_wiki_entries.json'),serial(f.next).trim());
 }finally{await fs.rm(f.dir,{recursive:true,force:true})}
});

test('reviewed WebGPU tutorials preserve approved AI text while retaining refreshed metadata',()=>{
 const old=[...REVIEWED_WIKI_IDS].map(id=>item(id));
 assert.equal(old.length,5);
 const incoming=old.map(e=>({...e,summary:e.summary+' changed',content:e.content+' changed',category:'refreshed',aiUpdatedAt:'2026-12-24'}));
 const next=protectSnapshot(old,incoming);
 assert.equal(next.preserved.length,5);
 for(const e of next.entries){assert.equal(e.category,'refreshed');for(const key of AI_FIELDS) assert.equal(e[key],old.find(p=>p.id===e.id)[key]);}
});
test('ordinary AI updates and unchanged reviewed articles are not blocked',()=>{
 const reviewed=item([...REVIEWED_WIKI_IDS][0]),other=item('normal');
 const fresh={...other,summary:other.summary+' improved',content:other.content+' improved'};
 const r=protectSnapshot([reviewed,other],[reviewed,fresh]);
 assert.deepEqual(r.entries,[reviewed,fresh]);assert.deepEqual(r.preserved,[]);
});


test('two LUT lookup aliases survive metadata refresh without freezing categories or other tags',()=>{
 const ids=['webgpufundamentals-org-webgpu-lessons-webgpu-1dlut-html-bb34d8618b','webgpufundamentals-org-webgpu-lessons-webgpu-3dlut-html-bb884a97e1'];
 const tag='\u8272\u5f69\u67e5\u627e\u8868';
 const old=[...ids,'ordinary'].map(id=>({...item(id),category:'previous',tags:['previous',tag]}));
 const incoming=old.map(e=>({...e,category:'refreshed',tags:['new']}));
 const r=protectSnapshot(old,incoming);
 assert.deepEqual(r.preserved,ids);
 assert.deepEqual(r.entries,incoming.map(e=>ids.includes(e.id)?{...e,tags:['new',tag]}:e));
 assert.deepEqual(protectSnapshot(r.entries,r.entries).entries,r.entries);
 assert.deepEqual(protectSnapshot(r.entries,r.entries).preserved,[]);
 const match=entries=>entries.filter(e=>[e.title,e.category,e.summary,e.content,e.tags.join(' '),e.sourceTitle].join(' ').toLowerCase().includes(tag)).map(e=>e.id);
 assert.deepEqual(match(incoming),[]);
 assert.deepEqual(match(r.entries),ids);
});

test('Godot version-specific sentence survives enrichment without freezing other fields',()=>{
 const id='godotengine-org-article-dev-snapshot-godot-4-9-dev-1-be71d11777';
 const scope="Godot 4.9 dev 1 中仅新建项目默认启用独立渲染线程；既有项目不会自动更改，可在项目设置中手动开启。";
 const prior={...item(id),summary:'prior '+scope,content:'prior body '+scope,category:'old'};
 const candidate={...prior,summary:'next summary with updated rendering details',content:'next body with refreshed CPU-bound testing and renderer description',category:'updated',tags:['new']};
 const r=protectSnapshot([prior,item('normal')],[candidate,item('normal')]);
 assert.deepEqual(r.preserved,[id]);
 assert.deepEqual(r.entries[0],{...candidate,summary:candidate.summary+' '+scope,content:candidate.content+' '+scope});
 assert.deepEqual(r.entries[1],item('normal'));
 assert.deepEqual(protectSnapshot(r.entries,r.entries).entries,r.entries);
 assert.deepEqual(protectSnapshot(r.entries,r.entries).preserved,[]);
 // A short candidate must still be rejected by the unchanged generic protection.
 const short={...r.entries[0],summary:'too short'};
 assert.deepEqual(protectSnapshot(r.entries,[short,item('normal')]).entries[0],r.entries[0]);
 // Exercise the dedicated scope branch with a summary above the existing 60% floor.
 const one={...r.entries[0],summary:'newest detailed rendering thread analysis for CPU-bound projects, profiling steps and known limitations with frame pacing'};
 const x=protectSnapshot(r.entries,[one,item('normal')]);
 assert.deepEqual(x.entries[0],{...one,summary:one.summary+' '+scope});
});

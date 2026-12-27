import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
export const AI_FIELDS = ['summary','content','quality','aiModel','aiUpdatedAt'];
// The five reviewed tutorials preserve their approved text during unattended AI collection.
export const REVIEWED_WIKI_IDS = new Set(['webgpufundamentals-org-webgpu-lessons-webgpu-1dlut-html-bb34d8618b', 'webgpufundamentals-org-webgpu-lessons-webgpu-3dlut-html-bb884a97e1', 'webgpufundamentals-org-webgpu-lessons-webgpu-bind-group-layouts-html-e374027a5c', 'webgpufundamentals-org-webgpu-lessons-webgpu-camera-controls-html-d8bcee04a7', 'webgpufundamentals-org-webgpu-lessons-webgpu-compatibility-mode-html-8c8a8654ed']);
// Keep a reviewed Chinese lookup alias without freezing categories or other tags.
const LUT_ALIAS_IDS = new Set(['webgpufundamentals-org-webgpu-lessons-webgpu-1dlut-html-bb34d8618b','webgpufundamentals-org-webgpu-lessons-webgpu-3dlut-html-bb884a97e1']);
const LUT_ALIAS = '\u8272\u5f69\u67e5\u627e\u8868';
// Preserve the reviewed version-specific default scope for this stable Godot article.
const GODOT_SCOPE_ID = "godotengine-org-article-dev-snapshot-godot-4-9-dev-1-be71d11777";
const GODOT_SCOPE = "Godot 4.9 dev 1 \u4e2d\u4ec5\u65b0\u5efa\u9879\u76ee\u9ed8\u8ba4\u542f\u7528\u72ec\u7acb\u6e32\u67d3\u7ebf\u7a0b\uff1b\u65e2\u6709\u9879\u76ee\u4e0d\u4f1a\u81ea\u52a8\u66f4\u6539\uff0c\u53ef\u5728\u9879\u76ee\u8bbe\u7f6e\u4e2d\u624b\u52a8\u5f00\u542f\u3002";
const nonempty = x => typeof x === 'string' && x.trim().length > 0;
export function validateSnapshot(entries, label='snapshot') {
  if (!Array.isArray(entries) || entries.length === 0) throw new Error(label + ': empty or invalid array');
  const ids = new Set();
  for (const entry of entries) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) throw new Error(label + ': invalid entry');
    for (const key of ['id','title','source','sourceId','sourceUrl','summary','content','quality'])
      if (!nonempty(entry[key])) throw new Error(label + ': invalid ' + key + ' for ' + entry.id);
    if (!['draft','ai-draft'].includes(entry.quality)) throw new Error(label + ': invalid quality');
    if (entry.quality === 'ai-draft' && (!nonempty(entry.aiModel) || !nonempty(entry.aiUpdatedAt))) throw new Error(label + ': missing AI provenance for ' + entry.id);
    if (ids.has(entry.id)) throw new Error(label + ': duplicate ID ' + entry.id);
    ids.add(entry.id);
  }
  return entries;
}
export async function readSnapshot(file) {
  return validateSnapshot(JSON.parse(await fs.readFile(file,'utf8')),file);
}
export async function readSources(file) {
  const config=JSON.parse(await fs.readFile(file,'utf8'));
  if (!Array.isArray(config.sources) || !config.sources.length) throw new Error('Invalid or empty sources');
  const ids=new Set();
  for (const row of config.sources) {
    if (!row || !nonempty(row.id) || !nonempty(row.title) || !nonempty(row.type) || ids.has(row.id)) throw new Error('Invalid/duplicate source ID');
    ids.add(row.id);
  }
  return config;
}
export function protectSnapshot(previous, incoming) {
  validateSnapshot(previous,'prior'); validateSnapshot(incoming,'candidate');
  const old=new Map(previous.map(e=>[e.id,e])); const present=new Set(); const preserved=[];
  const result=incoming.map(raw=>{
    const e={...raw}; const prior=old.get(e.id); present.add(e.id);
    if (!prior) return e;
    if (['source','sourceId','sourceUrl'].some(key=>prior[key]!==e[key])) throw new Error('Source identity mismatch: '+e.id);
    // A known-good AI entry must not be replaced by collector fallback/raw material.
    const regression=prior.quality==='ai-draft' && (e.quality!=='ai-draft' || e.summary.length < prior.summary.length*0.6 || e.content.length < prior.content.length*0.8);
    const reviewedRewrite=prior.quality==='ai-draft' && REVIEWED_WIKI_IDS.has(e.id) && AI_FIELDS.some(key=>e[key]!==prior[key]);
    if (regression || reviewedRewrite) { for(const key of AI_FIELDS) e[key]=prior[key]; preserved.push(e.id); }
    if (LUT_ALIAS_IDS.has(e.id) && Array.isArray(prior.tags) && prior.tags.includes(LUT_ALIAS) && Array.isArray(e.tags) && !e.tags.includes(LUT_ALIAS)) {
      e.tags=[...e.tags,LUT_ALIAS];
      if (!preserved.includes(e.id)) preserved.push(e.id);
    }
    if (e.id===GODOT_SCOPE_ID) {
      for (const key of ['summary','content']) {
        if (typeof prior[key]==='string' && prior[key].includes(GODOT_SCOPE) && !e[key].includes(GODOT_SCOPE)) {
          e[key]=e[key].trimEnd()+' '+GODOT_SCOPE;
          if (!preserved.includes(e.id)) preserved.push(e.id);
        }
      }
    }
    return e;
  });
  // Explicit source removal now needs human review, never an implicit fetch/config failure.
  for(const e of previous) if (!present.has(e.id)) { result.push({...e}); preserved.push(e.id); }
  validateSnapshot(result,'protected candidate');
  return {entries:result,preserved};
}
export async function writeSnapshotAtomic(file, entries, expectedBytes=null) {
  validateSnapshot(entries,'write candidate');
  const raw=Buffer.from(JSON.stringify(entries,null,2)+'\n');
  const stat=await fs.stat(file);
  const tmp=path.join(path.dirname(file),'.wiki-snapshot-'+crypto.randomUUID()+'.tmp');
  let handle;
  try {
    handle=await fs.open(tmp,'wx',stat.mode & 0o777);
    await handle.writeFile(raw);
    if(process.platform!=='win32') await handle.chown(stat.uid,stat.gid);
    await handle.sync(); await handle.close();handle=null;
    if(expectedBytes && !(await fs.readFile(file)).equals(expectedBytes)) throw new Error('Snapshot changed concurrently');
    await fs.rename(tmp,file);
  } finally {
    if(handle) await handle.close();
    await fs.unlink(tmp).catch(e=>{if(e.code!=='ENOENT') throw e});
  }
  return raw;
}

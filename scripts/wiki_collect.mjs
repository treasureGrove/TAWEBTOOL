#!/usr/bin/env node

import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { readSnapshot, readSources, protectSnapshot, writeSnapshotAtomic } from './wiki_snapshot.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
loadDotEnv(path.join(ROOT, '.env'));

const SOURCES_FILE = path.join(ROOT, 'data/wiki_sources.json');
const ENTRIES_FILE = process.env.WIKI_ENTRIES_FILE || path.join(ROOT, 'data/ta_wiki_entries.json');
const MEMORY_FILE = path.join(ROOT, 'data/wiki_memory.json');
const MAX_PER_SOURCE = Number(process.env.WIKI_MAX_PER_SOURCE || 8);
const AI_API_KEY = process.env.WIKI_AI_API_KEY || process.env.DEEPSEEK_API_KEY || process.env.OPENCODE_DEEPSEEK_API_KEY || '';
const AI_BASE_URL = (process.env.WIKI_AI_BASE_URL || 'https://api.deepseek.com').replace(/\/+$/, '');
const AI_MODEL = process.env.WIKI_AI_MODEL || 'deepseek-flash';
const AI_ENABLED = process.env.WIKI_AI !== '0' && Boolean(AI_API_KEY);
const AI_MAX_ENTRIES = Number(process.env.WIKI_AI_MAX_ENTRIES || 40);
const AI_FILTER_ENABLED = AI_ENABLED && process.env.WIKI_AI_FILTER !== '0';
const MIN_RELEVANCE_SCORE = Number(process.env.WIKI_MIN_RELEVANCE_SCORE || 5);
// Local keyword prescreen. Kept deliberately low: it only exists to spare API calls on
// obviously off-topic items, and a high bar here silently drops good articles before the
// AI filter ever sees them. Set WIKI_PRESCREEN_MIN=0 to send every candidate to the model.
const PRESCREEN_MIN_SCORE = Number(process.env.WIKI_PRESCREEN_MIN ?? 2);
// Optional hard cap on how many candidates one run may send to the AI filter (0 = unlimited).
// Guards against a runaway backfill when limits are raised for a catch-up run.
const AI_MAX_FILTER_CALLS = Number(process.env.WIKI_AI_MAX_FILTER_CALLS || 0);
const KEEP_STALE_ENTRIES = process.env.WIKI_KEEP_STALE === '1';

function loadDotEnv(file) {
  try {
    const text = fsSync.readFileSync(file, 'utf8');
    for (const line of text.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const match = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(trimmed);
      if (!match) continue;
      const key = match[1];
      let value = match[2].trim();
      if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1);
      }
      if (!process.env[key]) process.env[key] = value;
    }
  } catch (err) {
    if (err.code !== 'ENOENT') console.warn(`[wiki] failed to load .env: ${err.message}`);
  }
}

const taKeywords = [
  'render', 'rendering', 'renderer', 'shader', 'shading', 'material', 'pbr', 'brdf', 'bsdf',
  'texture', 'gpu', 'graphics', 'unreal', 'unity', 'godot', 'directx', 'd3d12', 'vulkan',
  'metal api', 'opengl', 'webgpu', 'wgsl', 'hlsl', 'glsl', 'spir-v', 'gltf', 'mesh', 'meshlet',
  'asset', 'pipeline', 'performance', 'profiling', 'optimization', 'ray tracing', 'raytracing',
  'path tracing', 'global illumination', 'illumination', 'lighting', 'lightmap', 'shadow',
  'ambient occlusion', 'reflection', 'refraction', 'normal', 'roughness', 'metallic', 'albedo',
  'fresnel', 'ibl', 'lod', 'nanite', 'lumen', 'tessellation', 'subdivision', 'displacement',
  'skinning', 'hair', 'cloth', 'foliage', 'vfx', 'particle', 'niagara', 'volumetric', 'decal',
  'upscaling', 'dlss', 'fsr', 'taa', 'anti-aliasing', 'denoising', 'denoiser', 'post-processing',
  'tone mapping', 'color grading', 'hdr', 'g-buffer', 'deferred', 'compute shader', 'occupancy',
  'bandwidth', 'overdraw', 'draw call', 'renderdoc', 'nsight', 'profiler', 'toolchain',
  'technical artist', 'technical art', 'dcc', 'blender', 'maya', 'houdini', 'substance',
  'neural rendering', 'gaussian splatting', 'nerf', 'diffusion model', 'virtual texture',
  'terrain', 'water rendering', 'fog', 'bloom', 'ssao', 'ssr', 'mipmap', 'texel', 'uv mapping',
  'texture compression', 'astc', 'bc7', 'ktx2', 'render graph', 'frame graph', 'async compute',
  'descriptor', 'bindless', 'shader graph', 'material editor', 'render target', 'gbuffer'
];

const weightedKeywords = new Map([
  ['shader', 4],
  ['hlsl', 4],
  ['glsl', 4],
  ['wgsl', 4],
  ['spir-v', 3],
  ['pbr', 4],
  ['brdf', 4],
  ['bsdf', 3],
  ['fresnel', 3],
  ['ibl', 3],
  ['rendering', 3],
  ['renderer', 3],
  ['render pipeline', 4],
  ['render graph', 4],
  ['frame graph', 3],
  ['gpu performance', 4],
  ['gpu profiler', 4],
  ['profiling', 3],
  ['optimization', 2],
  ['occupancy', 3],
  ['texture compression', 4],
  ['normal map', 4],
  ['roughness', 3],
  ['metallic', 3],
  ['material', 2],
  ['material editor', 3],
  ['shader graph', 3],
  ['mesh', 2],
  ['meshlet', 4],
  ['mesh shader', 4],
  ['nanite', 3],
  ['lod', 2],
  ['tessellation', 3],
  ['subdivision', 3],
  ['gltf', 3],
  ['directx', 3],
  ['d3d12', 3],
  ['vulkan', 3],
  ['webgpu', 3],
  ['opengl', 3],
  ['metal api', 3],
  ['unreal', 2],
  ['unity', 2],
  ['godot', 2],
  ['ray tracing', 3],
  ['raytracing', 3],
  ['path tracing', 4],
  ['global illumination', 4],
  ['illumination', 3],
  ['indirect lighting', 3],
  ['lighting', 2],
  ['lightmap', 3],
  ['shadow map', 3],
  ['shadow', 2],
  ['ambient occlusion', 3],
  ['ssao', 3],
  ['ssr', 3],
  ['reflection probe', 3],
  ['volumetric', 3],
  ['shading', 3],
  ['compute shader', 4],
  ['wave intrinsics', 4],
  ['divergence', 3],
  ['bindless', 4],
  ['descriptor', 3],
  ['upscaling', 3],
  ['dlss', 4],
  ['fsr', 4],
  ['taa', 3],
  ['anti-aliasing', 3],
  ['denoising', 3],
  ['denoiser', 3],
  ['post-processing', 3],
  ['tone mapping', 3],
  ['color grading', 2],
  ['hdr', 2],
  ['g-buffer', 4],
  ['gbuffer', 4],
  ['deferred', 3],
  ['bandwidth', 3],
  ['overdraw', 3],
  ['draw call', 3],
  ['renderdoc', 4],
  ['nsight', 4],
  ['neural rendering', 4],
  ['gaussian splatting', 4],
  ['nerf', 3],
  ['diffusion model', 2],
  ['virtual texture', 3],
  ['terrain', 2],
  ['vfx', 2],
  ['particle', 2],
  ['niagara', 3],
  ['technical artist', 4],
  ['technical art', 4],
  ['dcc', 3],
  ['blender', 2],
  ['maya', 2],
  ['houdini', 2],
  ['substance', 2],
  ['toolchain', 2],
  ['asset pipeline', 4],
  ['texture', 2],
  ['gpu', 2],
  ['graphics', 2]
]);

const noisePatterns = [
  /adblock/i,
  /cookie/i,
  /subscribe/i,
  /newsletter/i,
  /privacy policy/i,
  /sign in/i,
  /log in/i,
  /whitelisting this site/i,
  /press release/i,
  /we are hiring/i,
  /job opening/i,
  /career/i,
  /coupon/i,
  /sale/i,
  /sponsored/i
];

function today() {
  return new Date().toISOString().slice(0, 10);
}

function slug(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/https?:\/\//g, '')
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || 'entry';
}

function idFor(value) {
  const hash = crypto.createHash('sha1').update(String(value)).digest('hex').slice(0, 10);
  return slug(value) + '-' + hash;
}

function decodeEntities(value) {
  return String(value || '')
    .replace(/<!\[CDATA\[/g, '')
    .replace(/\]\]>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#0*39;/g, "'")
    .replace(/&#(\d+);/g, (match, code) => (Number(code) < 0x10ffff ? String.fromCharCode(Number(code)) : ''))
    .replace(/&#x([0-9a-f]+);/gi, (match, code) => (parseInt(code, 16) < 0x10ffff ? String.fromCharCode(parseInt(code, 16)) : ''))
    .replace(/&amp;/g, '&');
}

// Decode entities *before* dropping tags: Atom feeds routinely escape markup
// (e.g. "&lt;p&gt;Title&lt;/p&gt;"), and stripping tags first would leave literal
// "<p>...</p>" and "&#45;" artifacts in stored titles and summaries.
function stripTags(value) {
  return decodeEntities(decodeEntities(value))
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<header[\s\S]*?<\/header>/gi, ' ')
    .replace(/<footer[\s\S]*?<\/footer>/gi, ' ')
    .replace(/<aside[\s\S]*?<\/aside>/gi, ' ')
    .replace(/<form[\s\S]*?<\/form>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function compactText(value) {
  return stripTags(value)
    .replace(/\s+/g, ' ')
    .trim();
}

function firstMatch(text, pattern) {
  const match = pattern.exec(text);
  return match ? stripTags(match[1]) : '';
}

function textSlice(value, size = 220) {
  const text = compactText(value);
  if (text.length <= size) return text;
  return text.slice(0, size).replace(/\s+\S*$/, '') + '...';
}

function extractReadableText(html) {
  const body =
    firstMatch(html, /<article[^>]*>([\s\S]*?)<\/article>/i) ||
    firstMatch(html, /<main[^>]*>([\s\S]*?)<\/main>/i) ||
    firstMatch(html, /<body[^>]*>([\s\S]*?)<\/body>/i) ||
    html;
  return compactText(body);
}

function splitSentences(value) {
  return compactText(value)
    .split(/(?<=[.!?。！？])\s+/)
    .map((line) => line.trim())
    .filter((line) => line.length >= 24)
    .filter((line) => !noisePatterns.some((pattern) => pattern.test(line)));
}

function pickRelevantSentences(value, limit = 4) {
  const sentences = splitSentences(value);
  const ranked = sentences
    .map((sentence, index) => ({
      sentence,
      index,
      score: taKeywords.reduce((score, keyword) => (
        sentence.toLowerCase().includes(keyword) ? score + 1 : score
      ), 0)
    }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .filter((row) => row.score > 0)
    .slice(0, limit)
    .sort((a, b) => a.index - b.index)
    .map((row) => row.sentence);
  return ranked.length ? ranked : sentences.slice(0, limit);
}

function inferTags(text, defaults = []) {
  const lower = String(text || '').toLowerCase();
  const found = [];
  for (const keyword of taKeywords) {
    if (lower.includes(keyword) && !found.includes(keyword)) {
      found.push(keyword);
    }
  }
  return Array.from(new Set(defaults.concat(found))).slice(0, 8);
}

function isRelevant(text) {
  const lower = String(text || '').toLowerCase();
  return taKeywords.some((keyword) => lower.includes(keyword));
}

function relevanceScore(text) {
  const lower = compactText(text).toLowerCase();
  let score = 0;
  for (const [keyword, weight] of weightedKeywords.entries()) {
    if (lower.includes(keyword)) score += weight;
  }
  if (/\b(api|backend|database|frontend|css|react|vue)\b/i.test(lower) && score < 8) score -= 2;
  if (noisePatterns.some((pattern) => pattern.test(lower))) score -= 3;
  return Math.max(0, score);
}

function prefilterRelevant(text) {
  return relevanceScore(text) >= MIN_RELEVANCE_SCORE;
}

function buildArticleNotes({ title, text, category, tags }) {
  const lower = [title, text, tags.join(' ')].join(' ').toLowerCase();
  const notes = [];

  if (/(pbr|brdf|material|roughness|metallic|normal|texture)/i.test(lower)) {
    notes.push('这类内容应优先映射到材质输入、贴图通道、采样空间和美术制作规范，避免只停留在算法名词。');
  }
  if (/(performance|optimization|gpu|profiler|draw|bandwidth|memory)/i.test(lower)) {
    notes.push('性能相关内容需要区分 CPU 提交、GPU 执行、带宽、显存和同步等待，定位时先用帧分析工具拆 Pass。');
  }
  if (/(shader|hlsl|glsl|wgsl|compute|pipeline)/i.test(lower)) {
    notes.push('Shader 或管线内容落地前要确认目标平台、渲染管线版本、变体数量和调试工具支持。');
  }
  if (/(gltf|mesh|asset|lod|pipeline|unity|unreal)/i.test(lower)) {
    notes.push('资产管线类内容适合转成命名、导入、压缩、LOD、预算和自动检查规则。');
  }

  if (!notes.length) {
    notes.push(`这篇内容被归到“${category}”，适合作为 TA 知识库的外部参考，再结合项目平台和引擎版本判断适用范围。`);
  }

  return notes.slice(0, 3);
}

function zhTopicName({ title, category, tags }) {
  const lower = [title, category, (tags || []).join(' ')].join(' ').toLowerCase();
  if (/(pbr|brdf|roughness|metallic|material)/i.test(lower)) return 'PBR 材质与光照模型';
  if (/(shader|hlsl|glsl|wgsl|compute)/i.test(lower)) return 'Shader 与 GPU 管线';
  if (/(profiler|performance|optimization|rgp|nsight|pix|bandwidth|memory)/i.test(lower)) return '渲染性能分析';
  if (/(webgpu|vulkan|directx|opengl|api)/i.test(lower)) return '图形 API 与资源绑定';
  if (/(gltf|mesh|asset|lod|texture)/i.test(lower)) return '资产管线与资源规范';
  if (/(shading|lighting|ray tracing|rendering)/i.test(lower)) return '着色与渲染基础';
  return category || '图形学知识';
}

function buildChineseSummary({ title, summary, category, tags, originalText }) {
  const topic = zhTopicName({ title, category, tags });
  const text = compactText([summary, originalText].filter(Boolean).join(' '));
  const hints = [];
  const lower = text.toLowerCase();

  if (/(pbr|brdf|roughness|metallic|basecolor|albedo)/i.test(lower)) {
    hints.push('重点关注材质参数、贴图编码、能量守恒和不同光照环境下的一致性。');
  }
  if (/(shader|hlsl|glsl|wgsl|divergence|wave|instruction)/i.test(lower)) {
    hints.push('重点关注 Shader 代码、分支发散、指令成本和调试工具定位方式。');
  }
  if (/(profiler|performance|optimization|bandwidth|memory|capture)/i.test(lower)) {
    hints.push('重点关注性能捕获、瓶颈定位、带宽/显存成本和自动化回归检查。');
  }
  if (/(webgpu|vulkan|directx|descriptor|resource binding)/i.test(lower)) {
    hints.push('重点关注资源绑定、管线状态、平台差异和 API 版本限制。');
  }
  if (/(shading|lighting|reflection|refraction|surface)/i.test(lower)) {
    hints.push('重点关注光照、表面朝向、反射/折射和最终颜色计算的关系。');
  }

  const sourceHint = textSlice(summary || originalText || title, 120);
  const suffix = hints.length ? hints.slice(0, 2).join('') : '适合作为 TA 知识库的参考条目，落地前需要结合项目引擎、平台和性能预算验证。';
  return `这篇内容归入“${topic}”。${suffix}原始摘要线索：${sourceHint}`;
}

function buildContent({ title, summary, sourceUrl, sourceTitle, category, tags, originalText }) {
  const tagLine = tags.length ? tags.join(', ') : '未分类标签';
  const excerptLines = pickRelevantSentences(originalText || summary, 4);
  const chineseSummary = buildChineseSummary({ title, summary, category, tags, originalText });
  const articleNotes = buildArticleNotes({
    title,
    text: [summary, originalText].join(' '),
    category,
    tags
  });

  return [
    '## 自动归纳',
    '',
    chineseSummary || '采集器获取到该来源，但没有足够正文生成详细中文摘要。',
    '',
    '## 原文摘录',
    '',
    excerptLines.length
      ? excerptLines.map((line) => `> ${textSlice(line, 260)}`).join('\n\n')
      : '> 该来源没有提供足够可读取正文，请打开原文查看完整上下文。',
    '',
    '## 文章阐述',
    '',
    ...articleNotes.map((line) => `- ${line}`),
    '',
    '## TA 视角',
    '',
    '- 关注它对渲染质量、性能预算、资产管线或 Shader 实现的影响。',
    '- 阅读原文时优先确认版本、平台和适用限制。',
    '- 如果要落地到项目中，先用小场景验证成本和画质收益。',
    '- 把可复用结论沉淀成材质模板、导入规则、性能预算或检查脚本。',
    '',
    '## 元信息',
    '',
    `- 分类：${category}`,
    `- 标签：${tagLine}`,
    `- 来源：${sourceTitle || sourceUrl}`,
    sourceUrl ? `- 原文：${sourceUrl}` : ''
  ].filter(Boolean).join('\n');
}

async function readJson(file, fallback) {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8'));
  } catch (err) {
    return fallback;
  }
}

async function fetchText(url, headers = {}, timeoutMs = 20000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'TAWEBTOOL-WikiCollector/1.0',
        ...headers
      },
      signal: controller.signal
    });
    if (!response.ok) {
      throw new Error(`${url} HTTP ${response.status}`);
    }
    return await response.text();
  } finally {
    clearTimeout(timer);
  }
}

async function fetchJson(url, headers = {}) {
  const response = await fetch(url, {
    headers: {
      'User-Agent': 'TAWEBTOOL-WikiCollector/1.0',
      'Accept': 'application/vnd.github+json, application/json',
      ...headers
    }
  });
  if (!response.ok) {
    throw new Error(`${url} HTTP ${response.status}`);
  }
  return response.json();
}

function resolveUrl(url, base) {
  if (!url) return '';
  try {
    return new URL(url, base || undefined).href;
  } catch (err) {
    return url;
  }
}

const imageNoisePatterns = [
  /logo/i,
  /icon/i,
  /avatar/i,
  /sprite/i,
  /spacer/i,
  /pixel/i,
  /tracking/i,
  /banner-ad/i,
  /ads\./i,
  /gravatar/i,
  /favicon/i,
  /cookie/i,
  /github/i,
  /linkedin/i,
  /twitter/i,
  /facebook/i,
  /youtube/i,
  /discord/i,
  /weibo/i,
  /qrcode/i,
  /share/i,
  /menu/i,
  /donate/i,
  /button/i,
  /arrow/i
];

function extractImage(html, baseUrl) {
  if (!html) return '';
  const candidates = [];

  const og = /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i.exec(html) ||
    /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i.exec(html);
  if (og) candidates.push(og[1]);

  const tw = /<meta[^>]+(?:name|property)=["']twitter:image["'][^>]+content=["']([^"']+)["']/i.exec(html) ||
    /<meta[^>]+content=["']([^"']+)["'][^>]+(?:name|property)=["']twitter:image["']/i.exec(html);
  if (tw) candidates.push(tw[1]);

  const media = /<media:content[^>]+url=["']([^"']+)["']/i.exec(html) ||
    /<media:thumbnail[^>]+url=["']([^"']+)["']/i.exec(html);
  if (media) candidates.push(media[1]);

  const enclosure = /<enclosure[^>]+url=["']([^"']+)["']/i.exec(html);
  if (enclosure) candidates.push(enclosure[1]);

  const imgs = [...html.matchAll(/<img[^>]+src=["']([^"']+)["']/gi)].map((m) => m[1]);
  candidates.push(...imgs);

  return candidates
    .map((url) => resolveUrl(url, baseUrl))
    .filter((url) => /^https?:\/\//i.test(url))
    .filter((url) => !imageNoisePatterns.some((pattern) => pattern.test(url)))
    .filter((url) => !/\.(svg|ico)(\?|$)/i.test(url))[0] || '';
}

function memoryPrompt(memory) {
  if (!memory || typeof memory !== 'object') return '';
  return [
    `目标：${(memory.goals || []).join('；')}`,
    `收录：${(memory.include || []).join('，')}`,
    `排除：${(memory.exclude || []).join('，')}`,
    memory.style ? `写作风格：摘要=${memory.style.summary || ''}；文章阐述=${memory.style.article || ''}；TA视角=${memory.style.ta || ''}` : '',
    memory.quality ? `质量阈值：score>=${memory.quality.minScore || 7}，confidence>=${memory.quality.minConfidence || 0.65}` : ''
  ].filter(Boolean).join('\n');
}

function parseJsonObject(value) {
  const text = String(value || '').trim();
  try {
    return JSON.parse(text);
  } catch (err) {
    const match = /\{[\s\S]*\}/.exec(text);
    return match ? JSON.parse(match[0]) : {};
  }
}

// Prefix-cache accounting (DeepSeek bills cache hits much cheaper than misses).
let aiCacheHitTokens = 0;
let aiCacheMissTokens = 0;

function estimateTokens(text) {
  const value = String(text || '');
  const cjk = (value.match(/[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]/g) || []).length;
  return Math.ceil(cjk + (value.length - cjk) / 4);
}

// A persistent chat session: turns are appended to one conversation so the
// DeepSeek API reuses the cached prefix and the model keeps context across a
// batch, instead of firing many isolated single-shot requests.
function createAiSession(systemPrompt, maxTokens = 1200) {
  const MAX_SESSION_TOKENS = 40000;
  let messages = [{ role: 'system', content: systemPrompt }];
  let tokenCount = estimateTokens(systemPrompt);

  return {
    async chat(userContent) {
      if (tokenCount + estimateTokens(userContent) > MAX_SESSION_TOKENS) {
        // Reset to a fresh conversation; the system prompt itself stays cached.
        messages = [{ role: 'system', content: systemPrompt }];
        tokenCount = estimateTokens(systemPrompt);
      }

      messages.push({ role: 'user', content: userContent });
      tokenCount += estimateTokens(userContent);

      const response = await fetch(`${AI_BASE_URL}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${AI_API_KEY}`
        },
        body: JSON.stringify({
          model: AI_MODEL,
          messages,
          response_format: { type: 'json_object' },
          thinking: { type: 'disabled' },
          max_tokens: maxTokens,
          stream: false
        })
      });

      if (!response.ok) {
        const text = await response.text();
        throw new Error(`AI HTTP ${response.status}: ${text.slice(0, 300)}`);
      }

      const payload = await response.json();
      const raw = payload?.choices?.[0]?.message?.content || '{}';
      const usage = payload?.usage || {};
      aiCacheHitTokens += Number(usage.prompt_cache_hit_tokens || 0);
      aiCacheMissTokens += Number(usage.prompt_cache_miss_tokens || 0);

      let assistantContent = '{}';
      try {
        assistantContent = JSON.stringify(JSON.parse(raw));
      } catch {
        assistantContent = '{}';
      }
      messages.push({ role: 'assistant', content: assistantContent });
      tokenCount += estimateTokens(assistantContent);

      return parseJsonObject(raw);
    }
  };
}

function replaceMarkdownSection(markdown, heading, replacementLines) {
  const replacement = [`## ${heading}`, '', ...replacementLines].join('\n');
  const pattern = new RegExp(`## ${heading}\\n[\\s\\S]*?(?=\\n## |$)`);
  if (pattern.test(markdown)) return markdown.replace(pattern, replacement);
  return `${markdown.trim()}\n\n${replacement}`;
}

let enrichSession = null;

async function enrichEntryWithAi(entry, memory) {
  const sourceText = [
    `标题：${entry.title}`,
    `分类：${entry.category}`,
    `标签：${(entry.tags || []).join(', ')}`,
    `摘要：${entry.summary}`,
    '',
    entry.content
  ].join('\n');

  if (!enrichSession) {
    enrichSession = createAiSession([
      '你是技术美术（TA）知识库编辑。',
      memoryPrompt(memory),
      '请基于输入内容生成中文 JSON，不要输出 markdown 代码块。',
      'JSON 字段：summary:string, article:string, ta:string[]。',
      'summary 必须是简体中文，控制在 120 字内，具体说明这条知识讲了什么，不要保留英文原始摘要。',
      'article 必须是简体中文，用 2 到 4 段解释文章讲了什么、为什么重要、适用边界；ta 给 3 到 5 条可落地检查建议。',
      '如果原文是英文，需要翻译归纳成中文，不要直接照抄英文句子作为摘要。',
      '不要编造原文没有的信息；如果信息不足，明确说需要打开原文确认。'
    ].join('\n'), 2000);
  }

  const result = await enrichSession.chat(sourceText.slice(0, 12000));

  const summary = String(result.summary || entry.summary || '').trim();
  const article = String(result.article || '').trim();
  if (!String(result.summary || '').trim() || !article) throw new Error('AI enrichment did not return complete summary/article');
  const ta = Array.isArray(result.ta) ? result.ta.map((item) => String(item).trim()).filter(Boolean) : [];

  if (summary) entry.summary = textSlice(summary, 220);
  if (summary) {
    entry.content = replaceMarkdownSection(entry.content, '自动归纳', [textSlice(summary, 420)]);
  }
  if (article) {
    entry.content = replaceMarkdownSection(entry.content, '文章阐述', article.split(/\n+/).filter(Boolean));
  }
  if (ta.length) {
    entry.content = replaceMarkdownSection(entry.content, 'TA 视角', ta.map((line) => `- ${line.replace(/^[-*]\s*/, '')}`));
  }
  entry.quality = 'ai-draft';
  entry.aiModel = AI_MODEL;
  entry.aiUpdatedAt = today();
  return entry;
}

async function enrichEntriesWithAi(entries, memory, knownIds = new Set()) {
  if (!AI_ENABLED) {
    console.log('[wiki] AI enrichment skipped: set WIKI_AI_API_KEY or DEEPSEEK_API_KEY to enable.');
    return entries;
  }

  // Every source re-reports its recent items on every run, so most collected entries are
  // already in the knowledge base. Spend the AI_MAX_ENTRIES budget on genuinely new items
  // first, otherwise the quota is consumed re-enriching known entries and new articles are
  // stored as low-quality drafts.
  const ordered = entries
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => (knownIds.has(a.entry.id) ? 1 : 0) - (knownIds.has(b.entry.id) ? 1 : 0) || a.index - b.index);

  const result = new Map();
  let used = 0;
  let skipped = 0;
  for (const { entry } of ordered) {
    if (used >= AI_MAX_ENTRIES) {
      result.set(entry, entry);
      skipped += 1;
      continue;
    }
    try {
      result.set(entry, await enrichEntryWithAi(entry, memory));
      used += 1;
      console.log(`[wiki] AI enriched: ${entry.title}`);
    } catch (err) {
      console.warn(`[wiki] AI enrich failed: ${entry.title}: ${err.message}`);
      result.set(entry, entry);
    }
  }
  if (skipped) console.log(`[wiki] AI enrichment quota (${AI_MAX_ENTRIES}) reached, ${skipped} entries left as drafts`);
  return entries.map((entry) => result.get(entry) || entry);
}

let filterSession = null;
let aiFilterCalls = 0;

async function classifyCandidateWithAi({ title, summary, text, source, memory }) {
  if (!AI_FILTER_ENABLED) {
    const localScore = relevanceScore([title, summary, text].join(' '));
    const relevant = localScore >= MIN_RELEVANCE_SCORE;
    return {
      include: relevant,
      category: source.category || '自动采集',
      tags: inferTags([title, summary, text].join(' '), source.tags || []),
      reason: relevant ? `local-score:${localScore}` : `local-score-rejected:${localScore}`,
      score: localScore,
      confidence: relevant ? 0.6 : 0
    };
  }

  const localScore = relevanceScore([title, summary, text].join(' '));
  if (localScore < PRESCREEN_MIN_SCORE) {
    return {
      include: false,
      category: source.category || '自动采集',
      tags: [],
      reason: `local-prescreen-rejected:${localScore}`,
      score: localScore,
      confidence: 0
    };
  }

  if (AI_MAX_FILTER_CALLS > 0 && aiFilterCalls >= AI_MAX_FILTER_CALLS) {
    return {
      include: false,
      category: source.category || '自动采集',
      tags: [],
      reason: `filter-budget-exhausted:${aiFilterCalls}`,
      score: 0,
      confidence: 0
    };
  }
  aiFilterCalls += 1;

  if (!filterSession) {
    filterSession = createAiSession([
      '你是技术美术（TA）知识库的文章筛选器。',
      memoryPrompt(memory),
      '请严格判断候选内容是否值得收录到 TA 知识库。',
      '只收录和实时渲染、图形学、Shader、材质、贴图、GPU 性能、引擎渲染管线、资产管线、DCC 到引擎流程、TA 工具链有关的内容。',
      '必须满足：有可复用知识点，能沉淀成规范/排查方法/实现经验/性能结论；只提到产品发布、版本新闻、营销介绍、招聘、普通编程文章都不要收录。',
      '如果只是仓库说明、新闻摘要、下载页、首页导航、会议预告，include 必须为 false。',
      '论文/算法类内容（全局光照、光线追踪、神经渲染、几何处理、贴图压缩、性能分析等）只要讲清方法、适用边界或性能取舍，就应当收录，不要因为是研究内容而排除。',
      '厂商技术博客、引擎官方渲染文档、TA 工具链教程属于目标内容；版本发布说明只有在完全没有技术细节时才排除，若包含 shader 调试、性能指标或管线变更等可复用信息应当收录。',
      '输出 JSON：include:boolean, score:number, confidence:number, category:string, tags:string[], contentType:string, reason:string。',
      'score 0-10，低于 7 不应收录；confidence 0-1，低于 0.65 不应收录。',
      'contentType 可选：教程、技术文章、规范、论文笔记、工具文档、性能分析、其它。',
      'category 用中文短分类；tags 最多 8 个。'
    ].join('\n'));
  }

  const result = await filterSession.chat([
    `来源：${source.title || source.id || ''}`,
    `标题：${title}`,
    `摘要：${summary}`,
    '',
    compactText(text).slice(0, 6000)
  ].join('\n'));

  const score = Number(result.score || 0);
  const confidence = Number(result.confidence || 0);
  return {
    include: Boolean(result.include) && score >= 7 && confidence >= 0.65,
    category: String(result.category || source.category || '自动采集').trim(),
    tags: Array.isArray(result.tags)
      ? result.tags.map((tag) => String(tag).trim()).filter(Boolean).slice(0, 8)
      : inferTags([title, summary, text].join(' '), source.tags || []),
    reason: String(result.reason || '').trim(),
    score,
    confidence,
    contentType: String(result.contentType || '').trim()
  };
}

function parseRssItems(xml) {
  const blocks = [...xml.matchAll(/<item[\s\S]*?<\/item>|<entry[\s\S]*?<\/entry>/gi)].map((m) => m[0]);
  return blocks.map((block) => {
    const title = firstMatch(block, /<title[^>]*>([\s\S]*?)<\/title>/i);
    const link = firstMatch(block, /<link[^>]*href=["']([^"']+)["'][^>]*>/i) || firstMatch(block, /<link[^>]*>([\s\S]*?)<\/link>/i);
    const content = firstMatch(block, /<content:encoded[^>]*>([\s\S]*?)<\/content:encoded>/i) || firstMatch(block, /<content[^>]*>([\s\S]*?)<\/content>/i);
    const summary = firstMatch(block, /<description[^>]*>([\s\S]*?)<\/description>/i) || firstMatch(block, /<summary[^>]*>([\s\S]*?)<\/summary>/i) || content;
    const publishedAt = firstMatch(block, /<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i) || firstMatch(block, /<updated[^>]*>([\s\S]*?)<\/updated>/i) || firstMatch(block, /<published[^>]*>([\s\S]*?)<\/published>/i);
    const image = firstMatch(block, /<media:content[^>]*url=["']([^"']+)["']/i) ||
      firstMatch(block, /<media:thumbnail[^>]*url=["']([^"']+)["']/i) ||
      firstMatch(block, /<enclosure[^>]*url=["']([^"']+)["']/i);
    return { title, link, summary, content, publishedAt, image };
  }).filter((item) => item.title && item.link);
}

async function collectRss(source) {
  const xml = await fetchText(source.url);
  const entries = [];
  const perSource = Number(source.maxEntries || MAX_PER_SOURCE);
  const maxCandidates = Number(source.maxCandidates || Math.max(perSource * 3, 15));
  const candidates = parseRssItems(xml).slice(0, maxCandidates);
  for (const item of candidates) {
    // Cheap signal check on the feed excerpt before spending a page fetch on the article.
    if (relevanceScore([item.title, item.summary].join(' ')) <= 0) continue;
    let text = item.content || item.summary || item.title;
    let image = item.image || extractImage(item.content || item.summary || '', item.link);
    // Feed excerpts are often a single sentence, which makes keyword scoring and the AI
    // verdict unreliable. Read the article itself when the feed does not carry full text.
    if (source.fetchFullText !== false && item.link) {
      try {
        const html = await fetchText(item.link, {}, 15000);
        text = extractReadableText(html) || text;
        image = extractImage(html, item.link) || image;
      } catch (err) {
        // keep the feed excerpt when the page cannot be read
      }
    }
    if (!AI_FILTER_ENABLED && !prefilterRelevant([item.title, item.summary, text].join(' '))) continue;
    const verdict = await classifyCandidateWithAi({
      title: item.title,
      summary: item.summary || textSlice(text),
      text,
      source,
      memory: source.memory
    });
    if (!verdict.include) continue;

    const tags = verdict.tags.length ? verdict.tags : inferTags([item.title, item.summary].join(' '), source.tags || []);
    entries.push({
        id: idFor(item.link || item.title),
        title: item.title,
        category: verdict.category || source.category || '自动采集',
        tags,
        summary: textSlice(item.summary || item.title),
        image,
        content: buildContent({
          title: item.title,
          summary: textSlice(item.summary || item.title, 420),
          originalText: text,
          sourceUrl: item.link,
          sourceTitle: source.title,
          category: verdict.category || source.category || '自动采集',
          tags
        }),
        source: 'rss',
        sourceId: source.id,
        sourceTitle: source.title,
        sourceUrl: item.link,
        quality: 'draft',
        updatedAt: item.publishedAt ? new Date(item.publishedAt).toISOString().slice(0, 10) : today(),
        filterReason: verdict.reason,
        relevanceScore: verdict.score,
        filterConfidence: verdict.confidence,
        contentType: verdict.contentType
    });
    if (entries.length >= perSource) break;
  }
  return entries;
}

async function collectPage(source) {
  const html = await fetchText(source.url);
  const title = firstMatch(html, /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) || firstMatch(html, /<title[^>]*>([\s\S]*?)<\/title>/i) || source.title;
  const readableText = extractReadableText(html);
  const summary = firstMatch(html, /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i) || textSlice(readableText);
  const trustedContext = source.trusted
    ? [
        `可信技术分享来源：${source.title || source.id}`,
        `页面标题：${title}`,
        `页面描述：${summary}`,
        `来源备注：${source.note || ''}`,
        `默认分类：${source.category || ''}`,
        `默认标签：${(source.tags || []).join(', ')}`,
        readableText
      ].join('\n')
    : readableText;
  const verdict = await classifyCandidateWithAi({ title, summary, text: trustedContext, source, memory: source.memory });
  const trustedPass = source.trusted && verdict.score >= 6 && verdict.confidence >= 0.55;
  if (!verdict.include && !trustedPass) return [];
  if (trustedPass && !verdict.include) {
    verdict.reason = `${verdict.reason || 'trusted technical source'}；可信技术分享源，作为待复核草稿收录`;
  }
  const tags = verdict.tags.length ? verdict.tags : inferTags([title, summary, readableText].join(' '), source.tags || []);
  return [{
    id: idFor(source.url),
    title,
    category: verdict.category || source.category || '自动采集',
    tags,
    summary: textSlice(summary),
    image: extractImage(html, source.url),
    content: buildContent({
      title,
      summary: textSlice(summary, 420),
      originalText: readableText,
      sourceUrl: source.url,
      sourceTitle: source.title,
      category: verdict.category || source.category || '自动采集',
      tags
    }),
    source: 'collected',
    sourceId: source.id,
    sourceTitle: source.title,
    sourceUrl: source.url,
    quality: 'draft',
    updatedAt: today(),
    filterReason: verdict.reason,
    relevanceScore: verdict.score,
    filterConfidence: verdict.confidence,
    contentType: verdict.contentType
  }];
}

async function collectGithubRepo(source) {
  const token = process.env.GITHUB_TOKEN || '';
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  const repoUrl = `https://api.github.com/repos/${source.owner}/${source.repo}`;
  const repo = await fetchJson(repoUrl, headers);
  let readmeText = '';
  try {
    const readme = await fetchJson(`${repoUrl}/readme`, headers);
    if (readme && readme.content) {
      readmeText = Buffer.from(readme.content, 'base64').toString('utf8');
    }
  } catch (err) {
    readmeText = '';
  }

  const title = source.title || repo.full_name;
  const summary = textSlice(repo.description || readmeText || title, 240);
  const fullText = [repo.description, readmeText].filter(Boolean).join('\n\n');
  const verdict = await classifyCandidateWithAi({ title, summary, text: fullText, source, memory: source.memory });
  if (!verdict.include) return [];
  const tags = verdict.tags.length ? verdict.tags : inferTags([title, repo.description, readmeText].join(' '), source.tags || []);
  return [{
    id: idFor(repo.html_url),
    title,
    category: verdict.category || source.category || 'GitHub',
    tags,
    summary,
    image: 'https://opengraph.githubassets.com/1/' + repo.full_name,
    content: buildContent({
      title,
      summary: textSlice(fullText, 520),
      originalText: fullText,
      sourceUrl: repo.html_url,
      sourceTitle: 'GitHub / ' + repo.full_name,
      category: verdict.category || source.category || 'GitHub',
      tags
    }),
    source: 'github',
    sourceId: source.id,
    sourceTitle: 'GitHub / ' + repo.full_name,
    sourceUrl: repo.html_url,
    quality: 'draft',
    updatedAt: repo.pushed_at ? repo.pushed_at.slice(0, 10) : today(),
    filterReason: verdict.reason,
    relevanceScore: verdict.score,
    filterConfidence: verdict.confidence,
    contentType: verdict.contentType
  }];
}

function bingRssUrl(query) {
  return `https://www.bing.com/search?q=${encodeURIComponent(query)}&format=rss`;
}

let searchSession = null;

async function buildSearchQueries(source) {
  const fallback = Array.isArray(source.queries) ? source.queries : [];
  if (!AI_ENABLED) return fallback;

  try {
    if (!searchSession) {
      searchSession = createAiSession([
        '你是技术美术（TA）知识库的信息检索助手。',
        '请生成适合搜索引擎的英文查询词，用来找高质量图形学/TA 技术文章。',
        '重点：GDC、Unreal Engine 技术分享、Unity Graphics、SIGGRAPH、RenderDoc、渲染管线、材质、Shader、性能分析。',
        '不要生成营销、招聘、新闻泛词。',
        '输出 JSON：queries:string[]，最多 6 条。'
      ].join('\n'));
    }

    const result = await searchSession.chat([
      `搜索主题：${source.title || source.id}`,
      `固定范围：${(source.scope || []).join(', ')}`,
      `备用查询：${fallback.join(' | ')}`
    ].join('\n'));
    const queries = Array.isArray(result.queries)
      ? result.queries.map((item) => String(item).trim()).filter(Boolean)
      : [];
    return queries.length ? queries.slice(0, 6) : fallback;
  } catch (err) {
    console.warn(`[wiki] search query AI failed for ${source.id}: ${err.message}`);
    return fallback;
  }
}

async function collectSearch(source) {
  const entries = [];
  const seen = new Set();
  const queries = await buildSearchQueries(source);
  const perQuery = Math.max(2, Math.ceil((source.maxCandidates || MAX_PER_SOURCE * 2) / Math.max(1, queries.length)));

  for (const query of queries) {
    let candidates = [];
    try {
      const xml = await fetchText(bingRssUrl(query));
      candidates = parseRssItems(xml).slice(0, perQuery);
    } catch (err) {
      console.warn(`[wiki] search failed: ${query}: ${err.message}`);
      continue;
    }

    for (const item of candidates) {
      if (seen.has(item.link)) continue;
      seen.add(item.link);

      let pageText = item.content || item.summary || item.title;
      let pageTitle = item.title;
      let pageImage = extractImage(item.content || item.summary || '', item.link);
      try {
        const html = await fetchText(item.link);
        pageTitle = firstMatch(html, /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) ||
          firstMatch(html, /<title[^>]*>([\s\S]*?)<\/title>/i) ||
          item.title;
        pageText = extractReadableText(html) || pageText;
        pageImage = extractImage(html, item.link) || pageImage;
      } catch (err) {
        pageText = item.content || item.summary || item.title;
      }

      const summary = textSlice(item.summary || pageText || pageTitle, 420);
      const verdict = await classifyCandidateWithAi({
        title: pageTitle,
        summary,
        text: pageText,
        source,
        memory: source.memory
      });
      if (!verdict.include) continue;

      const tags = verdict.tags.length ? verdict.tags : inferTags([pageTitle, summary, pageText].join(' '), source.tags || []);
      entries.push({
        id: idFor(item.link || pageTitle),
        title: pageTitle,
        category: verdict.category || source.category || '技术分享',
        tags,
        summary,
        image: pageImage,
        content: buildContent({
          title: pageTitle,
          summary,
          originalText: pageText,
          sourceUrl: item.link,
          sourceTitle: source.title,
          category: verdict.category || source.category || '技术分享',
          tags
        }),
        source: 'search',
        sourceId: source.id,
        sourceTitle: source.title,
        sourceUrl: item.link,
        quality: 'draft',
        updatedAt: item.publishedAt ? new Date(item.publishedAt).toISOString().slice(0, 10) : today(),
        filterReason: `${verdict.reason}；搜索词：${query}`,
        relevanceScore: verdict.score,
        filterConfidence: verdict.confidence,
        contentType: verdict.contentType
      });
      if (entries.length >= (source.maxEntries || MAX_PER_SOURCE)) return entries;
    }
  }
  return entries;
}

async function collectSource(source) {
  if (source.type === 'rss') return collectRss(source);
  if (source.type === 'page') return collectPage(source);
  if (source.type === 'github_repo') return collectGithubRepo(source);
  if (source.type === 'search') return collectSearch(source);
  console.warn(`skip unsupported source type: ${source.type}`);
  return [];
}

function mergeEntries(existing, incoming, sources) {
  const activeIds = new Set(sources.map((source) => source.id).filter(Boolean));
  const activeTitles = new Set(sources.map((source) => source.title).filter(Boolean));
  const idByTitle = new Map(sources.map((source) => [source.title, source.id]).filter((row) => row[0] && row[1]));
  const base = KEEP_STALE_ENTRIES ? existing : existing.filter((item) => (
    (item.sourceId && activeIds.has(item.sourceId)) ||
    (!item.sourceId && item.sourceTitle && activeTitles.has(item.sourceTitle))
  ));
  const map = new Map();
  for (const item of base) {
    const sourceId = item.sourceId || idByTitle.get(item.sourceTitle) || '';
    map.set(item.id || idFor(item.sourceUrl || item.title), sourceId ? { ...item, sourceId } : item);
  }
  for (const item of incoming) {
    const key = item.id || idFor(item.sourceUrl || item.title);
    map.set(key, { ...map.get(key), ...item });
  }
  return Array.from(map.values()).sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
}

async function probeImageStatus(url) {
  if (!/^https?:\/\//i.test(url)) return true;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    const response = await fetch(url, {
      method: 'HEAD',
      headers: { 'User-Agent': 'TAWEBTOOL-WikiCollector/1.0' },
      signal: controller.signal
    });
    clearTimeout(timer);
    if (response.status === 404 || response.status === 410) return false;
    return true;
  } catch (err) {
    return true;
  }
}

async function ensureEntryImages(entries) {
  let fixed = 0;
  for (const entry of entries) {
    if (!entry.sourceUrl) continue;

    const hasHttpImage = Boolean(entry.image && /^https?:\/\//i.test(entry.image));
    const isNoisy = hasHttpImage && imageNoisePatterns.some((pattern) => pattern.test(entry.image));
    if (hasHttpImage && !isNoisy && (await probeImageStatus(entry.image))) continue;

    try {
      const html = await fetchText(entry.sourceUrl, {}, 15000);
      const img = extractImage(html, entry.sourceUrl);
      if (img && img !== entry.image && (await probeImageStatus(img))) {
        entry.image = img;
        fixed += 1;
      } else {
        entry.image = '';
      }
    } catch (err) {
      if (!hasHttpImage) entry.image = '';
    }
  }
  if (fixed) console.log(`[wiki] updated ${fixed} entry preview images`);
  return entries;
}

async function main() {
  const config = await readSources(SOURCES_FILE);
  const original = await fs.readFile(ENTRIES_FILE);
  const existing = await readSnapshot(ENTRIES_FILE);
  const memory = await readJson(MEMORY_FILE, {});
  const sources = Array.isArray(config.sources) ? config.sources : [];
  sources.forEach((source) => {
    source.memory = memory;
  });
  const collected = [];

  for (const source of sources) {
    try {
      const entries = await collectSource(source);
      collected.push(...entries);
      console.log(`[wiki] ${source.id}: ${entries.length} entries`);
    } catch (err) {
      console.warn(`[wiki] ${source.id} failed: ${err.message}`);
    }
  }

  const knownIds = new Set(existing.map((item) => item.id).filter(Boolean));
  const enriched = await enrichEntriesWithAi(collected, memory, knownIds);
  if (!collected.length) throw new Error('Collector produced no entries; retaining last-good snapshot');
  const { entries: merged, preserved } = protectSnapshot(existing, mergeEntries(existing, enriched, sources));
  console.log('[wiki] preserved last-good IDs: ' + preserved.length);
  await ensureEntryImages(merged);
  await writeSnapshotAtomic(ENTRIES_FILE, merged, original);
  console.log(`[wiki] AI prefix cache: hit=${aiCacheHitTokens} miss=${aiCacheMissTokens} tokens`);
  console.log(`[wiki] wrote ${merged.length} entries to ${path.relative(ROOT, ENTRIES_FILE)}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

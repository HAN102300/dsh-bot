/**
 * verify:entry —— 发布包入口契约
 *
 * 由来（Dependabot #16）：tsdown 0.15 → 0.23 在 platform:'node' 下默认 fixedExtension:true，
 * ESM 产物从 lib/index.js 变成 lib/index.mjs；而 package.json 的 main/exports 与
 * dsh-plugin.json 的 facets.host.entry 仍指向 lib/index.js。lib/ 不入库，CI 里
 * verify:client 只检查 lib/client.js —— 于是 CI 全绿、发布包却加载不了。
 *
 * 这条检查按 npm pack 的真实文件清单（而不是工作区）验证每个声明入口都存在，
 * 与"用户拿到的是什么"一致，不依赖具体构建工具的文件命名偏好。
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

const fail = (msg) => { console.log('❌ ' + msg); process.exit(1); };

// 1) npm pack 的真实文件清单（--dry-run 不产生 tgz；--ignore-scripts 避免重复构建）
let packed;
try {
  const out = execFileSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], {
    cwd: root, encoding: 'utf8', shell: true, stdio: ['ignore', 'pipe', 'ignore'],
  });
  packed = new Set(JSON.parse(out)[0].files.map((f) => f.path));
} catch { fail('npm pack --dry-run 失败，无法取得发布文件清单'); }

// 2) 收集所有"宿主/Node 会去加载"的入口
const targets = [];
if (pkg.main) targets.push(['package.json main', pkg.main]);
for (const [key, value] of Object.entries(pkg.exports ?? {})) {
  const sub = typeof value === 'string' ? value : value?.default ?? value?.import ?? value?.node;
  if (typeof sub !== 'string') continue;
  if (sub.includes('*')) { targets.push([`package.json exports["${key}"] (通配)`, sub]); continue; }
  targets.push([`package.json exports["${key}"]`, sub]);
}
const manifestPath = path.join(root, 'dsh-plugin.json');
if (fs.existsSync(manifestPath)) {
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  for (const [facet, def] of Object.entries(manifest.facets ?? {})) {
    if (typeof def?.entry === 'string') targets.push([`dsh-plugin.json facets.${facet}.entry`, def.entry]);
  }
}

const norm = (p) => p.replace(/^\.\//, '').replace(/\\/g, '/');
const existsInPack = (p) => {
  const rel = norm(p);
  if (packed.has(rel)) return true;
  if (!rel.includes('*')) return false;
  const re = new RegExp('^' + rel.split('*').map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$');
  return [...packed].some((f) => re.test(f));
};

let bad = 0;
for (const [label, p] of targets) {
  const ok = existsInPack(p);
  console.log(`${ok ? '✅' : '❌'} ${label} → ${p}${ok ? '' : '（不在发布包里）'}`);
  if (!ok) bad++;
}
if (bad) fail(`${bad} 个入口不在 npm pack 的文件清单中：发布后宿主将 ERR_MODULE_NOT_FOUND`);
console.log(`\n=== 入口契约通过（${targets.length} 个入口，${packed.size} 个发布文件） ===`);

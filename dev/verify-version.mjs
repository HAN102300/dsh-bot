/**
 * verify:version —— 版本号与对外版本标记一致性
 *
 * 发版时最容易漏掉的地方：package.json 改了，但 README 徽章 / 当前版本「新特性」段 /
 * 架构图右上角版本标记 / 更新说明文件还停在上一版。这里把它们绑到 package.json.version：
 *   1. package.json.version === dsh-plugin.json.version
 *   2. README 徽章含 status-v<version>，且当前版本新特性段只有一个（不允许旧版本段落累积）
 *   3. README 文档导航含 [v<version>](./docs/releases/v<version>.md)，且该更新说明文件存在
 *   4. assets/architecture.svg 右上角版本标记为 v<version>
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const pkg = JSON.parse(read('package.json'));
const version = String(pkg.version);
const problems = [];

try {
  const manifest = JSON.parse(read('dsh-plugin.json'));
  if (manifest.version !== version) problems.push(`dsh-plugin.json version=${manifest.version} 与 package.json ${version} 不一致`);
} catch (e) {
  problems.push('读取 dsh-plugin.json 失败：' + e.message);
}

const readme = read('README.md');
if (!readme.includes(`status-v${version}-`)) problems.push(`README 徽章未更新为 status-v${version}`);
const headings = [...readme.matchAll(/^## 🆕 v(\d+\.\d+\.\d+) 新特性/gm)].map((m) => m[1]);
if (headings.length !== 1) problems.push(`README 当前版本「新特性」段应恰好 1 个，实际 ${headings.length} 个（${headings.join(', ') || '无'}）；旧版本段落应删除而不是累积`);
else if (headings[0] !== version) problems.push(`README 当前版本「新特性」段是 v${headings[0]}，应为 v${version}`);
const releaseRel = `docs/releases/v${version}.md`;
if (!readme.includes(`[v${version}](./${releaseRel})`)) problems.push(`README 文档导航缺少 [v${version}](./${releaseRel})`);
if (!fs.existsSync(path.join(root, releaseRel))) problems.push(`缺少更新说明文件 ${releaseRel}`);

const svg = read('assets/architecture.svg');
if (!svg.includes(`v${version} · DSH`)) problems.push(`assets/architecture.svg 右上角版本标记未更新为 v${version} · DSH`);

if (problems.length) {
  console.log('❌ 版本标记一致性检查失败：');
  for (const p of problems) console.log('  - ' + p);
  process.exit(1);
}
console.log(`✅ 版本标记一致：package.json / dsh-plugin.json / README 徽章与当前新特性段 / 文档导航 / ${releaseRel} / architecture.svg 均为 v${version}`);

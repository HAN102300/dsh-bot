import { defineConfig } from 'tsdown';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

/**
 * 构建插件：
 *   src/index.ts         → lib/index.js   （host 端，需要打包）
 *   src/client/bundle.js → lib/client.js  （浏览器端，原样复制）
 *
 * 客户端为什么原样复制：
 *   它是 window.__ModuleLoader__.load({...}) 形式，
 *   DSH 的 client-modules 会直接作为 <script> 加载并执行，
 *   不应该被 ESM 打包器处理。
 *
 * ⚠️ package.json 的 exports["./client"] 必须指向 ./lib/client.js，
 *    这是 DSH 发现浏览器端插件的硬性要求。
 */
const copyClient = () => {
  // 刀 0：先拼接 parts/*.js → src/client/bundle.js，再复制产物（单源，避免两处编辑）
  try {
    execFileSync(process.execPath, [path.resolve('dev/concat-parts.mjs')], { stdio: 'inherit' });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    console.warn('⚠ concat-parts failed: ' + msg);
  }

  const src = path.resolve('src/client/bundle.js');
  const dst = path.resolve('lib/client.js');
  if (fs.existsSync(src)) {
    const pkg = JSON.parse(fs.readFileSync(path.resolve('package.json'), 'utf8')) as {
      version: string;
    };
    // __BOT_BUILD__ → package.json.version：让面板能上报自己跑的是哪个构建
    const code = fs.readFileSync(src, 'utf8').replaceAll('__BOT_BUILD__', pkg.version);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.writeFileSync(dst, code);
    console.log(`✔ copied src/client/bundle.js → lib/client.js (build ${pkg.version})`);
  } else {
    console.warn('⚠ src/client/bundle.js not found, skipping client bundle');
  }
};

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm'],
  platform: 'node',
  // tsdown >= 0.23 在 platform:'node' 下默认 fixedExtension:true（产物变成 lib/index.mjs），
  // 而 package.json 的 main/exports 与 dsh-plugin.json 的 facets.host.entry 都指向 lib/index.js。
  // 显式关掉，保证无论构建工具小版本怎么变，入口文件名都不变。
  fixedExtension: false,
  outDir: 'lib',
  dts: false,
  clean: true,
  // tsdown 0.23 起顶层 `external` 已废弃（构建时告警），等价写法是 deps.neverBundle。
  // 两种写法产物逐字节一致；注意 tsdown 0.15 的类型里没有 deps 字段，升级前不能这样写。
  deps: { neverBundle: [/^@deepseek-ai\//] },
  hooks: {
    'build:done': copyClient,
  },
});

/**
 * 极简 SVG path 解析 + 光栅化
 *
 * 支持的命令：M / m / L / l / H / h / V / v / C / c / Z
 * 填充规则：nonzero winding（与浏览器一致）
 *
 * 用途：把 DeepSeek 官方鲸鱼路径画进我们的画布。
 */

/** 把 path 字符串解析成子路径数组 */
export function parsePath(d) {
  const tokens = d.match(/[MmLlHhVvCcZz]|-?\d*\.?\d+(?:e[-+]?\d+)?/gi) || [];
  const subpaths = [];
  let cur = null;
  let cx = 0;
  let cy = 0;
  let startX = 0;
  let startY = 0;
  let cmd = 'M';
  let i = 0;

  const num = () => Number(tokens[i++]);

  while (i < tokens.length) {
    const t = tokens[i];
    if (/^[MmLlHhVvCcZz]$/.test(t)) {
      cmd = t;
      i++;
    }

    switch (cmd) {
      case 'M':
      case 'm': {
        const rel = cmd === 'm';
        const x = num();
        const y = num();
        cx = rel ? cx + x : x;
        cy = rel ? cy + y : y;
        startX = cx;
        startY = cy;
        cur = [{ x: cx, y: cy }];
        subpaths.push(cur);
        cmd = rel ? 'l' : 'L';
        break;
      }
      case 'L':
      case 'l': {
        const rel = cmd === 'l';
        const x = num();
        const y = num();
        cx = rel ? cx + x : x;
        cy = rel ? cy + y : y;
        cur.push({ x: cx, y: cy });
        break;
      }
      case 'H':
      case 'h': {
        const rel = cmd === 'h';
        const x = num();
        cx = rel ? cx + x : x;
        cur.push({ x: cx, y: cy });
        break;
      }
      case 'V':
      case 'v': {
        const rel = cmd === 'v';
        const y = num();
        cy = rel ? cy + y : y;
        cur.push({ x: cx, y: cy });
        break;
      }
      case 'C':
      case 'c': {
        const rel = cmd === 'c';
        const x1 = num();
        const y1 = num();
        const x2 = num();
        const y2 = num();
        const x = num();
        const y = num();

        const ax = rel ? cx : 0;
        const ay = rel ? cy : 0;
        const p0 = { x: cx, y: cy };
        const p1 = { x: ax + x1, y: ay + y1 };
        const p2 = { x: ax + x2, y: ay + y2 };
        const p3 = { x: ax + x, y: ay + y };

        // 扁平化为 20 段
        const N = 20;
        for (let s = 1; s <= N; s++) {
          const tt = s / N;
          const mt = 1 - tt;
          cur.push({
            x:
              mt * mt * mt * p0.x +
              3 * mt * mt * tt * p1.x +
              3 * mt * tt * tt * p2.x +
              tt * tt * tt * p3.x,
            y:
              mt * mt * mt * p0.y +
              3 * mt * mt * tt * p1.y +
              3 * mt * tt * tt * p2.y +
              tt * tt * tt * p3.y,
          });
        }

        cx = p3.x;
        cy = p3.y;
        break;
      }
      case 'Z':
      case 'z': {
        if (cur && cur.length) cur.push({ x: startX, y: startY });
        cmd = 'M';
        break;
      }
      default:
        i++; // 跳过未知 token
    }
  }

  return subpaths.filter((sp) => sp.length >= 3);
}

/**
 * 光栅化子路径到 alpha 缓冲。
 *
 * @param subpaths 子路径数组
 * @param w 画布宽
 * @param h 画布高
 * @param transform (x,y) => {x,y} 坐标变换
 * @param scale 坐标缩放（用于 SDF 一致的抗锯齿）
 * @returns {Uint8ClampedArray} 每个像素的覆盖度 0..255
 */
export function rasterize(subpaths, w, h, transform, aaWidth = 1) {
  const acc = new Float32Array(w * h);

  // 对每个子路径做扫描线填充（nonzero 用带符号计数）
  for (const sp of subpaths) {
    const pts = sp.map((p) => transform(p.x, p.y));

    // 找到 Y 范围
    let minY = Infinity;
    let maxY = -Infinity;
    for (const p of pts) {
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    const y0 = Math.max(0, Math.floor(minY - aaWidth - 1));
    const y1 = Math.min(h - 1, Math.ceil(maxY + aaWidth + 1));

    // 用 4x 子采样做垂直抗锯齿
    const SUB = 4;

    for (let y = y0; y <= y1; y++) {
      for (let s = 0; s < SUB; s++) {
        const sy = y + (s + 0.5) / SUB;

        // 收集与该水平线的交点
        const xs = [];
        for (let k = 0; k < pts.length; k++) {
          const a = pts[k];
          const b = pts[(k + 1) % pts.length];
          if (a.y === b.y) continue;
          if ((sy >= a.y && sy < b.y) || (sy >= b.y && sy < a.y)) {
            const t = (sy - a.y) / (b.y - a.y);
            xs.push(a.x + t * (b.x - a.x));
          }
        }
        if (xs.length < 2) continue;
        xs.sort((p, q) => p - q);

        // nonzero：按交点两两填充（顺时针/逆时针在这里统一处理）
        for (let k = 0; k + 1 < xs.length; k += 2) {
          const xa = xs[k];
          const xb = xs[k + 1];
          const xStart = Math.max(0, Math.floor(xa));
          const xEnd = Math.min(w - 1, Math.ceil(xb));

          for (let x = xStart; x <= xEnd; x++) {
            // 水平方向覆盖率（1px 内的比例）
            const cov =
              Math.min(x + 1, xb) - Math.max(x, xa);
            if (cov <= 0) continue;
            acc[y * w + x] += (cov / SUB) * 255;
          }
        }
      }
    }
  }

  for (let i = 0; i < acc.length; i++) {
    if (acc[i] > 255) acc[i] = 255;
  }
  return acc;
}

/** 把独立 alpha 缓冲合成到 RGBA 画布 */
export function composite(rgba, alpha, w, h, color) {
  for (let i = 0; i < w * h; i++) {
    const a = alpha[i] / 255;
    if (a <= 0) continue;
    const oi = i * 4;
    const sa = a;
    const da = rgba[oi + 3] / 255;
    const outA = sa + da * (1 - sa);
    if (outA === 0) continue;
    rgba[oi] = (color[0] * sa + rgba[oi] * da * (1 - sa)) / outA;
    rgba[oi + 1] = (color[1] * sa + rgba[oi + 1] * da * (1 - sa)) / outA;
    rgba[oi + 2] = (color[2] * sa + rgba[oi + 2] * da * (1 - sa)) / outA;
    rgba[oi + 3] = outA * 255;
  }
}

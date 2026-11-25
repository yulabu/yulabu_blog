// 樱花瓣的确定性参数（纯函数）。
// 用整数哈希 + 雪崩代替 Math.random：同一 salt / 数量每次生成同一组花瓣，
// SSR 与客户端一致，画面可复现（文章过渡卡片与电台幕布共用这份生成器）。
export interface Petal {
  x: number
  tilt: number
  size: number
  drift: number
  o: number
  dur: number
  delay: number
}

export interface PetalConfig {
  dur: [number, number]
  size: [number, number]
  o: [number, number]
}

function hash01(n: number): number {
  let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b)
  x ^= x >>> 13
  x = Math.imul(x, 0xc2b2ae35)
  x ^= x >>> 16
  return (x >>> 0) / 4294967296
}

export function petalParams(count: number, salt: number, cfg: PetalConfig): Petal[] {
  const r3 = (n: number) => Math.round(n * 1000) / 1000
  return Array.from({ length: count }, (_, i) => {
    const r = (n: number) => hash01(i * 31 + n * 7 + salt)
    const dur = cfg.dur[0] + r(1) * (cfg.dur[1] - cfg.dur[0])
    return {
      x: r3(2 + r(2) * 96),
      tilt: r3(-40 + r(3) * 80),
      size: r3(cfg.size[0] + r(4) * (cfg.size[1] - cfg.size[0])),
      drift: r3(-90 + r(5) * 180),
      o: r3(cfg.o[0] + r(6) * (cfg.o[1] - cfg.o[0])),
      dur: r3(dur),
      // 负延迟：幕布只活一两秒，零延迟的话这段时间花瓣还在屏幕上方几十 vh 处，等于白做
      delay: r3(-r(7) * dur),
    }
  })
}

export function petalStyle(p: Petal): Record<string, string> {
  return {
    '--x': `${p.x}%`,
    '--tilt': `${p.tilt}deg`,
    '--size': `${p.size}px`,
    '--dur': `${p.dur}s`,
    '--delay': `${p.delay}s`,
    '--drift': `${p.drift}px`,
    '--o': `${p.o}`,
  }
}

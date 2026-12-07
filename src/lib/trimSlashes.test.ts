import { describe, expect, it } from 'vitest'
import { trimTrailingSlashes } from './trimSlashes'

describe('trimTrailingSlashes', () => {
  it('跟原本的 regex 結果一模一樣', () => {
    const cases = [
      '',
      '/',
      '//',
      '/a',
      '/a/',
      '/a///',
      '/a/b//',
      'https://x.io/',
      'a//b',
      '///a',
    ]
    for (const s of cases) {
      expect(trimTrailingSlashes(s)).toBe(s.replace(/\/+$/, ''))
    }
  })

  it('一長串斜線接別的字元也是線性時間', () => {
    // 原本的 /\/+$/ 在這種輸入上是 O(n²):200k 個斜線要好幾秒
    const s = '/'.repeat(200_000) + 'a'
    const t = performance.now()
    expect(trimTrailingSlashes(s)).toBe(s)
    expect(performance.now() - t).toBeLessThan(50)
  })
})

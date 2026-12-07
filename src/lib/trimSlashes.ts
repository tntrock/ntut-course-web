/**
 * 去掉字串尾端所有的 `/`,等同 `s.replace(/\/+$/, '')`。
 *
 * 不用那條 regex 是因為它會回溯:一長串斜線後面接一個別的字元
 * (`'/'.repeat(n) + 'a'`)時,引擎從每個斜線位置都往後吃到底才失敗,
 * 變成 O(n²)。實測 16000 個斜線要 67 ms;Worker 的 pathname 是請求端
 * 自己決定的,等於讓任何人用一個網址就能燒掉一大段 CPU。
 * (SonarQube typescript:S8786)
 */
export function trimTrailingSlashes(s: string): string {
  let end = s.length
  while (end > 0 && s.charCodeAt(end - 1) === 47 /* '/' */) end--
  return s.slice(0, end)
}

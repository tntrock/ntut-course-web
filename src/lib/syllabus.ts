import type {
  SemesterPath,
  Syllabus,
  SyllabusFetchInfo,
  SyllabusProgress,
} from '@/types/api'

/**
 * 教學大綱的四種狀態。
 *
 * 關鍵是第四態:**有大綱連結、crawler 還沒抓到**。大綱正在往回補的期間會大量
 * 出現,和「這門課根本沒有大綱」是完全不同的意思,不能混為一談。
 */
export type SyllabusState =
  /** 這個學期整個沒有收錄大綱 —— 不要讓使用者一門一門點進去撞空。 */
  | { kind: 'semester-not-covered' }
  /** 這門課在學校系統裡就沒有大綱連結(115-1 有 808 門)。 */
  | { kind: 'no-syllabus' }
  /** 有連結,但還沒被抓下來。 */
  | { kind: 'pending' }
  /** 檔案在,`version` 是該門課的抓取時間,拿來當快取版本號。 */
  | { kind: 'available'; version: string }

/**
 * 判斷某門課的大綱狀態。
 *
 * **完全由 `syllabus.json` 決定,不寫死學期。** 使用者的 crawler 正在補其他學期
 * 的大綱,寫死「只有 115-1 有」會在資料補上的當天就變成錯的。
 *
 * 也因此**不需要靠 404 判斷** —— 檔案存不存在在對照表裡就有了。
 */
/**
 * 取出某門課的抓取時間。
 *
 * schema v3 把值從時間字串改成 `{ at }` 物件。兩種都吃得下 —— 爬蟲回退版本時
 * 不該讓整個大綱功能壞掉。
 */
function fetchedAt(value: SyllabusFetchInfo | string | undefined): string | undefined {
  if (value === undefined) return undefined
  return typeof value === 'string' ? value : value.at
}

/**
 * 路由 loader 專用:只有在**逐課對照表確認檔案存在**時才回傳版本號。
 *
 * 為什麼不直接用 `syllabusState()`:凍結學期沒有逐課對照,存在性得看
 * `syllabus_url`,而那要等系所檔回來才知道。光憑「學期凍結了」就預取,
 * 等於對那三成沒有大綱的課發 404 —— 正是驗收條件禁止的事。
 *
 * 凍結學期的大綱因此晚一個來回,由元件在拿到課程物件之後才取。
 */
export function confirmedSyllabusVersion(
  progress: SyllabusProgress,
  semester: SemesterPath,
  courseId: string,
): string | undefined {
  return fetchedAt(progress.fetched[semester]?.[courseId])
}

export function syllabusState(
  progress: SyllabusProgress,
  semester: SemesterPath,
  courseId: string,
  syllabusUrl: string | null,
): SyllabusState {
  // 1. 逐課對照表:檔案確實在手上,最可靠
  const version = fetchedAt(progress.fetched[semester]?.[courseId])
  // 旗標與實際檔案打架時以檔案為準 —— 檔案在手上,顯示它沒有 404 風險
  if (version !== undefined) return { kind: 'available', version }

  // 2. 已凍結的學期不逐課列出(六千多筆沒有意義)。`fetched === with_url` 代表
  //    有連結的課全部抓完了,所以存在性回頭用 syllabus_url 判斷就夠準
  const frozen = progress.frozen?.[semester]
  if (frozen) {
    if (syllabusUrl === null) return { kind: 'no-syllabus' }
    return { kind: 'available', version: frozen.at }
  }

  // 3. 都沒有 —— 這個學期到底收錄了沒?
  const entry = progress.semesters.find((s) => s.semester === semester)
  if (!entry || entry.fetched === 0) return { kind: 'semester-not-covered' }

  if (syllabusUrl === null) return { kind: 'no-syllabus' }
  return { kind: 'pending' }
}

/**
 * 型別已宣告的欄位。多出來的都當成「學校/crawler 新增的東西」。
 *
 * 這份清單和 `types/api.ts` 的 `Syllabus` 必須一致 —— 加欄位時兩邊要一起改,
 * 否則新欄位會被當成未知欄位渲染兩次。
 */
const KNOWN_KEYS = new Set([
  'schema_version',
  'year',
  'sem',
  'course_id',
  'course_name',
  'teachers',
  'department_ids',
  'url',
  'fetched_at',
  'has_content',
  'teacher_name',
  'teacher_email',
  'updated_at',
  'outline',
  'schedule',
  'flexible_learning',
  'assessment',
  'materials',
  'contact',
  'extended_resources',
  'sdgs',
  'ai_usage',
  'notes',
  // schema v3 的中繼資料,不是給使用者看的內容
  'content_hash',
])

export interface UnknownField {
  key: string
  value: unknown
}

function isEmpty(value: unknown): boolean {
  if (value === null || value === undefined) return true
  if (typeof value === 'string') return value.trim() === ''
  if (Array.isArray(value)) return value.length === 0
  return false
}

/**
 * 列出型別沒宣告的欄位,讓學校新加的內容不會憑空消失。
 *
 * 大綱是平鋪的,實測沒有任何一份有 `extra` 欄位。所以這裡列的是**所有未知的
 * 頂層欄位**,並額外支援 `extra` 這種包裝形式,兩種都涵蓋。
 */
export function unknownSyllabusFields(syllabus: Syllabus): UnknownField[] {
  const source = syllabus as unknown as Record<string, unknown>
  const fields: UnknownField[] = []
  // 解析得出來就由專屬區塊顯示;解析不出來(學校又改格式)才退回原文
  const aiParsed = aiAbilities(syllabus).length > 0

  for (const [key, value] of Object.entries(source)) {
    if (KNOWN_KEYS.has(key)) continue
    if (key === 'extra') {
      if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
        for (const [k, v] of Object.entries(value)) {
          if (k === AI_ABILITY_KEY && aiParsed) continue
          if (!isEmpty(v)) fields.push({ key: k, value: v })
        }
      }
      continue
    }
    if (!isEmpty(value)) fields.push({ key, value })
  }

  return fields
}

/** crawler 把學校 115-2 新增的「AI 能力圖像」原文放在 `extra` 底下 */
const AI_ABILITY_KEY = 'AI 能力圖像'

/** 學校頁面上的評分說明,0~5 分各自的意思 */
export const AI_ABILITY_LEVELS = [
  '未涉及',
  '略有涉及',
  '部分涉及',
  '明確融入',
  '重要融入',
  '核心培養',
] as const

export interface AiAbility {
  label: string
  score: number
}

/**
 * 從原文裡挑出 `[A]指標名稱` 和它後面的 0~5 分。
 *
 * 原文是學校表格攤平的結果(說明、評分說明、再一列一個指標),
 * 指標和分數之間隔著換行或 tab。抓不到任何一項就回空陣列,讓呼叫端退回原文。
 */
export function aiAbilities(syllabus: Syllabus): AiAbility[] {
  const extra = (syllabus as unknown as { extra?: Record<string, unknown> }).extra
  const raw = extra?.[AI_ABILITY_KEY]
  if (typeof raw !== 'string') return []
  return [...raw.matchAll(/\[[A-Z]\]\s*(.+?)\s+([0-5])(?=\s|$)/g)].map((m) => ({
    label: m[1]!,
    score: Number(m[2]!),
  }))
}

/** 學校「延伸資源」只有這四個選項(外加「無」),順序照學校頁面 */
export const TEACHING_METHODS = [
  {
    title: '混成學習',
    desc: '課程結合實體授課與線上學習（同步視訊／非同步活動）。',
  },
  {
    title: '數位教材資源應用',
    desc: '採用影音多媒體或具開放授權之資源（如OCW、開放教科書）作為主要或輔助教材。',
  },
  {
    title: '參與式創新教學',
    desc: '強調學生參與與產出，導入翻轉、PBL/專題、設計思考或遊戲化等策略。',
  },
  {
    title: '數位科技融入',
    desc: '運用生成式AI、VR/AR、IoT、IRS等新興科技輔助教學與評量。',
  },
] as const

const isNone = (line: string) => /^無\s*[（(]?\s*(None)?\s*[）)]?$/.test(line.trim())

/**
 * crawler 把每個勾選的選項攤平成三行:「標題 (English)」、中文說明、英文說明。
 * 認得的選項收進 `selected`,認不得的行原樣放進 `others`,不讓新選項消失。
 */
export function teachingMethods(lines: readonly string[]): {
  selected: Set<string>
  others: string[]
} {
  const selected = new Set<string>()
  const others: string[] = []
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!.trim()
    const method = TEACHING_METHODS.find(
      (m) => line === m.title || line.startsWith(`${m.title} (`),
    )
    if (method) {
      selected.add(method.title)
      // 後面緊接著的中英文說明是固定文字,一起吃掉
      if (lines[i + 1]?.trim() === method.desc) i += 2
    } else if (!isNone(line)) {
      others.push(line)
    }
  }
  return { selected, others }
}

/** 聯合國 SDGs 官方色 */
const SDG_COLORS = [
  '#E5243B',
  '#DDA63A',
  '#4C9F38',
  '#C5192D',
  '#FF3A21',
  '#26BDE2',
  '#FCC30B',
  '#A21942',
  '#FD6925',
  '#DD1367',
  '#FD9D24',
  '#BF8B2E',
  '#3F7E44',
  '#0A97D9',
  '#56C02B',
  '#00689D',
  '#19486A',
]

export interface Sdg {
  goal: number
  name: string
  en: string
  color: string
}

/** 「SDG9：產業創新與基礎設施（Industry, Innovation and Infrastructure）」拆成編號、中英文名稱 */
export function sdgGoals(items: readonly string[]): { goals: Sdg[]; others: string[] } {
  const goals: Sdg[] = []
  const others: string[] = []
  for (const item of items) {
    const m = /^SDG\s*(\d{1,2})\s*[：:]\s*(.+?)\s*[（(](.+)[）)]\s*$/.exec(item.trim())
    const color = m && SDG_COLORS[Number(m[1]) - 1]
    if (m && color) goals.push({ goal: Number(m[1]), name: m[2]!, en: m[3]!, color })
    else if (!isNone(item)) others.push(item)
  }
  return { goals, others }
}

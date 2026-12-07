import type { Syllabus } from '@/types/api'
import type { SyllabusState } from '@/lib/syllabus'
import {
  AI_ABILITY_LEVELS,
  TEACHING_METHODS,
  aiAbilities,
  sdgGoals,
  teachingMethods,
  unknownSyllabusFields,
} from '@/lib/syllabus'
import { formatTaipei } from '@/lib/datetime'

/** 沒有內容時的說明。三種「沒有」的原因完全不同,不能都寫成「無資料」。 */
function Notice({
  title,
  detail,
  url,
}: {
  title: string
  detail: string
  url?: string | null
}) {
  return (
    <div className="rounded-lg border border-dashed px-4 py-10 text-center">
      <p className="font-medium">{title}</p>
      <p className="text-muted-foreground mx-auto mt-2 max-w-md text-sm">{detail}</p>
      {url && (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 inline-block text-sm underline underline-offset-4"
        >
          到學校原始頁面看看
        </a>
      )}
    </div>
  )
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-t py-4 first:border-t-0">
      <h3 className="text-muted-foreground mb-2 text-xs font-medium">{title}</h3>
      {children}
    </section>
  )
}

/** 老師填的內容常常靠換行排版,`whitespace-pre-wrap` 保住它。 */
function Text({ value }: { value: string }) {
  return <p className="text-sm leading-relaxed whitespace-pre-wrap">{value}</p>
}

function Bullets({ items }: { items: readonly string[] }) {
  return (
    <ul className="list-inside list-disc space-y-1 text-sm leading-relaxed">
      {items.map((item) => (
        <li key={item} className="whitespace-pre-wrap">
          {item}
        </li>
      ))}
    </ul>
  )
}

function Badges({ items }: { items: readonly string[] }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((item) => (
        <span
          key={item}
          className="bg-secondary text-secondary-foreground rounded px-2 py-1 text-xs"
        >
          {item}
        </span>
      ))}
    </div>
  )
}

/**
 * 陣列欄位一律經過這裡再讀。
 *
 * 爬蟲曾經整個拿掉 `ai_usage`(內容搬進 `extra`),當時這裡直接讀 `.length`,
 * 每一份有內容的大綱都丟 TypeError、整個分頁空白。缺欄位就當成空的,
 * 不要讓一個欄位拖垮整份大綱。
 */
function list(value: readonly string[] | null | undefined): readonly string[] {
  return Array.isArray(value) ? value : []
}

function Loading() {
  return (
    <p className="text-muted-foreground px-4 py-10 text-center text-sm">載入大綱中…</p>
  )
}

export function SyllabusPanel({
  state,
  syllabus,
  syllabusUrl,
}: {
  /**
   * `null` 代表大綱進度還沒回來,狀態還算不出來。
   *
   * 大綱不擋整頁渲染,所以「還不知道」是正常的一刻 ——
   * 這時說「尚未收錄」是錯的,它會閃一下錯誤訊息再變成內容。
   */
  state: SyllabusState | null
  syllabus: Syllabus | undefined
  syllabusUrl: string | null
}) {
  if (state === null) return <Loading />

  if (state.kind === 'semester-not-covered') {
    return (
      <Notice
        title="本學期未收錄教學大綱"
        detail="本站只收錄了部分學期的大綱。這不代表這門課沒有大綱 —— 到學校系統仍然查得到。"
        url={syllabusUrl}
      />
    )
  }

  if (state.kind === 'no-syllabus') {
    return (
      <Notice
        title="這門課沒有教學大綱"
        detail="學校系統裡這門課就沒有大綱連結。班週會、體育、跨校選課多半屬於這種。"
      />
    )
  }

  // 「還沒抓到」是暫時的,「沒有大綱」是永久的 —— 說法必須分得開
  if (state.kind === 'pending') {
    return (
      <Notice
        title="大綱尚未收錄"
        detail="這門課有大綱，但本站還沒抓下來。大綱是分批抓取的，過一陣子再回來看。"
        url={syllabusUrl}
      />
    )
  }

  // 知道檔案在、只是還沒到 —— 這是載入中,不是「沒有」
  if (syllabus === undefined) return <Loading />

  if (!syllabus.has_content) {
    return (
      <Notice
        title="授課教師尚未填寫大綱"
        detail="大綱頁面存在，但內容是空的。這是老師還沒填，不是本站漏抓。"
        url={syllabus.url}
      />
    )
  }

  const unknown = unknownSyllabusFields(syllabus)
  const flexibleCategory = list(syllabus.flexible_learning?.category)
  const sdg = sdgGoals(list(syllabus.sdgs))
  const aiUsage = list(syllabus.ai_usage)
  const methods = teachingMethods(list(syllabus.extended_resources))
  const contact = list(syllabus.contact)
  const abilities = aiAbilities(syllabus)
  const flex = syllabus.flexible_learning
  const flexDetails = (
    [
      ['時數', flex?.hours != null ? `${flex.hours} 小時` : null],
      ['學習成果', flex?.outcome],
      ['評量比例', flex?.assessment_ratio],
    ] as [string, string | null | undefined][]
  ).filter((d): d is [string, string] => !!d[1])

  return (
    <div>
      {syllabus.outline && (
        <Block title="教學目標">
          <Text value={syllabus.outline} />
        </Block>
      )}

      {syllabus.schedule && (
        <Block title="教學進度">
          <Text value={syllabus.schedule} />
        </Block>
      )}

      {syllabus.assessment && (
        <Block title="評量方式">
          <Text value={syllabus.assessment} />
        </Block>
      )}

      {syllabus.materials && (
        <Block title="教材">
          <Text value={syllabus.materials} />
        </Block>
      )}

      {(flexibleCategory.length > 0 ||
        syllabus.flexible_learning?.content ||
        flexDetails.length > 0) && (
        <Block title="彈性學習">
          {flexibleCategory.length > 0 && <Badges items={flexibleCategory} />}
          {syllabus.flexible_learning?.content && (
            <div className="mt-2">
              <Text value={syllabus.flexible_learning.content} />
            </div>
          )}
          {flexDetails.length > 0 && (
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              {flexDetails.map(([term, value]) => (
                <div key={term} className="contents">
                  <dt className="text-muted-foreground">{term}</dt>
                  <dd className="whitespace-pre-wrap">{value}</dd>
                </div>
              ))}
            </dl>
          )}
        </Block>
      )}

      {abilities.length > 0 && (
        <Block title="AI 能力圖像">
          <p className="text-muted-foreground mb-3 text-xs">
            授課教師依實際教學情形自評，0–5 分
          </p>
          <ul className="space-y-3">
            {abilities.map(({ label, score }) => (
              <li key={label} className="text-sm">
                <div className="flex items-baseline justify-between gap-3">
                  {/* 「中文 / English」拆兩行，手機上才不會斷在英文中間 */}
                  <span>
                    {label.split(' / ')[0]}
                    {label.includes(' / ') && (
                      <span className="text-muted-foreground block text-xs">
                        {label.split(' / ').slice(1).join(' / ')}
                      </span>
                    )}
                  </span>
                  <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
                    {score} · {AI_ABILITY_LEVELS[score]}
                  </span>
                </div>
                <div className="mt-1 flex gap-0.5" aria-hidden="true">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <span
                      key={i}
                      className={`h-1.5 flex-1 rounded-sm ${i <= score ? 'bg-primary' : 'bg-muted'}`}
                    />
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </Block>
      )}

      {(methods.selected.size > 0 || methods.others.length > 0) && (
        <Block title="延伸資源">
          {methods.selected.size > 0 && (
            // 四個選項全列，本課採用的亮起來 —— 沒採用什麼也是資訊
            <ul className="grid gap-2 sm:grid-cols-2">
              {TEACHING_METHODS.map(({ title, desc }) => {
                const on = methods.selected.has(title)
                return (
                  <li
                    key={title}
                    className={`rounded-lg border p-3 ${on ? 'border-primary/40 bg-primary/10' : 'opacity-50'}`}
                  >
                    <p className={`text-sm ${on ? 'font-semibold' : 'font-medium'}`}>
                      {title}
                      <span className="sr-only">{on ? '(本課採用)' : '(未採用)'}</span>
                    </p>
                    <p className="text-muted-foreground mt-1 text-xs leading-relaxed">
                      {desc}
                    </p>
                  </li>
                )
              })}
            </ul>
          )}
          {methods.others.length > 0 && (
            <div className={methods.selected.size > 0 ? 'mt-3' : undefined}>
              <Bullets items={methods.others} />
            </div>
          )}
        </Block>
      )}

      {(sdg.goals.length > 0 || sdg.others.length > 0) && (
        <Block title="永續發展目標（SDGs）">
          {sdg.goals.length > 0 && (
            <ul className="flex flex-wrap gap-3">
              {sdg.goals.map(({ goal, name, en, color }) => (
                <li key={goal} className="w-30">
                  <div
                    className="flex aspect-square flex-col gap-1 rounded-md p-2 text-white"
                    style={{ backgroundColor: color }}
                    title={en}
                  >
                    <span className="text-3xl leading-none font-bold">{goal}</span>
                    <span className="text-[10px] leading-tight font-semibold uppercase">
                      {en}
                    </span>
                  </div>
                  {/* 方塊寬 = 最長中文名(SDG16 十個字)的寬度,名稱才不會剩一個字掉到第二行 */}
                  <p className="mt-1 text-center text-xs whitespace-nowrap">{name}</p>
                </li>
              ))}
            </ul>
          )}
          {sdg.others.length > 0 && (
            <div className={sdg.goals.length > 0 ? 'mt-3' : undefined}>
              <Badges items={sdg.others} />
            </div>
          )}
        </Block>
      )}

      {aiUsage.length > 0 && (
        <Block title="生成式 AI 使用">
          <Badges items={aiUsage} />
        </Block>
      )}

      {contact.length > 0 && (
        <Block title="聯絡方式">
          <Bullets items={contact} />
          {syllabus.teacher_email && (
            <p className="mt-1 text-sm">
              <a
                href={`mailto:${syllabus.teacher_email}`}
                className="underline underline-offset-4"
              >
                {syllabus.teacher_email}
              </a>
            </p>
          )}
        </Block>
      )}

      {syllabus.notes && (
        <Block title="備註">
          <Text value={syllabus.notes} />
        </Block>
      )}

      {/* 學校加了新欄位時要看得見，不能默默吞掉 */}
      {unknown.map((field) => (
        <Block key={field.key} title={field.key}>
          {Array.isArray(field.value) ? (
            <Bullets items={field.value.map((v) => String(v))} />
          ) : (
            <Text value={String(field.value)} />
          )}
        </Block>
      ))}

      <footer className="text-muted-foreground border-t pt-4 text-xs">
        {/* 兩個時間的意義不同，標籤要寫清楚：一個是老師改的，一個是我們抓的 */}
        <p>
          {syllabus.updated_at
            ? `教師最後更新 ${formatTaipei(syllabus.updated_at)}`
            : '教師未提供更新時間'}
          {/* 已凍結學期的記錄沒有 fetched_at(schema v3)——
              沒有就整段不印，不要留一個「本站抓取 」後面空白 */}
          {syllabus.fetched_at && (
            <>
              <span className="mx-1.5">·</span>
              本站抓取 {formatTaipei(syllabus.fetched_at)}
            </>
          )}
        </p>
        <a
          href={syllabus.url}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-1 inline-block underline underline-offset-4"
        >
          學校原始大綱頁
        </a>
      </footer>
    </div>
  )
}

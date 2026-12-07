import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { SyllabusPanel } from './SyllabusPanel'
import type { Syllabus } from '@/types/api'

/**
 * 這支測試存在的理由很具體:**115-1 全部 1,909 份大綱掃過一遍,
 * 沒有任何一份 `has_content` 是 `false`**,也沒有任何一份還沒抓到。
 *
 * 也就是說「教師尚未填寫」與「尚未收錄」這兩個分支,在瀏覽器裡點不出來 ——
 * 這正是單元測試該補上的位置。等哪天真的出現這種課,畫面已經是對的。
 */
function syllabus(overrides: Partial<Syllabus> = {}): Syllabus {
  return {
    schema_version: 2,
    year: 115,
    sem: 1,
    course_id: '364893',
    course_name: '數位影像處理',
    teachers: ['白敦文'],
    department_ids: ['59'],
    url: 'https://aps.ntut.edu.tw/course/tw/ShowSyllabus.jsp?snum=364893',
    fetched_at: '2026-09-05T06:21:43Z',
    has_content: true,
    teacher_name: '白敦文',
    teacher_email: null,
    updated_at: '2026-08-11T01:00:23Z',
    outline: '教學目標的內容',
    schedule: null,
    flexible_learning: null,
    assessment: null,
    materials: null,
    contact: [],
    extended_resources: [],
    sdgs: [],
    ai_usage: [],
    notes: null,
    ...overrides,
  }
}

/** exactOptionalPropertyTypes 下不能塞 undefined,要真的把 key 拿掉。 */
function withoutFetchedAt(): Syllabus {
  const record = syllabus()
  delete (record as { fetched_at?: string }).fetched_at
  return record
}

describe('SyllabusPanel', () => {
  it('大綱檔在但老師沒填時,說明是老師沒填,不是本站漏抓', () => {
    render(
      <SyllabusPanel
        state={{ kind: 'available', version: '2026-09-05T06:21:43Z' }}
        syllabus={syllabus({ has_content: false, outline: null })}
        syllabusUrl="https://aps.ntut.edu.tw/course/tw/ShowSyllabus.jsp?snum=364893"
      />,
    )

    expect(screen.getByText('授課教師尚未填寫大綱')).toBeInTheDocument()
    // 老師沒填時給學校原始頁當退路 —— 那裡的內容可能比我們抓到的新
    expect(screen.getByRole('link')).toHaveAttribute(
      'href',
      'https://aps.ntut.edu.tw/course/tw/ShowSyllabus.jsp?snum=364893',
    )
  })

  it('有大綱連結但還沒抓到時,說法要和「這門課沒有大綱」分得開', () => {
    render(
      <SyllabusPanel
        state={{ kind: 'pending' }}
        syllabus={undefined}
        syllabusUrl="https://aps.ntut.edu.tw/course/tw/ShowSyllabus.jsp?snum=1"
      />,
    )

    // 「還沒抓到」是暫時的,「沒有大綱」是永久的 —— 兩者混用會誤導
    expect(screen.getByText('大綱尚未收錄')).toBeInTheDocument()
    expect(screen.queryByText('這門課沒有教學大綱')).not.toBeInTheDocument()
  })

  it('這門課本來就沒有大綱時不給原始頁連結 —— 那個連結不存在', () => {
    render(
      <SyllabusPanel
        state={{ kind: 'no-syllabus' }}
        syllabus={undefined}
        syllabusUrl={null}
      />,
    )

    expect(screen.getByText('這門課沒有教學大綱')).toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })

  it('本學期未收錄時明講是本站沒收,不是這門課沒有大綱', () => {
    render(
      <SyllabusPanel
        state={{ kind: 'semester-not-covered' }}
        syllabus={undefined}
        syllabusUrl="https://aps.ntut.edu.tw/course/tw/ShowSyllabus.jsp?snum=1"
      />,
    )

    expect(screen.getByText('本學期未收錄教學大綱')).toBeInTheDocument()
  })

  it('大綱還在路上時顯示載入中,不能先說「尚未收錄」再改口', () => {
    // 大綱不擋整頁渲染,所以面板一定會先遇到「還沒拿到」的一刻。
    // 這時說「尚未收錄」是錯的 —— 它會閃一下錯誤訊息再變成內容
    render(
      <SyllabusPanel
        state={{ kind: 'available', version: '2026-09-05T06:21:43Z' }}
        syllabus={undefined}
        syllabusUrl="https://aps.ntut.edu.tw/x"
      />,
    )

    expect(screen.getByText('載入大綱中…')).toBeInTheDocument()
    expect(screen.queryByText('大綱尚未收錄')).not.toBeInTheDocument()
  })

  it('大綱進度還沒回來時也是載入中 —— 狀態根本還算不出來', () => {
    render(<SyllabusPanel state={null} syllabus={undefined} syllabusUrl={null} />)

    expect(screen.getByText('載入大綱中…')).toBeInTheDocument()
  })

  it('已凍結學期沒有 fetched_at 時,不印出「本站抓取」後面一片空白', () => {
    // schema v3 起,凍結學期的大綱記錄不帶 fetched_at
    render(
      <SyllabusPanel
        state={{ kind: 'available', version: '2026-09-05T10:40:52Z' }}
        syllabus={withoutFetchedAt()}
        syllabusUrl="https://aps.ntut.edu.tw/x"
      />,
    )

    expect(screen.getByText(/教師最後更新 2026-08-11/)).toBeInTheDocument()
    expect(screen.queryByText(/本站抓取/)).not.toBeInTheDocument()
  })

  it('有內容時把老師更新時間與本站抓取時間分開標示', () => {
    render(
      <SyllabusPanel
        state={{ kind: 'available', version: '2026-09-05T06:21:43Z' }}
        syllabus={syllabus()}
        syllabusUrl="https://aps.ntut.edu.tw/x"
      />,
    )

    // 兩個時間的意義完全不同,只寫一個「更新時間」會讓人以為老師昨天改過
    expect(screen.getByText(/教師最後更新 2026-08-11/)).toBeInTheDocument()
    expect(screen.getByText(/本站抓取 2026-09-05/)).toBeInTheDocument()
    expect(screen.getByText('教學目標的內容')).toBeInTheDocument()
  })
})

describe('SyllabusPanel 各個區塊', () => {
  it('每個有內容的區塊都畫出來,沒看過的欄位也要看得見', () => {
    render(
      <SyllabusPanel
        state={{ kind: 'available', version: 'v' }}
        syllabus={
          {
            ...syllabus({
              schedule: '第一週 導論',
              assessment: '期中 50%',
              materials: '課本',
              flexible_learning: { category: ['自主學習'], content: '每週一篇心得' },
              sdgs: ['SDG 4'],
              ai_usage: ['可使用'],
              extended_resources: ['https://example.invalid'],
              contact: ['週二下午'],
              teacher_email: 'teacher@example.invalid',
              notes: '請準時',
              updated_at: null,
            }),
            new_list: ['甲', '乙'],
            new_text: '新的說明',
          } as Syllabus
        }
        syllabusUrl="https://aps.ntut.edu.tw/x"
      />,
    )

    for (const title of [
      '教學目標',
      '教學進度',
      '評量方式',
      '教材',
      '彈性學習',
      '永續發展目標（SDGs）',
      '生成式 AI 使用',
      '延伸資源',
      '聯絡方式',
      '備註',
      'new_list',
      'new_text',
    ]) {
      expect(screen.getByRole('heading', { name: title })).toBeInTheDocument()
    }
    expect(screen.getByText('每週一篇心得')).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'teacher@example.invalid' }),
    ).toHaveAttribute('href', 'mailto:teacher@example.invalid')
    expect(screen.getByText('乙')).toBeInTheDocument()
    expect(screen.getByText('新的說明')).toBeInTheDocument()
    expect(screen.getByText(/教師未提供更新時間/)).toBeInTheDocument()
  })

  it('彈性學習只有類別或只有內容都照樣顯示,兩者皆空就整段不畫', () => {
    const { rerender } = render(
      <SyllabusPanel
        state={{ kind: 'available', version: 'v' }}
        syllabus={syllabus({
          flexible_learning: { category: [], content: '只有內容' },
        })}
        syllabusUrl={null}
      />,
    )
    expect(screen.getByText('只有內容')).toBeInTheDocument()

    rerender(
      <SyllabusPanel
        state={{ kind: 'available', version: 'v' }}
        syllabus={syllabus({ flexible_learning: { category: [], content: null } })}
        syllabusUrl={null}
      />,
    )
    expect(screen.queryByRole('heading', { name: '彈性學習' })).toBeNull()
  })

  it('延伸資源四個選項全列、採用的標出來;SDGs 畫成方塊，「無」不顯示', () => {
    render(
      <SyllabusPanel
        state={{ kind: 'available', version: 'v' }}
        syllabus={syllabus({
          extended_resources: [
            '混成學習 (Blended Learning)',
            '課程結合實體授課與線上學習（同步視訊／非同步活動）。',
            'Combines face-to-face instruction with online learning.',
            '學校新加的選項',
          ],
          sdgs: [
            'SDG9：產業創新與基礎設施（Industry, Innovation and Infrastructure）',
            '無（None）',
            'SDG 4',
          ],
        })}
        syllabusUrl={null}
      />,
    )

    expect(screen.getByText('(本課採用)').parentElement).toHaveTextContent('混成學習')
    expect(screen.getAllByText('(未採用)')).toHaveLength(3)
    expect(screen.getByText('學校新加的選項')).toBeInTheDocument()
    expect(screen.queryByText(/Combines/)).toBeNull()

    expect(screen.getByText('產業創新與基礎設施')).toBeInTheDocument()
    expect(screen.getByText('9')).toBeInTheDocument()
    expect(screen.getByText('SDG 4')).toBeInTheDocument()
    expect(screen.queryByText('無（None）')).toBeNull()
  })

  it('AI 能力圖像的中英文名稱拆兩行，沒有英文的照原樣', () => {
    render(
      <SyllabusPanel
        state={{ kind: 'available', version: 'v' }}
        syllabus={
          {
            ...syllabus(),
            extra: {
              'AI 能力圖像':
                '[A]運用 AI 學習的能力 / Ability to Learn with AI\n\n1\n\n[B]只有中文的指標\n\n4',
            },
          } as Syllabus
        }
        syllabusUrl={null}
      />,
    )

    expect(screen.getByText('Ability to Learn with AI')).toBeInTheDocument()
    expect(screen.getByText('1 · 略有涉及')).toBeInTheDocument()
    expect(screen.getByText('只有中文的指標')).toBeInTheDocument()
    expect(screen.getByText('4 · 重要融入')).toBeInTheDocument()
  })

  it('聯絡方式沒有信箱時只列文字', () => {
    render(
      <SyllabusPanel
        state={{ kind: 'available', version: 'v' }}
        syllabus={syllabus({ contact: ['研究室 101'] })}
        syllabusUrl={null}
      />,
    )
    expect(screen.getByText('研究室 101')).toBeInTheDocument()
    expect(document.querySelector('a[href^="mailto:"]')).toBeNull()
  })
})

describe('SyllabusPanel 爬蟲拿掉欄位時', () => {
  // 115-1 起的大綱沒有 `ai_usage`、多了 `extra`。當時直接讀 `.length`,
  // 每一份有內容的大綱都丟 TypeError,整個分頁是空的。
  it('沒有 ai_usage 仍然畫得出來,extra 的內容也看得見', () => {
    const record = {
      ...syllabus({ sdgs: ['SDG3'] }),
      extra: { 'AI 能力圖像': '0 未涉及，5 核心培養' },
    }
    delete (record as { ai_usage?: string[] }).ai_usage

    render(
      <SyllabusPanel
        state={{ kind: 'available', version: 'v' }}
        syllabus={record}
        syllabusUrl={null}
      />,
    )

    expect(screen.getByText('教學目標的內容')).toBeInTheDocument()
    expect(screen.getByText('SDG3')).toBeInTheDocument()
    expect(screen.queryByText('生成式 AI 使用')).not.toBeInTheDocument()
    expect(screen.getByText('AI 能力圖像')).toBeInTheDocument()
  })

  it('陣列欄位整個不見也不會掛', () => {
    const record = syllabus({ flexible_learning: { content: '只有內容' } as never })
    for (const key of ['contact', 'extended_resources', 'sdgs', 'ai_usage'] as const) {
      delete (record as Partial<Syllabus>)[key]
    }

    render(
      <SyllabusPanel
        state={{ kind: 'available', version: 'v' }}
        syllabus={record}
        syllabusUrl={null}
      />,
    )

    expect(screen.getByText('只有內容')).toBeInTheDocument()
  })
})

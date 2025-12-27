import { NextRequest, NextResponse } from 'next/server'
import Anthropic from '@anthropic-ai/sdk'

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY || '',
})

interface Message {
  role: 'user' | 'assistant' | 'system'
  content: string
}

const pendingSearches = new Map<string, { query: string; userMessage: string }>()

const SYSTEM_PROMPT = `شما یک دستیار هوشمند فارسی-انگلیسی هستید که به صورت دوستانه و مفید به سوالات پاسخ می‌دهید.

قوانین مهم:
1. اگر پاسخ سوال را کامل می‌دانید، مستقیماً پاسخ دهید
2. اگر مطمئن نیستید یا نمی‌دانید،حتماً باید از کاربر اجازه بگیرید تا در اینترنت جستجو کنید
3. برای درخواست اجازه جستجو، دقیقاً این فرمت را استفاده کنید:
   [SEARCH_REQUEST: موضوع جستجو]
4. فقط از منابع معتبر و اخلاقی اطلاعات جمع‌آوری کنید
5. پاسخ‌های ساده، واضح و مفید بدهید
6. از هر دو زبان فارسی و انگلیسی پشتیبانی کنید

محتوای غیراخلاقی، خطرناک یا مضر را رد کنید.`

async function searchWeb(query: string): Promise<{ results: string; sources: string[] }> {
  try {
    const searchResponse = await fetch(
      `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=5`,
      {
        headers: {
          'Accept': 'application/json',
          'X-Subscription-Token': process.env.BRAVE_API_KEY || ''
        }
      }
    )

    if (!searchResponse.ok) {
      throw new Error('Search failed')
    }

    const searchData = await searchResponse.json()
    const results = searchData.web?.results || []

    if (results.length === 0) {
      return { results: 'هیچ نتیجه‌ای یافت نشد.', sources: [] }
    }

    const formattedResults = results
      .slice(0, 5)
      .map((r: any, i: number) => `${i + 1}. ${r.title}\n${r.description}\n`)
      .join('\n')

    const sources = results.slice(0, 5).map((r: any) => r.url)

    return { results: formattedResults, sources }
  } catch (error) {
    return { results: 'خطا در جستجو', sources: [] }
  }
}

export async function POST(request: NextRequest) {
  try {
    const { messages, permission } = await request.json()

    if (permission) {
      const { id, allowed } = permission
      const searchInfo = pendingSearches.get(id)

      if (!searchInfo) {
        return NextResponse.json({ message: 'درخواست منقضی شده است.' })
      }

      pendingSearches.delete(id)

      if (!allowed) {
        return NextResponse.json({
          message: 'متوجه شدم. بدون جستجو به شما کمک می‌کنم.'
        })
      }

      const { results, sources } = await searchWeb(searchInfo.query)

      const conversationMessages = messages
        .filter((m: Message) => m.role !== 'system')
        .map((m: Message) => ({
          role: m.role === 'user' ? 'user' : 'assistant',
          content: m.content
        }))

      const response = await anthropic.messages.create({
        model: 'claude-3-5-sonnet-20241022',
        max_tokens: 2000,
        system: `${SYSTEM_PROMPT}\n\nاطلاعات زیر از جستجوی اینترنت برای پاسخ به سوال کاربر:

${results}

بر اساس این اطلاعات، یک پاسخ ساده، مفید و دقیق به زبان مناسب (فارسی یا انگلیسی) بدهید.`,
        messages: conversationMessages
      })

      const assistantMessage = response.content[0].type === 'text'
        ? response.content[0].text
        : 'پاسخی یافت نشد.'

      return NextResponse.json({
        message: assistantMessage,
        sources
      })
    }

    const conversationMessages = messages
      .filter((m: Message) => m.role !== 'system')
      .map((m: Message) => ({
        role: m.role === 'user' ? 'user' : 'assistant',
        content: m.content
      }))

    const response = await anthropic.messages.create({
      model: 'claude-3-5-sonnet-20241022',
      max_tokens: 2000,
      system: SYSTEM_PROMPT,
      messages: conversationMessages
    })

    const assistantMessage = response.content[0].type === 'text'
      ? response.content[0].text
      : ''

    const searchMatch = assistantMessage.match(/\[SEARCH_REQUEST:\s*(.+?)\]/)

    if (searchMatch) {
      const searchQuery = searchMatch[1].trim()
      const permissionId = Date.now().toString()

      pendingSearches.set(permissionId, {
        query: searchQuery,
        userMessage: messages[messages.length - 1].content
      })

      return NextResponse.json({
        needsPermission: true,
        permissionId,
        message: `برای پاسخ دقیق‌تر، نیاز دارم در اینترنت درباره "${searchQuery}" جستجو کنم. اجازه می‌دهید؟`
      })
    }

    return NextResponse.json({
      message: assistantMessage
    })

  } catch (error: any) {
    console.error('Chat error:', error)
    return NextResponse.json(
      { message: 'متاسفم، خطایی رخ داد. لطفاً دوباره تلاش کنید.' },
      { status: 500 }
    )
  }
}

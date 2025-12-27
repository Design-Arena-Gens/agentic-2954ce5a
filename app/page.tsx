'use client'

import { useState, useRef, useEffect } from 'react'

interface Message {
  role: 'user' | 'assistant' | 'system'
  content: string
  sources?: string[]
  needsPermission?: boolean
  permissionId?: string
}

export default function Home() {
  const [messages, setMessages] = useState<Message[]>([
    {
      role: 'assistant',
      content: 'سلام! من دستیار هوشمند شما هستم. از من هر سوالی بپرسید. اگر جوابی نداشته باشم، با اجازه شما در اینترنت جستجو می‌کنم.'
    }
  ])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  useEffect(() => {
    scrollToBottom()
  }, [messages])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!input.trim() || loading) return

    const userMessage: Message = { role: 'user', content: input }
    setMessages(prev => [...prev, userMessage])
    setInput('')
    setLoading(true)

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [...messages, userMessage]
        })
      })

      const data = await response.json()

      if (data.needsPermission) {
        setMessages(prev => [...prev, {
          role: 'system',
          content: data.message,
          needsPermission: true,
          permissionId: data.permissionId
        }])
      } else {
        setMessages(prev => [...prev, {
          role: 'assistant',
          content: data.message,
          sources: data.sources
        }])
      }
    } catch (error) {
      setMessages(prev => [...prev, {
        role: 'assistant',
        content: 'متاسفم، خطایی رخ داد. لطفاً دوباره امتحان کنید.'
      }])
    } finally {
      setLoading(false)
    }
  }

  const handlePermission = async (permissionId: string, allowed: boolean) => {
    setLoading(true)

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: messages,
          permission: { id: permissionId, allowed }
        })
      })

      const data = await response.json()

      setMessages(prev => prev.filter(m => m.permissionId !== permissionId))

      if (allowed) {
        setMessages(prev => [...prev, {
          role: 'assistant',
          content: data.message,
          sources: data.sources
        }])
      } else {
        setMessages(prev => [...prev, {
          role: 'assistant',
          content: 'متوجه شدم. بدون جستجو در اینترنت به شما کمک می‌کنم.'
        }])
      }
    } catch (error) {
      setMessages(prev => [...prev, {
        role: 'assistant',
        content: 'متاسفم، خطایی رخ داد.'
      }])
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="container">
      <div className="header">
        <h1>دستیار هوشمند فارسی-انگلیسی</h1>
        <p>پرسش کنید، یاد بگیرید، پیشرفت کنید</p>
      </div>

      <div className="chat-container">
        <div className="messages">
          {messages.map((msg, idx) => (
            <div key={idx} className={`message ${msg.role}`}>
              <div>{msg.content}</div>

              {msg.sources && msg.sources.length > 0 && (
                <div className="sources">
                  <strong>منابع:</strong>
                  {msg.sources.map((source, i) => (
                    <a key={i} href={source} target="_blank" rel="noopener noreferrer">
                      {source}
                    </a>
                  ))}
                </div>
              )}

              {msg.needsPermission && msg.permissionId && (
                <div className="permission-buttons">
                  <button
                    className="allow"
                    onClick={() => handlePermission(msg.permissionId!, true)}
                    disabled={loading}
                  >
                    بله، جستجو کن
                  </button>
                  <button
                    className="deny"
                    onClick={() => handlePermission(msg.permissionId!, false)}
                    disabled={loading}
                  >
                    خیر، نیازی نیست
                  </button>
                </div>
              )}
            </div>
          ))}

          {loading && (
            <div className="message assistant">
              <div className="loading">
                <span></span>
                <span></span>
                <span></span>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        <form onSubmit={handleSubmit} className="input-container">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="سوال خود را بپرسید..."
            rows={2}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                handleSubmit(e)
              }
            }}
          />
          <button type="submit" disabled={loading || !input.trim()}>
            ارسال
          </button>
        </form>
      </div>
    </div>
  )
}

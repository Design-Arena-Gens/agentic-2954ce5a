import './globals.css'
import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'دستیار هوشمند فارسی-انگلیسی',
  description: 'یک دستیار هوشمند که با جستجو در اینترنت به شما کمک می‌کند',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="fa" dir="rtl">
      <body>{children}</body>
    </html>
  )
}

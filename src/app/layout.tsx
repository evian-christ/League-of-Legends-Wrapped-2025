import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Rift Rewind',
  description: 'Riot + AWS 기반 개인 맞춤 LoL 연말 인사이트 웹앱',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  )
}
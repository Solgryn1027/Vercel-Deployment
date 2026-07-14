import type { Metadata } from "next";
import { Geist } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "사내 데이터 시각화 대시보드",
  description:
    "총매출·신규가입·활성사용자·전환율을 주간/월간/분기 단위로 한 화면에서 봅니다.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // suppressHydrationWarning: 아래 스크립트가 React보다 먼저 data-theme을 붙이기 때문에
    // 서버가 만든 HTML과 잠깐 달라지는데, 의도된 것이라 경고를 끈다
    <html lang="ko" suppressHydrationWarning>
      <head>
        {/*
          화면이 그려지기 전에 저장해둔 테마를 먼저 적용한다.
          이게 없으면 다크모드 사용자에게 흰 화면이 한 번 번쩍인다.
        */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var t=localStorage.getItem("dashboard-theme");if(t==="dark"||t==="light"){document.documentElement.dataset.theme=t}}catch(e){}`,
          }}
        />
      </head>
      <body className={`${geistSans.variable} antialiased`}>{children}</body>
    </html>
  );
}

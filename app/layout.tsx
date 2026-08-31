import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("http://127.0.0.1:3000"),
  title: "빅분기 학습실",
  description: "빅데이터분석기사 기출문제를 한 문제씩 또는 실전 모의고사로 풀어보는 로컬 학습 앱",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}

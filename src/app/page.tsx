import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center gap-4 px-4 text-center">
      <h1 className="text-2xl font-semibold">インフルエンサー・プロフィールページ</h1>
      <p className="text-sm text-gray-600">
        Instagramに投稿するだけで、紹介した商品の購入リンク付きプロフィールページが自動で更新されます。
      </p>
      <Link href="/admin" className="rounded bg-black px-4 py-2 text-sm text-white">
        はじめる（Instagramと連携）
      </Link>
    </main>
  );
}

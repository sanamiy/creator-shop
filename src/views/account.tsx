import { EditShell, type Me } from "./dashboard";

/** 連携解除とデータ削除の確認画面。チェックを入れないと削除ボタンが押せない（ブラウザのダイアログは使わない） */
export function DeleteAccountPage(props: { me: Me }) {
  return (
    <EditShell title="Delete data" back="/admin/website">
      <div class="stack" style="gap:12px">
        <h1 class="h1">連携解除とデータ削除</h1>
        <p class="t14" style="line-height:1.6;color:var(--body)">
          Instagramとの連携を解除し、クリエーターショップに保存しているあなたのデータをすべて削除します。元に戻すことはできません。
        </p>
        <ul class="t14" style="line-height:1.7;color:var(--body);margin:0;padding-left:1.2em">
          <li>Instagramのアカウント情報とアクセストークン</li>
          <li>取り込んだ投稿のキャプション・リンク・サムネイルのURL</li>
          <li>商品リンク、楽天アフィリエイトID、ページの設定、通知の登録</li>
          <li>公開ページ（/{props.me.handle}）も表示されなくなります</li>
        </ul>
        <p class="t13 sub" style="line-height:1.6">Instagram上の投稿は削除されません。もう一度使うときは、改めて連携してください。</p>
        <p class="t13 sub" style="line-height:1.6">
          This disconnects Instagram and permanently deletes all of your data, including your public page. Your Instagram posts are not affected.
        </p>
      </div>
      <form action="/admin/account/delete" method="post" class="stack" style="gap:16px;margin:0">
        <label class="row t14" style="gap:10px;align-items:flex-start;line-height:1.5">
          <input type="checkbox" name="confirm" value="yes" required style="width:20px;height:20px;margin-top:1px" />
          <span>削除すると元に戻せないことを理解しました / I understand this cannot be undone</span>
        </label>
        <button class="btn primary lg" style="background:#8A1C1C;border-color:#8A1C1C;color:#fff">
          連携を解除してデータを削除
        </button>
        <a class="btn lg" href="/admin/website">キャンセル</a>
      </form>
    </EditShell>
  );
}

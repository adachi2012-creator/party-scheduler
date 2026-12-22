# カンパイ調整（Party Scheduler）🍻

ログイン不要でURLをLINEやSlackに共有するだけで、みんなの出欠（◯△×）・お店や予算のアンケート・当日の傾斜割り勘＆集金管理まで1ページで完結する飲み会調整Webアプリです。

## 主な機能
- **30秒イベント作成**：ミニカレンダーをタップするだけで候補日程を追加
- **ワンタップ出欠登録**：ログイン不要・スマホ対応の一覧表＆カード切替ビュー、ベスト日程の自動ハイライト
- **お店・予算・NG食材アンケート**：食べたいジャンルやアレルギーも同時に集計
- **傾斜割り勘＆PayPay集金チェック**：「遅れて合流」「ノンアル」メンバーの傾斜自動計算＋支払いチェック共有
- **ハイブリッド保存**：Supabase未設定時はローカルストレージで即動作し、Supabase環境変数を設定すると自動でクラウドDB＆リアルタイム同期に切り替わります

## ローカル起動方法
```bash
npm install
npm run dev
```

## GitHub + Supabase + Vercel で公開する手順
1. **Supabase**：新規プロジェクトを作成し、`supabase/schema.sql` の内容を SQL Editor に貼り付けて実行（Run）します。
2. **GitHub**：このフォルダをリポジトリとしてPushします。
3. **Vercel**：GitHubリポジトリをインポートし、Environment Variables に以下2つを設定して Deploy します：
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`

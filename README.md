# claude-deepseek-proxy

Claude Code から **Claude モデル** と **DeepSeek モデル** を同時に使えるようにする軽量ルーティングプロキシ。

`--model deepseek-v4-flash` / `--model deepseek-v4-pro` を指定すると DeepSeek の Anthropic 互換 API に、それ以外は通常通り Anthropic に転送します。Anthropic への認証はパススルーなので、**Claude Pro/Max の OAuth 認証をそのまま維持**できます。

## なぜこれが必要か

DeepSeek の[公式 Claude Code 統合ガイド](https://api-docs.deepseek.com/quick_start/agent_integrations/claude_code)は `ANTHROPIC_BASE_URL` を DeepSeek に切り替えるだけなので、**Claude 系モデルが使えなくなる**問題があります。

非公式の [claude-code-router](https://github.com/musistudio/claude-code-router) は多機能ですが、内部で OpenAI 互換 API を経由するため API キーが必須で、**Claude Pro/Max の OAuth サブスクリプションでは使えません**。

このプロキシはモデル名で振り分けるだけのシンプルな実装で、OAuth 認証も通したまま共存できます。

## 動作の仕組み

```
                    ┌─────────────────────────────────────┐
Claude Code         │  proxy.js (Node, no deps)           │
  │                 │  - body の "model" を読む           │
  └──── HTTP ─────► │  - deepseek-* なら DeepSeek に転送  │
   ANTHROPIC_BASE_  │  - それ以外は Anthropic にパス      │
   URL=127.0.0.1    └─────────────────────────────────────┘
                                │              │
                                ▼              ▼
                      api.anthropic.com    api.deepseek.com
                      (OAuth pass-through)  (key swap)
```

| リクエストの model | 転送先 | 認証 |
|---|---|---|
| `claude-*` | `api.anthropic.com` | クライアントの認証ヘッダーをそのまま通す |
| `deepseek-*` | `api.deepseek.com/anthropic` | `DEEPSEEK_API_KEY` に差し替え |

## セットアップ

### 必要なもの

- Node.js 16+ （外部 npm パッケージは不要）
- [Claude Code](https://docs.anthropic.com/en/docs/claude-code) インストール済み
- DeepSeek API キー（[platform.deepseek.com](https://platform.deepseek.com/api-keys)）

### 1. クローン

```bash
git clone https://github.com/YOUR_USER/claude-deepseek-proxy.git
cd claude-deepseek-proxy
```

### 2. API キー設定

```bash
cp .env.example ~/.claude-proxy.env
# ~/.claude-proxy.env を編集して DEEPSEEK_API_KEY を入れる
chmod 600 ~/.claude-proxy.env
```

### 3. 起動

#### A. PM2 で常駐させる（推奨）

```bash
npm install -g pm2  # 未インストールの場合
pm2 start ecosystem.config.js
pm2 save
pm2 startup        # OS 起動時に自動立ち上げ
```

#### B. 直接起動（テスト用）

```bash
DEEPSEEK_API_KEY=sk-... node proxy.js
```

### 4. Claude Code 側の設定

```bash
# ~/.bashrc または ~/.zshrc に追加
export ANTHROPIC_BASE_URL=http://127.0.0.1:18080
```

これだけです。あとは普通に `claude` を起動して `--model deepseek-v4-pro` などを指定するだけ。

## 使い方

```bash
# Claude （デフォルト・OAuth認証そのまま）
claude

# DeepSeek V4 Flash
claude --model deepseek-v4-flash

# DeepSeek V4 Pro
claude --model deepseek-v4-pro
```

### エイリアスを定義しておくと便利

`~/.bashrc` に追加:

```bash
claude() {
  case "$1" in
    -df) shift; command claude --model deepseek-v4-flash "$@" ;;
    -dp) shift; command claude --model deepseek-v4-pro   "$@" ;;
    *)        command claude "$@" ;;
  esac
}
```

これで `claude -df` / `claude -dp` で DeepSeek を起動できます。

## 既知の制限

- **`/model` ピッカーには DeepSeek は出ません**。Claude Pro/Max ユーザー向けのピッカーリストがバイナリにハードコードされているためです。`--model` フラグでの指定のみ可能。
- **ヘッダー表示**: `--model deepseek-v4-pro` を渡すとヘッダーに正しく `deepseek-v4-pro` と表示されます。
- **アイデンティティ混乱**: DeepSeek V4 に「あなたのモデル名は？」と聞くと "Claude" と答えることがあります。これはモデルの学習データ起因で、ルーティングは正しく動いています。

## ファイル構成

```
claude-deepseek-proxy/
├── proxy.js              # プロキシ本体（Node 標準 http/https のみ）
├── ecosystem.config.js   # PM2 用設定
├── .env.example          # API キーのテンプレート
└── README.md
```

## ライセンス

MIT

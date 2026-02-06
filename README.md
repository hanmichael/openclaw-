# OpenClaw — 加密市场行情分析机器人

基于 Node.js 构建的加密货币市场分析机器人，支持 **Telegram** 和 **Discord** 双平台，集成 X (Twitter) 社交情绪分析和 AI 智能分析引擎。

## 功能特性

- **实时行情** — 通过 CoinGecko API 获取价格、市值、涨跌幅
- **X/Twitter 情绪分析** — 抓取加密相关推文并进行情绪评估
- **AI 智能分析** — 综合价格走势 + 社交情绪，给出操作建议
- **恐惧贪婪指数** — 实时展示市场情绪指标
- **热门币种** — 追踪 CoinGecko 热门排行
- **定时推送** — 可配置的定时分析报告自动推送
- **双平台** — Telegram Bot + Discord Bot 同时运行
- **双引擎** — 支持 OpenAI GPT 分析，无 API Key 则使用内置规则引擎

## 架构

```
src/
├── index.js              # 入口文件
├── bots/
│   ├── telegramBot.js    # Telegram 机器人
│   └── discordBot.js     # Discord 机器人
├── services/
│   ├── marketData.js     # 市场数据服务 (CoinGecko)
│   ├── xScraper.js       # X/Twitter 抓取 + 情绪分析
│   ├── analyzer.js       # AI/规则 分析引擎
│   └── scheduler.js      # 定时任务调度器
└── utils/
    ├── config.js         # 配置管理
    ├── logger.js         # 日志
    └── formatter.js      # 消息格式化
```

## 快速开始

### 1. 安装依赖

```bash
npm install
```

### 2. 配置环境变量

```bash
cp .env.example .env
```

编辑 `.env` 文件，至少填写一个 Bot Token：

| 变量 | 必填 | 说明 |
|------|------|------|
| `TELEGRAM_BOT_TOKEN` | 二选一 | Telegram Bot Token (通过 @BotFather 获取) |
| `DISCORD_BOT_TOKEN` | 二选一 | Discord Bot Token |
| `DISCORD_CLIENT_ID` | Discord 需要 | Discord Application Client ID |
| `X_BEARER_TOKEN` | 可选 | X API v2 Bearer Token (无则用 Nitter 备用) |
| `OPENAI_API_KEY` | 可选 | OpenAI API Key (无则用规则引擎) |
| `TRACKED_COINS` | 可选 | 追踪币种，逗号分隔 (默认: bitcoin,ethereum,solana) |
| `ANALYSIS_CRON` | 可选 | 定时分析 cron 表达式 (默认: 每4小时) |
| `BOT_LANGUAGE` | 可选 | 语言: zh / en (默认: zh) |

### 3. 启动

```bash
# 直接运行
npm start

# 开发模式 (自动重载)
npm run dev

# Docker 部署
docker compose up -d
```

## Bot 命令

### Telegram

| 命令 | 说明 |
|------|------|
| `/start` | 欢迎信息 |
| `/price` | 查看追踪币种实时行情 |
| `/analyze` | AI 智能分析报告 |
| `/trending` | 热门币种 |
| `/fear` | 恐惧贪婪指数 |
| `/track <coin>` | 添加追踪币种 |
| `/help` | 帮助 |
| 直接输入币种名/符号 | 快速查询 (如: btc, ethereum) |

### Discord (Slash Commands)

| 命令 | 说明 |
|------|------|
| `/price` | 查看追踪币种实时行情 |
| `/analyze` | AI 智能分析报告 |
| `/trending` | 热门币种 (Embed 卡片) |
| `/fear` | 恐惧贪婪指数 (Embed 卡片) |
| `/track <coin>` | 添加追踪币种 |
| `/ask <coin>` | 查询单个币种 |

## 获取 Bot Token

### Telegram
1. 在 Telegram 搜索 `@BotFather`
2. 发送 `/newbot`，按提示创建
3. 获取 Token 填入 `.env`

### Discord
1. 前往 [Discord Developer Portal](https://discord.com/developers/applications)
2. 创建 Application → Bot → 复制 Token
3. 开启 `applications.commands` 权限
4. 生成邀请链接，将 Bot 添加到服务器

### X/Twitter API
1. 前往 [X Developer Portal](https://developer.x.com)
2. 创建 Project → 获取 Bearer Token

## License

MIT

# AI Aggregator Web

一个本地网页应用，同时向多个 AI（ChatGPT、Claude、Gemini、Perplexity）提问，收集回答后自动生成汇总分析。

## ✨ 特性

- 🚀 **并行请求** - 同时向多个 AI 发送问题，节省时间
- 🎨 **现代 UI** - 深色主题，响应式设计
- 📊 **智能汇总** - 自动分析各 AI 回答的共识点、差异点
- 🔒 **本地存储** - API Key 存储在浏览器本地，安全可控
- ⚡ **API 调用** - 稳定可靠，不依赖网页自动化

## 🚀 快速开始

### 1. 安装依赖

```bash
cd ai-aggregator-web
npm install
```

### 2. 配置 API Keys

有两种方式配置 API Keys：

**方式一：通过界面配置（推荐）**

启动后点击右上角设置图标，在弹窗中输入各 AI 的 API Key。

**方式二：通过环境变量**

```bash
cp .env.example .env
```

编辑 `.env` 文件，填入你的 API Keys。

### 3. 启动服务

```bash
npm start
```

访问 http://localhost:3000

## 🔑 获取 API Keys

| AI | 获取地址 | 价格参考 |
|---|---|---|
| OpenAI (ChatGPT) | https://platform.openai.com/api-keys | $0.15/1M tokens (gpt-4o-mini) |
| Anthropic (Claude) | https://console.anthropic.com/settings/keys | $3/1M tokens (claude-3.5-sonnet) |
| Google (Gemini) | https://aistudio.google.com/app/apikey | **免费** (有配额) |
| Perplexity | https://www.perplexity.ai/settings/api | ~$5/1000 requests |

💡 **推荐**：先只配置 Gemini（免费）试用，效果满意再添加其他 AI。

## 📁 项目结构

```
ai-aggregator-web/
├── server.js          # Node.js 后端服务器
├── package.json       # 依赖配置
├── .env.example       # 环境变量示例
├── .env               # 环境变量（需自行创建）
└── public/
    ├── index.html     # 前端页面
    ├── style.css      # 样式
    └── app.js         # 前端逻辑
```

## 🔧 API 端点

| 端点 | 方法 | 说明 |
|---|---|---|
| `/api/ask` | POST | 向单个 AI 提问 |
| `/api/ask-all` | POST | 并行向多个 AI 提问 |
| `/api/summarize` | POST | 生成汇总分析 |

### 示例请求

```bash
# 向 ChatGPT 提问
curl -X POST http://localhost:3000/api/ask \
  -H "Content-Type: application/json" \
  -d '{
    "provider": "openai",
    "prompt": "什么是人工智能？",
    "apiKey": "sk-xxx"
  }'

# 并行向多个 AI 提问
curl -X POST http://localhost:3000/api/ask-all \
  -H "Content-Type: application/json" \
  -d '{
    "prompt": "什么是人工智能？",
    "providers": ["openai", "anthropic", "gemini"],
    "apiKeys": {
      "openai": "sk-xxx",
      "anthropic": "sk-ant-xxx",
      "gemini": "AIza-xxx"
    }
  }'
```

## 🎯 使用流程

1. 打开 http://localhost:3000
2. 点击设置图标，配置至少一个 AI 的 API Key
3. 选择要使用的 AI（可多选）
4. 输入问题，点击发送
5. 等待所有 AI 回答完成
6. 查看自动生成的汇总分析
7. 可复制全部结果

## 🛠 开发

```bash
# 开发模式（自动重启）
npm run dev

# 或使用 nodemon
npx nodemon server.js
```

## 📝 注意事项

1. API Key 通过网页配置时存储在浏览器 localStorage 中
2. 汇总功能需要至少 2 个 AI 成功返回结果
3. 各 AI 的 API 调用可能产生费用，请注意用量
4. Gemini API 有免费配额，推荐用于汇总

## 📄 License

MIT



# AI Aggregator Chrome Extension

一个 Chrome 扩展，同时向 Claude、ChatGPT、Perplexity 发送问题，收集回答后让 Gemini 生成汇总，最后存入 Notion。

## 功能特性

- 同时向 4 个 AI（Claude、ChatGPT、Gemini、Perplexity）发送问题
- Claude、ChatGPT、Perplexity 并行执行
- 三者完成后，由 Gemini 生成结构化汇总（共识点、差异点、各自补充）
- 深色主题 UI
- 一键保存到 Notion Database

## 1. Chrome 扩展加载步骤

### 下载扩展

将 `ai-aggregator-extension` 文件夹下载或克隆到本地。

### 加载到 Chrome

1. 打开 Chrome 浏览器
2. 地址栏输入 `chrome://extensions/` 并回车
3. 打开右上角的 **"开发者模式"** 开关
4. 点击左上角 **"加载已解压的扩展程序"**
5. 选择 `ai-aggregator-extension` 文件夹
6. 扩展图标会出现在工具栏

### 准备 AI 网站

使用前，需要在浏览器中登录以下网站并保持标签页打开：

| AI | 网址 |
|---|---|
| Claude | https://claude.ai |
| ChatGPT | https://chatgpt.com |
| Gemini | https://gemini.google.com |
| Perplexity | https://www.perplexity.ai |

## 2. Notion Database 创建和 API 配置

### 创建 Notion Integration

1. 访问 https://www.notion.so/my-integrations
2. 点击 **"+ New integration"**
3. 填写名称（如 "AI Aggregator"）
4. 选择关联的 Workspace
5. 点击 **"Submit"**
6. 复制 **Internal Integration Token**（以 `secret_` 开头）

### 创建 Database

在 Notion 中创建新的 Database，包含以下字段：

| 字段名 | 类型 |
|---|---|
| Question | Title（标题） |
| Claude_Answer | Text（文本） |
| ChatGPT_Answer | Text（文本） |
| Gemini_Answer | Text（文本） |
| Perplexity_Answer | Text（文本） |
| Summary | Text（文本） |
| Created_Time | Created time（创建时间） |

### 获取 Database ID

1. 在 Notion 中打开刚创建的 Database
2. 点击右上角 **"Share"** → **"Copy link"**
3. 链接格式：`https://www.notion.so/workspace/DATABASE_ID?v=xxx`
4. 复制 `DATABASE_ID` 部分（32位字符，不含连字符）

### 授权 Integration 访问 Database

1. 打开 Database 页面
2. 点击右上角 **"..."** → **"Add connections"**
3. 搜索并选择你创建的 Integration
4. 点击 **"Confirm"**

### 在扩展中配置

1. 点击扩展图标打开 Popup
2. 点击右上角齿轮图标展开设置
3. 填入 **API Key** 和 **Database ID**
4. 点击 **"保存设置"**

## 3. 更新 DOM 选择器

各 AI 网站可能会更新 UI，导致选择器失效。以下是如何找到新选择器的方法。

### 打开开发者工具

1. 在对应 AI 网站页面按 `F12` 或 `Cmd+Option+I` (Mac)
2. 切换到 **"Elements"** 标签页

### 找到输入框选择器

1. 点击开发者工具左上角的选择元素工具（箭头图标）
2. 点击页面上的输入框
3. 在 Elements 面板中查看高亮的元素
4. 右键元素 → **"Copy"** → **"Copy selector"**

### 找到发送按钮选择器

同样方法，点击发送按钮，复制其选择器。

### 找到回答区域选择器

1. 发送一个测试问题
2. 等待回答出现
3. 用选择工具点击回答文本区域
4. 复制选择器

### 更新选择器

打开对应的 content script 文件，更新 `SELECTORS` 常量：

```javascript
// content-scripts/claude.js
const SELECTORS = {
  inputBox: '新的输入框选择器',
  sendButton: '新的发送按钮选择器',
  responseArea: '新的回答区域选择器',
  // ...
};
```

### 测试技巧

- 在 Console 中测试选择器：`document.querySelector('你的选择器')`
- 如果返回元素则说明选择器正确
- 如果返回 `null` 则需要调整

## 文件结构

```
ai-aggregator-extension/
├── manifest.json              # 扩展配置
├── background.js              # Service Worker（消息调度）
├── popup/
│   ├── popup.html             # 弹窗 UI
│   ├── popup.js               # 弹窗逻辑
│   └── styles.css             # 样式
├── content-scripts/
│   ├── claude.js              # Claude 页面操作
│   ├── chatgpt.js             # ChatGPT 页面操作
│   ├── gemini.js              # Gemini 页面操作
│   └── perplexity.js          # Perplexity 页面操作
├── utils/
│   └── notion.js              # Notion API 封装
├── icons/
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
└── README.md
```

## 使用流程

1. 打开 Claude、ChatGPT、Gemini、Perplexity 网站并登录
2. 点击扩展图标
3. 输入问题
4. 勾选要询问的 AI（Gemini 必选，用于汇总）
5. 点击 **"发送问题"**
6. 等待所有 AI 回答完成
7. Gemini 自动生成汇总
8. 点击 **"存入 Notion"** 保存

## 调试

### 查看日志

- **Popup 日志**：右键扩展图标 → 检查弹出内容
- **Background 日志**：`chrome://extensions/` → 点击扩展的 "Service Worker"
- **Content Script 日志**：在对应 AI 网站的 DevTools Console

### 日志格式

所有日志都带有标识前缀：

```
[Popup] 初始化...
[Background] 收到消息: SEND_QUESTION
[Claude] 开始输入...
[ChatGPT] 等待流式输出完成...
[Gemini] 获取到回答，长度: 1234
[Perplexity] 正在生成中...
```

## 常见问题

### "找不到 XXX 标签页"

确保对应网站的标签页已打开并保持登录状态。

### 发送后没有反应

1. 检查 Console 是否有错误
2. 可能是选择器失效，需要更新

### Notion 保存失败

1. 检查 API Key 是否正确
2. 检查 Database ID 是否正确
3. 确认 Integration 已被授权访问该 Database

## 技术栈

- Chrome Extension Manifest V3
- Tailwind CSS (CDN)
- Notion API
- Vanilla JavaScript (async/await)

## License

MIT

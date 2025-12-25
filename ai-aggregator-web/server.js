/**
 * AI Aggregator - Node.js 后端服务器
 * 负责：代理调用各 AI 的 API，避免 CORS 问题
 */

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// 中间件
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// ========== API 配置 ==========
const API_CONFIGS = {
  openai: {
    url: 'https://api.openai.com/v1/chat/completions',
    model: 'gpt-4o-mini',
    getHeaders: (apiKey) => ({
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    }),
    buildBody: (prompt, model, files) => {
      const content = buildMultimodalContent(prompt, files, 'openai');
      return {
        model: model || 'gpt-4o-mini',
        messages: [{ role: 'user', content }],
        max_tokens: 4096
      };
    },
    extractResponse: (data) => data.choices?.[0]?.message?.content
  },

  anthropic: {
    url: 'https://api.anthropic.com/v1/messages',
    model: 'claude-sonnet-4-20250514',
    getHeaders: (apiKey) => ({
      'x-api-key': apiKey,
      'Content-Type': 'application/json',
      'anthropic-version': '2023-06-01'
    }),
    buildBody: (prompt, model, files) => {
      const content = buildMultimodalContent(prompt, files, 'anthropic');
      return {
        model: model || 'claude-sonnet-4-20250514',
        max_tokens: 4096,
        messages: [{ role: 'user', content }]
      };
    },
    extractResponse: (data) => data.content?.[0]?.text
  },

  gemini: {
    url: 'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent',
    model: 'gemini-2.0-flash',
    getHeaders: () => ({
      'Content-Type': 'application/json'
    }),
    buildBody: (prompt, model, files) => {
      const parts = buildMultimodalContent(prompt, files, 'gemini');
      return {
        contents: [{ parts }],
        generationConfig: {
          maxOutputTokens: 4096
        }
      };
    },
    extractResponse: (data) => data.candidates?.[0]?.content?.parts?.[0]?.text
  },

  perplexity: {
    url: 'https://api.perplexity.ai/chat/completions',
    model: 'sonar',
    getHeaders: (apiKey) => ({
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    }),
    buildBody: (prompt, model, files) => {
      // Perplexity 不支持图片，只发送文本
      return {
        model: model || 'sonar',
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 4096
      };
    },
    extractResponse: (data) => data.choices?.[0]?.message?.content
  }
};

// ========== 构建多模态内容 ==========
function buildMultimodalContent(prompt, files, provider) {
  if (!files || files.length === 0) {
    // 没有文件，返回纯文本
    if (provider === 'gemini') {
      return [{ text: prompt }];
    }
    return prompt;
  }

  // 有文件，构建多模态内容
  if (provider === 'openai') {
    const content = [];
    // 先添加图片
    files.forEach(file => {
      if (file.type.startsWith('image/')) {
        content.push({
          type: 'image_url',
          image_url: { url: file.data }
        });
      }
    });
    // 添加文本（包含非图片文件内容）
    let textContent = prompt;
    files.forEach(file => {
      if (!file.type.startsWith('image/') && file.textContent) {
        textContent += `\n\n[文件: ${file.name}]\n${file.textContent}`;
      }
    });
    content.push({ type: 'text', text: textContent });
    return content;
  }

  if (provider === 'anthropic') {
    const content = [];
    // 先添加图片
    files.forEach(file => {
      if (file.type.startsWith('image/')) {
        const base64Data = file.data.split(',')[1];
        const mediaType = file.type;
        content.push({
          type: 'image',
          source: {
            type: 'base64',
            media_type: mediaType,
            data: base64Data
          }
        });
      }
    });
    // 添加文本
    let textContent = prompt;
    files.forEach(file => {
      if (!file.type.startsWith('image/') && file.textContent) {
        textContent += `\n\n[文件: ${file.name}]\n${file.textContent}`;
      }
    });
    content.push({ type: 'text', text: textContent });
    return content;
  }

  if (provider === 'gemini') {
    const parts = [];
    // 先添加图片
    files.forEach(file => {
      if (file.type.startsWith('image/')) {
        const base64Data = file.data.split(',')[1];
        parts.push({
          inline_data: {
            mime_type: file.type,
            data: base64Data
          }
        });
      }
    });
    // 添加文本
    let textContent = prompt;
    files.forEach(file => {
      if (!file.type.startsWith('image/') && file.textContent) {
        textContent += `\n\n[文件: ${file.name}]\n${file.textContent}`;
      }
    });
    parts.push({ text: textContent });
    return parts;
  }

  return prompt;
}

// ========== AI 调用端点 ==========
app.post('/api/ask', async (req, res) => {
  const { provider, prompt, apiKey, model, files } = req.body;
  
  if (!provider || !prompt) {
    return res.status(400).json({ error: '缺少 provider 或 prompt' });
  }
  
  // 使用请求中的 apiKey 或环境变量
  const key = apiKey || process.env[`${provider.toUpperCase()}_API_KEY`];
  
  if (!key && provider !== 'gemini') {
    return res.status(400).json({ error: `缺少 ${provider} 的 API Key` });
  }
  
  const config = API_CONFIGS[provider];
  if (!config) {
    return res.status(400).json({ error: `不支持的 provider: ${provider}` });
  }
  
  try {
    let url = config.url;
    const headers = config.getHeaders(key);
    const body = config.buildBody(prompt, model || config.model, files);

    // Gemini 需要特殊处理 URL
    if (provider === 'gemini') {
      const geminiModel = model || config.model;
      url = config.url.replace('{model}', geminiModel) + `?key=${key}`;
    }
    
    console.log(`[${provider}] 发送请求...`);
    
    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body)
    });
    
    if (!response.ok) {
      const errorText = await response.text();
      console.error(`[${provider}] API 错误:`, errorText);
      return res.status(response.status).json({ 
        error: `${provider} API 错误: ${response.status}`,
        details: errorText
      });
    }
    
    const data = await response.json();
    const answer = config.extractResponse(data);
    
    if (!answer) {
      console.error(`[${provider}] 无法提取回答:`, data);
      return res.status(500).json({ error: '无法提取 AI 回答' });
    }
    
    console.log(`[${provider}] 成功，回答长度: ${answer.length}`);
    res.json({ answer });
    
  } catch (error) {
    console.error(`[${provider}] 请求失败:`, error);
    res.status(500).json({ error: error.message });
  }
});

// ========== 并行请求多个 AI ==========
app.post('/api/ask-all', async (req, res) => {
  const { prompt, providers, apiKeys, models, files } = req.body;

  if (!prompt || !providers || providers.length === 0) {
    return res.status(400).json({ error: '缺少 prompt 或 providers' });
  }

  console.log(`[ask-all] 并行请求 ${providers.length} 个 AI...${files?.length ? ` (含 ${files.length} 个文件)` : ''}`);

  const results = {};
  const tasks = providers.map(async (provider) => {
    const key = apiKeys?.[provider] || process.env[`${provider.toUpperCase()}_API_KEY`];
    const model = models?.[provider];

    try {
      const config = API_CONFIGS[provider];
      if (!config) {
        results[provider] = { error: `不支持的 provider: ${provider}` };
        return;
      }

      if (!key) {
        results[provider] = { error: `缺少 ${provider} 的 API Key` };
        return;
      }

      let url = config.url;
      const headers = config.getHeaders(key);
      const body = config.buildBody(prompt, model || config.model, files);

      if (provider === 'gemini') {
        const geminiModel = model || config.model;
        url = config.url.replace('{model}', geminiModel) + `?key=${key}`;
      }
      
      console.log(`[${provider}] 发送请求...`);
      
      const response = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(body)
      });
      
      if (!response.ok) {
        const errorText = await response.text();
        console.error(`[${provider}] API 错误:`, errorText);
        results[provider] = { error: `API 错误: ${response.status}` };
        return;
      }
      
      const data = await response.json();
      const answer = config.extractResponse(data);
      
      if (!answer) {
        results[provider] = { error: '无法提取回答' };
        return;
      }
      
      console.log(`[${provider}] 成功`);
      results[provider] = { answer };
      
    } catch (error) {
      console.error(`[${provider}] 错误:`, error);
      results[provider] = { error: error.message };
    }
  });
  
  await Promise.all(tasks);
  
  console.log(`[ask-all] 完成，成功: ${Object.values(results).filter(r => r.answer).length}/${providers.length}`);
  res.json({ results });
});

// ========== 生成汇总 ==========
app.post('/api/summarize', async (req, res) => {
  const { question, answers, apiKey, provider = 'gemini', model } = req.body;
  
  if (!question || !answers) {
    return res.status(400).json({ error: '缺少 question 或 answers' });
  }
  
  const key = apiKey || process.env[`${provider.toUpperCase()}_API_KEY`];
  if (!key) {
    return res.status(400).json({ error: `缺少 ${provider} 的 API Key 用于生成汇总` });
  }
  
  // 构建汇总 prompt
  const summaryPrompt = buildSummaryPrompt(question, answers);
  
  try {
    const config = API_CONFIGS[provider];
    let url = config.url;
    const headers = config.getHeaders(key);
    const body = config.buildBody(summaryPrompt, model || config.model);
    
    if (provider === 'gemini') {
      const geminiModel = model || config.model;
      url = config.url.replace('{model}', geminiModel) + `?key=${key}`;
    }
    
    console.log(`[summarize] 使用 ${provider} 生成汇总...`);
    
    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body)
    });
    
    if (!response.ok) {
      const errorText = await response.text();
      console.error(`[summarize] API 错误:`, errorText);
      return res.status(response.status).json({ error: `汇总生成失败: ${response.status}` });
    }
    
    const data = await response.json();
    const summary = config.extractResponse(data);
    
    if (!summary) {
      return res.status(500).json({ error: '无法提取汇总内容' });
    }
    
    console.log(`[summarize] 成功`);
    res.json({ summary });
    
  } catch (error) {
    console.error(`[summarize] 错误:`, error);
    res.status(500).json({ error: error.message });
  }
});

// ========== 构建汇总 Prompt ==========
function buildSummaryPrompt(question, answers) {
  const aiNames = {
    openai: 'ChatGPT',
    anthropic: 'Claude',
    gemini: 'Gemini',
    perplexity: 'Perplexity'
  };
  
  let prompt = `我问了一个问题，得到了以下 AI 的回答。请帮我做一个简洁的汇总分析：

## 我的问题
${question}

`;

  Object.entries(answers).forEach(([provider, result]) => {
    if (result && result.answer && !result.error) {
      prompt += `## ${aiNames[provider] || provider} 的回答
${result.answer}

`;
    }
  });

  prompt += `---

请按以下格式汇总，不要加入你自己的判断或评价，只做客观整理：

### 共识点
（多个 AI 回答中一致或相似的观点）

### 差异点
（各 AI 回答中不同或矛盾的地方，标明是谁说了什么）

### 各自独特的补充
（某个 AI 提到但其他 AI 没提到的有价值信息）

### 综合结论
（基于以上分析，给出一个综合性的结论）

请保持简洁，使用中文回答。`;

  return prompt;
}

// ========== 首页 ==========
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ========== 启动服务器 ==========
app.listen(PORT, () => {
  console.log(`
╔══════════════════════════════════════════════╗
║         AI Aggregator 已启动！               ║
╠══════════════════════════════════════════════╣
║  🌐 访问地址: http://localhost:${PORT}            ║
║  📝 API 端点: /api/ask, /api/ask-all         ║
╚══════════════════════════════════════════════╝
  `);
});



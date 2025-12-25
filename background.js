/**
 * AI Aggregator - Background Service Worker
 * 负责：协调各个 content script、存储结果、调用 Notion API
 *
 * 流程：
 * 1. 收到问题后，并行发送给选中的 AI（Claude、ChatGPT、Gemini、Perplexity）
 * 2. 所有 AI 完成后，由 Gemini 生成汇总（或任意一个可用的 AI）
 * 3. 汇总完成后，可存入 Notion
 */

// ========== 点击扩展图标打开 Dashboard ==========
chrome.action.onClicked.addListener(() => {
  chrome.tabs.create({
    url: chrome.runtime.getURL('dashboard/dashboard.html')
  });
});

// ========== AI 配置 ==========
const AI_CONFIG = {
  claude: {
    urlPattern: 'https://claude.ai/*',
    scriptPath: 'content-scripts/claude.js'
  },
  chatgpt: {
    urlPattern: 'https://chatgpt.com/*',
    scriptPath: 'content-scripts/chatgpt.js'
  },
  gemini: {
    urlPattern: 'https://gemini.google.com/*',
    scriptPath: 'content-scripts/gemini.js'
  },
  perplexity: {
    urlPattern: 'https://www.perplexity.ai/*',
    scriptPath: 'content-scripts/perplexity.js'
  }
};

// ========== 结果存储 ==========
let results = {
  claude: null,
  chatgpt: null,
  gemini: null,
  perplexity: null,
  summary: null
};

// ========== 消息处理 ==========
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  console.log('[Background] 收到消息:', message.type);

  switch (message.type) {
    case 'SEND_QUESTION':
      handleSendQuestion(message, sendResponse);
      return true;

    case 'GET_RESULTS':
      sendResponse(results);
      return false;

    case 'AI_RESPONSE':
      handleAIResponse(message, sender);
      sendResponse({ success: true });
      return false;

    case 'SUMMARY_RESPONSE':
      console.log('[Background] 收到汇总响应');
      if (message.error) {
        results.summary = { error: message.error };
      } else {
        results.summary = { answer: message.answer };
      }
      sendResponse({ success: true });
      return false;

    case 'GENERATE_SUMMARY':
      handleGenerateSummary(message, sendResponse);
      return true;

    case 'SAVE_TO_NOTION':
      handleSaveToNotion(message, sendResponse);
      return true;

    default:
      sendResponse({ error: '未知消息类型' });
      return false;
  }
});

// ========== 发送问题到各 AI ==========
async function handleSendQuestion(message, sendResponse) {
  const { question, selectedAIs } = message;

  // 重置结果
  results = {
    claude: null,
    chatgpt: null,
    gemini: null,
    perplexity: null,
    summary: null
  };

  console.log('[Background] 开始发送问题到:', selectedAIs);

  // 立即返回响应
  sendResponse({ success: true, message: '问题已发送' });

  // 并行发送到各 AI
  const tasks = [];

  selectedAIs.forEach(ai => {
    if (AI_CONFIG[ai]) {
      tasks.push(sendToAI(ai, question, AI_CONFIG[ai].urlPattern, AI_CONFIG[ai].scriptPath));
    }
  });

  // 等待所有任务
  try {
    await Promise.allSettled(tasks);
    console.log('[Background] 所有初始任务完成');
  } catch (error) {
    console.error('[Background] 任务执行错误:', error);
  }
}

// ========== 通用发送函数 ==========
async function sendToAI(aiName, question, urlPattern, scriptPath) {
  console.log(`[Background] 查找 ${aiName} 标签页...`);

  try {
    const tabs = await chrome.tabs.query({ url: urlPattern });

    if (tabs.length === 0) {
      console.error(`[Background] 未找到 ${aiName} 标签页`);
      results[aiName] = { error: `未找到 ${aiName} 标签页，请先打开对应网站并登录` };
      return;
    }

    const tab = tabs[0];
    console.log(`[Background] 找到 ${aiName} 标签页:`, tab.id, tab.url);

    // 注入 content script
    try {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: [scriptPath]
      });
      console.log(`[Background] ${aiName} script 注入成功`);
    } catch (e) {
      console.log(`[Background] ${aiName} script 注入结果:`, e.message);
    }

    // 等待 content script 加载
    await sleep(500);

    // 发送消息到 content script，带重试
    let retries = 3;
    let lastError = null;

    while (retries > 0) {
      try {
        const response = await chrome.tabs.sendMessage(tab.id, {
          type: 'SEND_PROMPT',
          prompt: question
        });
        console.log(`[Background] 已向 ${aiName} 发送问题, 响应:`, response);
        return;
      } catch (error) {
        lastError = error;
        console.log(`[Background] 向 ${aiName} 发送消息失败，重试... (${retries})`, error.message);
        retries--;
        await sleep(1000);
      }
    }

    console.error(`[Background] 发送到 ${aiName} 最终失败:`, lastError);
    results[aiName] = { error: `无法连接到 ${aiName} 页面，请刷新页面后重试` };

  } catch (error) {
    console.error(`[Background] 发送到 ${aiName} 失败:`, error);
    results[aiName] = { error: error.message };
  }
}

// ========== 处理 AI 响应 ==========
function handleAIResponse(message, sender) {
  const { ai, answer, error } = message;
  console.log(`[Background] 收到 ${ai} 响应:`, error ? `错误: ${error}` : `长度: ${answer?.length}`);

  if (error) {
    results[ai] = { error };
  } else {
    results[ai] = { answer };
  }
}

// ========== 生成汇总 ==========
async function handleGenerateSummary(message, sendResponse) {
  const { question, answers } = message;
  console.log('[Background] 开始生成汇总...');

  // 构造汇总 prompt
  const summaryPrompt = buildSummaryPrompt(question, answers);

  try {
    // 优先使用 Gemini 生成汇总
    const tabs = await chrome.tabs.query({ url: 'https://gemini.google.com/*' });

    if (tabs.length === 0) {
      // 如果没有 Gemini，尝试用其他 AI
      const fallbackResult = await tryFallbackSummary(summaryPrompt);
      if (fallbackResult) {
        sendResponse({ success: true });
        return;
      }
      
      results.summary = { error: '未找到可用于生成汇总的 AI 标签页（需要 Gemini）' };
      sendResponse({ error: '未找到可用于生成汇总的 AI 标签页' });
      return;
    }

    const tab = tabs[0];
    console.log('[Background] 找到 Gemini 标签页:', tab.id);

    // 注入 content script
    try {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ['content-scripts/gemini.js']
      });
    } catch (e) {
      console.log('[Background] Gemini script 注入结果:', e.message);
    }

    await sleep(500);

    // 发送汇总请求
    let retries = 3;
    while (retries > 0) {
      try {
        await chrome.tabs.sendMessage(tab.id, {
          type: 'SEND_PROMPT',
          prompt: summaryPrompt,
          isSummary: true
        });
        console.log('[Background] 已向 Gemini 发送汇总请求');
        sendResponse({ success: true });
        return;
      } catch (error) {
        console.log('[Background] 向 Gemini 发送消息失败，重试...', error.message);
        retries--;
        await sleep(1000);
      }
    }

    results.summary = { error: '无法连接到 Gemini 页面' };
    sendResponse({ error: '无法连接到 Gemini 页面' });

  } catch (error) {
    console.error('[Background] 生成汇总失败:', error);
    results.summary = { error: error.message };
    sendResponse({ error: error.message });
  }
}

// ========== 备用汇总方案 ==========
async function tryFallbackSummary(summaryPrompt) {
  // 可以扩展其他 AI 作为备用汇总
  // 目前只支持 Gemini
  return false;
}

// ========== 构造汇总 Prompt ==========
function buildSummaryPrompt(question, answers) {
  const aiNames = {
    claude: 'Claude',
    chatgpt: 'ChatGPT',
    gemini: 'Gemini',
    perplexity: 'Perplexity'
  };
  
  let prompt = `我问了一个问题，得到了以下 AI 的回答。请帮我做一个简洁的汇总分析：

## 我的问题
${question}

`;

  // 添加所有有效的回答
  Object.keys(answers).forEach(ai => {
    if (answers[ai] && !answers[ai].error && answers[ai].answer) {
      prompt += `## ${aiNames[ai] || ai} 的回答
${answers[ai].answer}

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

请保持简洁，使用中文回答。`;

  return prompt;
}

// ========== 保存到 Notion ==========
async function handleSaveToNotion(message, sendResponse) {
  const { data, notionApiKey, notionDbId } = message;
  console.log('[Background] 保存到 Notion...');

  try {
    const response = await fetch('https://api.notion.com/v1/pages', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${notionApiKey}`,
        'Content-Type': 'application/json',
        'Notion-Version': '2022-06-28'
      },
      body: JSON.stringify({
        parent: { database_id: notionDbId },
        properties: {
          Question: {
            title: [
              {
                text: {
                  content: data.question.substring(0, 2000)
                }
              }
            ]
          },
          Claude_Answer: {
            rich_text: [
              {
                text: {
                  content: (data.claude?.answer || data.claude?.error || 'N/A').substring(0, 2000)
                }
              }
            ]
          },
          ChatGPT_Answer: {
            rich_text: [
              {
                text: {
                  content: (data.chatgpt?.answer || data.chatgpt?.error || 'N/A').substring(0, 2000)
                }
              }
            ]
          },
          Gemini_Answer: {
            rich_text: [
              {
                text: {
                  content: (data.gemini?.answer || data.gemini?.error || 'N/A').substring(0, 2000)
                }
              }
            ]
          },
          Perplexity_Answer: {
            rich_text: [
              {
                text: {
                  content: (data.perplexity?.answer || data.perplexity?.error || 'N/A').substring(0, 2000)
                }
              }
            ]
          },
          Summary: {
            rich_text: [
              {
                text: {
                  content: (data.summary?.answer || data.summary?.error || 'N/A').substring(0, 2000)
                }
              }
            ]
          }
        }
      })
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error('[Background] Notion API 错误:', errorData);
      sendResponse({ error: errorData.message || 'Notion API 错误' });
      return;
    }

    const result = await response.json();
    console.log('[Background] 成功保存到 Notion:', result.id);
    sendResponse({ success: true, pageId: result.id });

  } catch (error) {
    console.error('[Background] 保存到 Notion 失败:', error);
    sendResponse({ error: error.message });
  }
}

// ========== 辅助函数 ==========
function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

console.log('[Background] AI Aggregator Service Worker 已启动');

/**
 * AI Aggregator - Gemini Content Script
 * 负责：操作 https://gemini.google.com 页面
 * 主要用于生成汇总
 */

// ====== DOM 选择器 ======
// 如果网站改版导致失效，更新这里
const SELECTORS = {
  // 输入框 - Gemini 使用 rich-textarea
  inputBox: '.ql-editor[contenteditable="true"]',

  // 备用输入框
  inputBoxAlt: 'rich-textarea .ql-editor',

  // 第二备用
  inputBoxAlt2: 'div[contenteditable="true"][aria-label*="Enter"]',

  // 第三备用 - textarea
  inputBoxAlt3: 'textarea[aria-label*="Enter"]',

  // 发送按钮
  sendButton: 'button[aria-label*="Send"]',

  // 备用发送按钮
  sendButtonAlt: 'button.send-button',

  // 第二备用
  sendButtonAlt2: 'button[data-test-id="send-button"]',

  // 停止生成按钮（用于判断是否完成）
  stopButton: 'button[aria-label*="Stop"]',

  // 回答区域 - model response
  responseArea: '.model-response-text',

  // 备用回答区域
  responseAreaAlt: 'message-content',

  // 第二备用
  responseAreaAlt2: '.response-content',

  // Markdown 内容
  markdownContent: '.markdown-main-panel'
};

// 防止重复注入
if (window.aiAggregatorGeminiInjected) {
  console.log('[Gemini] 已注入，跳过');
} else {
  window.aiAggregatorGeminiInjected = true;
  console.log('[Gemini] Content script 已加载');

  let isProcessing = false;
  let isSummaryRequest = false;
  let pendingRequest = null; // 用于排队等待的请求

  // 监听消息
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    console.log('[Gemini] 收到消息:', message.type);

    if (message.type === 'SEND_PROMPT') {
      if (isProcessing) {
        // 如果正在处理，将请求加入队列
        console.log('[Gemini] 正在处理中，请求已加入队列');
        pendingRequest = {
          prompt: message.prompt,
          isSummary: message.isSummary || false
        };
        sendResponse({ success: true, queued: true });
        return false;
      }
      isSummaryRequest = message.isSummary || false;
      handleSendPrompt(message.prompt);
      sendResponse({ success: true });
    }
    return false;
  });

  async function handleSendPrompt(prompt) {
    console.log('[Gemini] 开始输入...');
    isProcessing = true;

    try {
      // 1. 找到输入框
      let inputBox = await findInputBox();
      if (!inputBox) {
        throw new Error('找不到输入框');
      }
      console.log('[Gemini] 找到输入框');

      // 2. 填入内容
      inputBox.focus();

      if (inputBox.tagName === 'TEXTAREA') {
        inputBox.value = prompt;
        inputBox.dispatchEvent(new Event('input', { bubbles: true }));
      } else {
        inputBox.innerHTML = '';
        const p = document.createElement('p');
        p.textContent = prompt;
        inputBox.appendChild(p);

        inputBox.dispatchEvent(new InputEvent('input', {
          bubbles: true,
          cancelable: true,
          inputType: 'insertText',
          data: prompt
        }));

        // Quill editor 可能需要额外触发
        inputBox.dispatchEvent(new KeyboardEvent('keyup', {
          key: 'a',
          bubbles: true
        }));
      }

      console.log('[Gemini] 已填入问题');
      await sleep(500);

      // 3. 点击发送
      console.log('[Gemini] 正在点击发送...');
      let sendButton = await findSendButton();

      if (sendButton) {
        sendButton.click();
      } else {
        // 尝试 Enter 发送
        inputBox.dispatchEvent(new KeyboardEvent('keydown', {
          key: 'Enter',
          code: 'Enter',
          keyCode: 13,
          bubbles: true
        }));
      }

      console.log('[Gemini] 已发送，等待回答...');

      // 4. 等待回答完成
      const answer = await waitForResponse();
      console.log('[Gemini] 获取到回答，长度:', answer.length);

      // 5. 发回 background
      const messageType = isSummaryRequest ? 'SUMMARY_RESPONSE' : 'AI_RESPONSE';
      chrome.runtime.sendMessage({
        type: messageType,
        ai: 'gemini',
        answer: answer
      });

    } catch (error) {
      console.error('[Gemini] 错误:', error);
      const messageType = isSummaryRequest ? 'SUMMARY_RESPONSE' : 'AI_RESPONSE';
      chrome.runtime.sendMessage({
        type: messageType,
        ai: 'gemini',
        error: error.message
      });
    } finally {
      isProcessing = false;
      isSummaryRequest = false;
      
      // 处理排队的请求
      if (pendingRequest) {
        console.log('[Gemini] 处理排队的请求');
        const request = pendingRequest;
        pendingRequest = null;
        
        // 延迟一下再处理，避免太快
        setTimeout(() => {
          isSummaryRequest = request.isSummary;
          handleSendPrompt(request.prompt);
        }, 1000);
      }
    }
  }

  async function findInputBox() {
    const selectors = [
      SELECTORS.inputBox,
      SELECTORS.inputBoxAlt,
      SELECTORS.inputBoxAlt2,
      SELECTORS.inputBoxAlt3
    ];

    for (const selector of selectors) {
      const el = document.querySelector(selector);
      if (el) return el;
    }

    // 等待后重试
    await sleep(1000);

    for (const selector of selectors) {
      const el = document.querySelector(selector);
      if (el) return el;
    }

    return null;
  }

  async function findSendButton() {
    const selectors = [
      SELECTORS.sendButton,
      SELECTORS.sendButtonAlt,
      SELECTORS.sendButtonAlt2
    ];

    for (const selector of selectors) {
      const btn = document.querySelector(selector);
      if (btn && !btn.disabled) return btn;
    }

    // 通过遍历找
    const buttons = document.querySelectorAll('button');
    for (const btn of buttons) {
      const label = btn.getAttribute('aria-label') || '';
      const text = btn.textContent || '';
      if (label.toLowerCase().includes('send') || text.toLowerCase().includes('send')) {
        return btn;
      }
    }

    return null;
  }

  async function waitForResponse(timeout = 120000) {
    console.log('[Gemini] 等待流式输出完成...');
    const startTime = Date.now();

    // 等待开始生成
    await sleep(2000);

    let lastContent = '';
    let stableCount = 0;

    while (Date.now() - startTime < timeout) {
      // 检查停止按钮
      const stopButton = document.querySelector(SELECTORS.stopButton);
      if (stopButton && !stopButton.disabled) {
        console.log('[Gemini] 正在生成中...');
        lastContent = '';
        stableCount = 0;
        await sleep(1000);
        continue;
      }

      // 提取当前内容
      const currentContent = extractLastAnswer();

      if (currentContent && currentContent.length > 0) {
        if (currentContent === lastContent) {
          stableCount++;
          if (stableCount >= 2) {
            console.log('[Gemini] 内容稳定，完成');
            return currentContent;
          }
        } else {
          lastContent = currentContent;
          stableCount = 0;
        }
      }

      await sleep(1000);
    }

    const finalContent = extractLastAnswer();
    if (finalContent) {
      return finalContent;
    }
    throw new Error('等待回答超时');
  }

  function extractLastAnswer() {
    // 尝试多种选择器
    const selectors = [
      SELECTORS.responseArea,
      SELECTORS.responseAreaAlt,
      SELECTORS.responseAreaAlt2,
      SELECTORS.markdownContent
    ];

    for (const selector of selectors) {
      const elements = document.querySelectorAll(selector);
      if (elements.length > 0) {
        const lastEl = elements[elements.length - 1];
        const text = lastEl.innerText || lastEl.textContent;
        if (text && text.trim().length > 0) {
          return text.trim();
        }
      }
    }

    // 通用方法
    const containers = document.querySelectorAll('[class*="response"], [class*="message"]');
    for (let i = containers.length - 1; i >= 0; i--) {
      const container = containers[i];
      const text = container.innerText || container.textContent;
      if (text && text.trim().length > 50) {
        return text.trim();
      }
    }

    return null;
  }

  function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  console.log('[Gemini] 初始化完成');
}

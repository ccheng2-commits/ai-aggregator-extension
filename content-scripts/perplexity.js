/**
 * AI Aggregator - Perplexity Content Script
 * 负责：操作 https://www.perplexity.ai 页面
 */

// ====== DOM 选择器 ======
// 如果网站改版导致失效，更新这里
const SELECTORS = {
  // 输入框 - Perplexity 使用 textarea
  inputBox: 'textarea[placeholder*="Ask"]',

  // 备用输入框
  inputBoxAlt: 'textarea[data-testid="search-input"]',

  // 第二备用
  inputBoxAlt2: 'textarea.overflow-auto',

  // 第三备用 - 通用 textarea
  inputBoxAlt3: 'main textarea',

  // 发送按钮
  sendButton: 'button[aria-label="Submit"]',

  // 备用发送按钮
  sendButtonAlt: 'button[type="submit"]',

  // 第二备用 - 包含 svg 的按钮
  sendButtonAlt2: 'button.bg-super',

  // 停止生成按钮（用于判断是否完成）
  stopButton: 'button[aria-label="Stop"]',

  // 回答区域
  responseArea: '.prose',

  // 备用回答区域
  responseAreaAlt: '[data-testid="answer-content"]',

  // 第二备用 - markdown 容器
  responseAreaAlt2: '.markdown-container',

  // 第三备用
  responseAreaAlt3: '.text-base'
};

// 防止重复注入
if (window.aiAggregatorPerplexityInjected) {
  console.log('[Perplexity] 已注入，跳过');
} else {
  window.aiAggregatorPerplexityInjected = true;
  console.log('[Perplexity] Content script 已加载');

  let isProcessing = false;

  // 监听消息
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    console.log('[Perplexity] 收到消息:', message.type);

    if (message.type === 'SEND_PROMPT') {
      if (isProcessing) {
        sendResponse({ error: '正在处理其他请求' });
        return false;
      }
      handleSendPrompt(message.prompt);
      sendResponse({ success: true });
    }
    return false;
  });

  async function handleSendPrompt(prompt) {
    console.log('[Perplexity] 开始输入...');
    isProcessing = true;

    try {
      // 1. 找到输入框
      let inputBox = await findInputBox();
      if (!inputBox) {
        throw new Error('找不到输入框');
      }
      console.log('[Perplexity] 找到输入框');

      // 2. 填入内容
      inputBox.focus();
      inputBox.value = prompt;

      // 触发多种事件确保被识别
      inputBox.dispatchEvent(new Event('input', { bubbles: true }));
      inputBox.dispatchEvent(new Event('change', { bubbles: true }));

      // 模拟 React 的 onChange
      const nativeInputValueSetter = Object.getOwnPropertyDescriptor(
        window.HTMLTextAreaElement.prototype, 'value'
      ).set;
      nativeInputValueSetter.call(inputBox, prompt);
      inputBox.dispatchEvent(new Event('input', { bubbles: true }));

      console.log('[Perplexity] 已填入问题');
      await sleep(500);

      // 3. 点击发送
      console.log('[Perplexity] 正在点击发送...');
      let sendButton = await findSendButton();

      if (sendButton && !sendButton.disabled) {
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

      console.log('[Perplexity] 已发送，等待回答...');

      // 4. 等待回答完成
      const answer = await waitForResponse();
      console.log('[Perplexity] 获取到回答，长度:', answer.length);

      // 5. 发回 background
      chrome.runtime.sendMessage({
        type: 'AI_RESPONSE',
        ai: 'perplexity',
        answer: answer
      });

    } catch (error) {
      console.error('[Perplexity] 错误:', error);
      chrome.runtime.sendMessage({
        type: 'AI_RESPONSE',
        ai: 'perplexity',
        error: error.message
      });
    } finally {
      isProcessing = false;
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

    // 通用查找
    const textareas = document.querySelectorAll('textarea');
    if (textareas.length > 0) {
      return textareas[0];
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

    // 等待后重试
    await sleep(300);

    for (const selector of selectors) {
      const btn = document.querySelector(selector);
      if (btn) return btn;
    }

    // 通过遍历找
    const buttons = document.querySelectorAll('button');
    for (const btn of buttons) {
      const label = btn.getAttribute('aria-label') || '';
      if (label.toLowerCase().includes('submit') || label.toLowerCase().includes('send')) {
        return btn;
      }
    }

    return null;
  }

  async function waitForResponse(timeout = 120000) {
    console.log('[Perplexity] 等待流式输出完成...');
    const startTime = Date.now();

    // 等待开始生成
    await sleep(3000);

    let lastContent = '';
    let stableCount = 0;

    while (Date.now() - startTime < timeout) {
      // 检查停止按钮
      const stopButton = document.querySelector(SELECTORS.stopButton);
      if (stopButton) {
        console.log('[Perplexity] 正在生成中...');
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
          // Perplexity 可能需要更长的稳定时间
          if (stableCount >= 3) {
            console.log('[Perplexity] 内容稳定，完成');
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
      SELECTORS.responseAreaAlt3
    ];

    for (const selector of selectors) {
      const elements = document.querySelectorAll(selector);
      if (elements.length > 0) {
        // Perplexity 可能有多个 prose 元素，取最后一个较长的
        for (let i = elements.length - 1; i >= 0; i--) {
          const el = elements[i];
          const text = el.innerText || el.textContent;
          if (text && text.trim().length > 50) {
            return text.trim();
          }
        }
      }
    }

    // 尝试找主内容区域
    const mainContent = document.querySelector('main');
    if (mainContent) {
      const proseElements = mainContent.querySelectorAll('.prose, [class*="markdown"]');
      for (const el of proseElements) {
        const text = el.innerText || el.textContent;
        if (text && text.trim().length > 50) {
          return text.trim();
        }
      }
    }

    return null;
  }

  function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  console.log('[Perplexity] 初始化完成');
}

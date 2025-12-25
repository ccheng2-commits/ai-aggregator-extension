/**
 * AI Aggregator - ChatGPT Content Script
 * 负责：操作 https://chatgpt.com 页面
 */

// ====== DOM 选择器 ======
// 如果网站改版导致失效，更新这里
const SELECTORS = {
  // 输入框
  inputBox: '#prompt-textarea',

  // 备用输入框 - contenteditable
  inputBoxAlt: 'div[contenteditable="true"][data-id="root"]',

  // 第二备用
  inputBoxAlt2: 'textarea[placeholder*="Message"]',

  // 发送按钮
  sendButton: 'button[data-testid="send-button"]',

  // 备用发送按钮
  sendButtonAlt: 'button[aria-label="Send prompt"]',

  // 停止生成按钮（用于判断是否完成）
  stopButton: 'button[aria-label="Stop generating"]',

  // 备用停止按钮
  stopButtonAlt: 'button[data-testid="stop-button"]',

  // 回答区域 - assistant 消息
  responseArea: '[data-message-author-role="assistant"]',

  // 消息内容
  messageContent: '.markdown.prose',

  // 备用消息内容
  messageContentAlt: '.text-base'
};

// 防止重复注入
if (window.aiAggregatorChatGPTInjected) {
  console.log('[ChatGPT] 已注入，跳过');
} else {
  window.aiAggregatorChatGPTInjected = true;
  console.log('[ChatGPT] Content script 已加载');

  let isProcessing = false;

  // 监听消息
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    console.log('[ChatGPT] 收到消息:', message.type);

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
    console.log('[ChatGPT] 开始输入...');
    isProcessing = true;

    try {
      // 1. 找到输入框
      let inputBox = document.querySelector(SELECTORS.inputBox);
      if (!inputBox) {
        inputBox = document.querySelector(SELECTORS.inputBoxAlt);
      }
      if (!inputBox) {
        inputBox = document.querySelector(SELECTORS.inputBoxAlt2);
      }
      if (!inputBox) {
        throw new Error('找不到输入框');
      }
      console.log('[ChatGPT] 找到输入框');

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
      }

      console.log('[ChatGPT] 已填入问题');
      await sleep(500);

      // 3. 点击发送
      console.log('[ChatGPT] 正在点击发送...');
      let sendButton = document.querySelector(SELECTORS.sendButton);
      if (!sendButton) {
        sendButton = document.querySelector(SELECTORS.sendButtonAlt);
      }

      if (sendButton && !sendButton.disabled) {
        sendButton.click();
      } else {
        // 等待按钮可用
        await sleep(500);
        sendButton = document.querySelector(SELECTORS.sendButton) ||
                     document.querySelector(SELECTORS.sendButtonAlt);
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
      }

      console.log('[ChatGPT] 已发送，等待回答...');

      // 4. 等待回答完成
      const answer = await waitForResponse();
      console.log('[ChatGPT] 获取到回答，长度:', answer.length);

      // 5. 发回 background
      chrome.runtime.sendMessage({
        type: 'AI_RESPONSE',
        ai: 'chatgpt',
        answer: answer
      });

    } catch (error) {
      console.error('[ChatGPT] 错误:', error);
      chrome.runtime.sendMessage({
        type: 'AI_RESPONSE',
        ai: 'chatgpt',
        error: error.message
      });
    } finally {
      isProcessing = false;
    }
  }

  async function waitForResponse(timeout = 120000) {
    console.log('[ChatGPT] 等待流式输出完成...');
    const startTime = Date.now();

    // 记录初始消息数
    const initialCount = document.querySelectorAll(SELECTORS.responseArea).length;

    // 等待开始生成
    await sleep(2000);

    let lastContent = '';
    let stableCount = 0;

    while (Date.now() - startTime < timeout) {
      // 检查停止按钮
      const stopButton = document.querySelector(SELECTORS.stopButton) ||
                         document.querySelector(SELECTORS.stopButtonAlt);
      if (stopButton) {
        console.log('[ChatGPT] 正在生成中...');
        lastContent = '';
        stableCount = 0;
        await sleep(1000);
        continue;
      }

      // 检查是否有新消息
      const messages = document.querySelectorAll(SELECTORS.responseArea);
      if (messages.length > initialCount) {
        const currentContent = extractLastAnswer();

        if (currentContent && currentContent.length > 0) {
          if (currentContent === lastContent) {
            stableCount++;
            if (stableCount >= 2) {
              console.log('[ChatGPT] 内容稳定，完成');
              return currentContent;
            }
          } else {
            lastContent = currentContent;
            stableCount = 0;
          }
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
    const messages = document.querySelectorAll(SELECTORS.responseArea);
    if (messages.length === 0) return null;

    const lastMessage = messages[messages.length - 1];

    let content = lastMessage.querySelector(SELECTORS.messageContent);
    if (!content) {
      content = lastMessage.querySelector(SELECTORS.messageContentAlt);
    }
    if (!content) {
      content = lastMessage;
    }

    const text = content.innerText || content.textContent;
    return text?.trim() || null;
  }

  function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  console.log('[ChatGPT] 初始化完成');
}

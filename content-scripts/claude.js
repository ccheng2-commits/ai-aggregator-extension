/**
 * AI Aggregator - Claude Content Script
 * 负责：操作 https://claude.ai 页面
 */

// ====== DOM 选择器 ======
// 如果网站改版导致失效，更新这里
const SELECTORS = {
  // 输入框 - Claude 使用 ProseMirror 编辑器
  inputBox: 'div.ProseMirror[contenteditable="true"]',

  // 备用输入框
  inputBoxAlt: '[data-placeholder="How can Claude help you today?"]',

  // 发送按钮
  sendButton: 'button[aria-label="Send Message"]',

  // 备用发送按钮
  sendButtonAlt: 'button[type="submit"]',

  // 停止生成按钮（用于判断是否完成）
  stopButton: 'button[aria-label="Stop Response"]',

  // 回答区域 - Claude 的消息容器
  responseArea: '[data-testid="conversation-turn"]',

  // 消息内容
  messageContent: '.font-claude-message',

  // 备用消息内容
  messageContentAlt: '.prose'
};

// 防止重复注入
if (window.aiAggregatorClaudeInjected) {
  console.log('[Claude] 已注入，跳过');
} else {
  window.aiAggregatorClaudeInjected = true;
  console.log('[Claude] Content script 已加载');

  let isProcessing = false;

  // 监听消息
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    console.log('[Claude] 收到消息:', message.type);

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
    console.log('[Claude] 开始输入...');
    isProcessing = true;

    try {
      // 1. 找到输入框
      let inputBox = document.querySelector(SELECTORS.inputBox);
      if (!inputBox) {
        inputBox = document.querySelector(SELECTORS.inputBoxAlt);
      }
      if (!inputBox) {
        throw new Error('找不到输入框');
      }
      console.log('[Claude] 找到输入框');

      // 2. 填入内容
      inputBox.focus();
      inputBox.innerHTML = '';

      const p = document.createElement('p');
      p.textContent = prompt;
      inputBox.appendChild(p);

      // 触发 input 事件
      inputBox.dispatchEvent(new InputEvent('input', {
        bubbles: true,
        cancelable: true,
        inputType: 'insertText',
        data: prompt
      }));

      console.log('[Claude] 已填入问题');
      await sleep(500);

      // 3. 点击发送
      console.log('[Claude] 正在点击发送...');
      let sendButton = document.querySelector(SELECTORS.sendButton);
      if (!sendButton) {
        sendButton = document.querySelector(SELECTORS.sendButtonAlt);
      }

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

      console.log('[Claude] 已发送，等待回答...');

      // 4. 等待回答完成
      const answer = await waitForResponse();
      console.log('[Claude] 获取到回答，长度:', answer.length);

      // 5. 发回 background
      chrome.runtime.sendMessage({
        type: 'AI_RESPONSE',
        ai: 'claude',
        answer: answer
      });

    } catch (error) {
      console.error('[Claude] 错误:', error);
      chrome.runtime.sendMessage({
        type: 'AI_RESPONSE',
        ai: 'claude',
        error: error.message
      });
    } finally {
      isProcessing = false;
    }
  }

  async function waitForResponse(timeout = 120000) {
    console.log('[Claude] 等待流式输出完成...');
    const startTime = Date.now();

    // 等待开始生成
    await sleep(2000);

    let lastContent = '';
    let stableCount = 0;

    while (Date.now() - startTime < timeout) {
      // 检查停止按钮
      const stopButton = document.querySelector(SELECTORS.stopButton);
      if (stopButton) {
        console.log('[Claude] 正在生成中...');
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
          // 内容稳定 2 秒后认为完成
          if (stableCount >= 2) {
            console.log('[Claude] 内容稳定，完成');
            return currentContent;
          }
        } else {
          lastContent = currentContent;
          stableCount = 0;
        }
      }

      await sleep(1000);
    }

    // 超时返回当前内容
    const finalContent = extractLastAnswer();
    if (finalContent) {
      return finalContent;
    }
    throw new Error('等待回答超时');
  }

  function extractLastAnswer() {
    // 找所有对话轮次
    const turns = document.querySelectorAll(SELECTORS.responseArea);
    if (turns.length === 0) return null;

    const lastTurn = turns[turns.length - 1];

    // 在最后一轮中找内容
    let content = lastTurn.querySelector(SELECTORS.messageContent);
    if (!content) {
      content = lastTurn.querySelector(SELECTORS.messageContentAlt);
    }
    if (!content) {
      content = lastTurn;
    }

    const text = content.innerText || content.textContent;
    return text?.trim() || null;
  }

  function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  console.log('[Claude] 初始化完成');
}

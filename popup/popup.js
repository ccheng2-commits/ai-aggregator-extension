/**
 * AI Aggregator - Popup 主逻辑
 * 负责：UI 交互、与 background.js 通信、显示结果
 */

// ========== DOM 元素 ==========
const questionInput = document.getElementById('questionInput');
const sendBtn = document.getElementById('sendBtn');
const statusArea = document.getElementById('statusArea');
const statusText = document.getElementById('statusText');
const resultsArea = document.getElementById('resultsArea');
const resultClaude = document.getElementById('resultClaude');
const resultChatGPT = document.getElementById('resultChatGPT');
const resultGemini = document.getElementById('resultGemini');
const resultClaudeText = document.getElementById('resultClaudeText');
const resultChatGPTText = document.getElementById('resultChatGPTText');
const resultGeminiText = document.getElementById('resultGeminiText');
const copyBtn = document.getElementById('copyBtn');
const errorArea = document.getElementById('errorArea');
const errorText = document.getElementById('errorText');
const successArea = document.getElementById('successArea');
const successText = document.getElementById('successText');
const checkClaude = document.getElementById('checkClaude');
const checkChatGPT = document.getElementById('checkChatGPT');
const checkGemini = document.getElementById('checkGemini');

// ========== 状态存储 ==========
let currentResults = {
  question: '',
  claude: null,
  chatgpt: null,
  gemini: null,
  summary: null
};

// ========== 初始化 ==========
document.addEventListener('DOMContentLoaded', async () => {
  console.log('[Popup] 初始化...');
});

// ========== 事件监听 ==========

// 发送问题
sendBtn.addEventListener('click', async () => {
  const question = questionInput.value.trim();
  if (!question) {
    showError('请输入问题');
    return;
  }

  // 获取选中的 AI（不包括 Gemini，因为 Gemini 用于汇总）
  const selectedAIs = [];
  if (checkClaude.checked) selectedAIs.push('claude');
  if (checkChatGPT.checked) selectedAIs.push('chatgpt');

  // Gemini 必须选中（用于汇总）
  if (!checkGemini.checked) {
    showError('Gemini 必须选中（用于生成汇总）');
    return;
  }

  if (selectedAIs.length === 0) {
    showError('请至少选择一个 AI（Claude/ChatGPT）');
    return;
  }

  console.log('[Popup] 发送问题:', question);
  console.log('[Popup] 选中的 AI:', selectedAIs);

  // 重置状态
  resetUI();
  currentResults = {
    question: question,
    claude: null,
    chatgpt: null,
    gemini: null,
    summary: null
  };

  // 禁用发送按钮
  sendBtn.disabled = true;
  sendBtn.innerHTML = '<div class="spinner"></div><span>发送中...</span>';

  // 显示状态区域
  statusArea.classList.remove('hidden');
  resultsArea.classList.remove('hidden');
  updateStatus('正在查找 AI 标签页并发送问题...');

  // 显示选中的 AI 结果区（带等待状态）
  if (checkClaude.checked) {
    resultClaude.classList.remove('hidden');
    resultClaudeText.textContent = '等待中...';
    document.getElementById('claudeStatus').textContent = '(等待)';
    document.getElementById('claudeStatus').className = 'result-status status-waiting';
  }
  if (checkChatGPT.checked) {
    resultChatGPT.classList.remove('hidden');
    resultChatGPTText.textContent = '等待中...';
    document.getElementById('chatgptStatus').textContent = '(等待)';
    document.getElementById('chatgptStatus').className = 'result-status status-waiting';
  }

  // 发送消息到 background
  try {
    const response = await chrome.runtime.sendMessage({
      type: 'SEND_QUESTION',
      question: question,
      selectedAIs: selectedAIs
    });

    console.log('[Popup] Background 响应:', response);

    if (response && response.error) {
      showError(response.error);
      resetSendButton();
      return;
    }

    updateStatus('问题已发送，等待各 AI 回答...');

    // 开始轮询结果
    pollResults(selectedAIs);

  } catch (error) {
    console.error('[Popup] 发送失败:', error);
    showError('发送失败: ' + error.message);
    resetSendButton();
  }
});

// 复制全部结果
copyBtn.addEventListener('click', async () => {
  const text = formatResultsForCopy();

  try {
    await navigator.clipboard.writeText(text);
    showSuccess('已复制到剪贴板！');
  } catch (error) {
    console.error('[Popup] 复制失败:', error);
    showError('复制失败: ' + error.message);
  }
});

// ========== 格式化结果用于复制 ==========
function formatResultsForCopy() {
  let text = `## 问题\n${currentResults.question}\n\n`;

  if (currentResults.claude) {
    text += `## Claude 回答\n`;
    text += currentResults.claude.error
      ? `错误: ${currentResults.claude.error}\n\n`
      : `${currentResults.claude.answer}\n\n`;
  }

  if (currentResults.chatgpt) {
    text += `## ChatGPT 回答\n`;
    text += currentResults.chatgpt.error
      ? `错误: ${currentResults.chatgpt.error}\n\n`
      : `${currentResults.chatgpt.answer}\n\n`;
  }

  if (currentResults.summary) {
    text += `## Gemini 汇总\n`;
    text += currentResults.summary.error
      ? `错误: ${currentResults.summary.error}\n\n`
      : `${currentResults.summary.answer}\n\n`;
  }

  return text.trim();
}

// ========== 轮询结果 ==========
async function pollResults(selectedAIs) {
  const pollInterval = 1500; // 1.5秒轮询一次
  const maxPolls = 120; // 最多 3 分钟
  let pollCount = 0;

  const poll = async () => {
    pollCount++;
    console.log(`[Popup] 轮询结果 (${pollCount}/${maxPolls})...`);

    try {
      const response = await chrome.runtime.sendMessage({ type: 'GET_RESULTS' });
      console.log('[Popup] 获取结果:', response);

      // 更新各个 AI 的结果
      if (response.claude !== undefined && response.claude !== null) {
        updateAIResult('claude', response.claude);
      }
      if (response.chatgpt !== undefined && response.chatgpt !== null) {
        updateAIResult('chatgpt', response.chatgpt);
      }

      // 检查是否所有选中的 AI 都完成了（包括错误也算完成）
      const allDone = selectedAIs.every(ai => currentResults[ai] !== null);

      // 检查有多少成功的回答
      const successCount = selectedAIs.filter(ai =>
        currentResults[ai] !== null && !currentResults[ai].error
      ).length;

      if (allDone) {
        console.log('[Popup] 所有 AI 回答完成');

        if (successCount === 0) {
          // 所有都失败了
          showError('所有 AI 都无法获取回答，请检查是否已登录各网站并刷新页面');
          resetSendButton();
          return;
        }

        // 有成功的回答，开始生成汇总
        updateStatus('正在让 Gemini 生成汇总...');
        await requestSummary();
        return;
      }

      // 更新状态显示
      const pending = selectedAIs.filter(ai => currentResults[ai] === null);
      const done = selectedAIs.filter(ai => currentResults[ai] !== null);
      updateStatus(`已完成: ${done.length}/${selectedAIs.length}，等待: ${pending.map(getAIName).join(', ')}...`);

      // 继续轮询
      if (pollCount < maxPolls) {
        setTimeout(poll, pollInterval);
      } else {
        showError('等待超时，部分 AI 可能没有响应');
        resetSendButton();

        // 如果有任何成功的结果，仍然尝试生成汇总
        if (successCount > 0) {
          await requestSummary();
        }
      }
    } catch (error) {
      console.error('[Popup] 轮询失败:', error);
      if (pollCount < maxPolls) {
        setTimeout(poll, pollInterval);
      }
    }
  };

  // 等待一会儿让 background 有时间处理
  setTimeout(poll, 2000);
}

// ========== 请求生成汇总 ==========
async function requestSummary() {
  try {
    const response = await chrome.runtime.sendMessage({
      type: 'GENERATE_SUMMARY',
      question: currentResults.question,
      answers: {
        claude: currentResults.claude,
        chatgpt: currentResults.chatgpt
      }
    });

    if (response && response.error) {
      console.error('[Popup] 请求汇总失败:', response.error);
      showError('生成汇总失败: ' + response.error);
      resetSendButton();
      copyBtn.classList.remove('hidden');
      return;
    }

    // 等待汇总完成
    await waitForSummary();

  } catch (error) {
    console.error('[Popup] 请求汇总失败:', error);
    showError('生成汇总失败: ' + error.message);
    resetSendButton();
    copyBtn.classList.remove('hidden');
  }
}

async function waitForSummary() {
  const pollInterval = 1500;
  const maxPolls = 80;
  let pollCount = 0;

  return new Promise((resolve) => {
    const poll = async () => {
      pollCount++;
      console.log(`[Popup] 等待汇总 (${pollCount}/${maxPolls})...`);

      try {
        const response = await chrome.runtime.sendMessage({ type: 'GET_RESULTS' });

        if (response.summary) {
          currentResults.summary = response.summary;
          currentResults.gemini = response.summary;

          resultGemini.classList.remove('hidden');
          resultGeminiText.textContent = response.summary.error
            ? `错误: ${response.summary.error}`
            : response.summary.answer;
          document.getElementById('geminiStatus').textContent = response.summary.error ? '(失败)' : '(完成)';
          document.getElementById('geminiStatus').className = response.summary.error
            ? 'result-status status-error'
            : 'result-status status-done';

          updateStatus('完成！');
          statusArea.classList.add('hidden');
          resetSendButton();
          copyBtn.classList.remove('hidden');
          resolve();
          return;
        }

        if (pollCount < maxPolls) {
          setTimeout(poll, pollInterval);
        } else {
          updateStatus('汇总超时');
          resetSendButton();
          copyBtn.classList.remove('hidden');
          resolve();
        }
      } catch (error) {
        console.error('[Popup] 获取汇总失败:', error);
        if (pollCount < maxPolls) {
          setTimeout(poll, pollInterval);
        } else {
          resolve();
        }
      }
    };

    setTimeout(poll, pollInterval);
  });
}

// ========== 更新 AI 结果 ==========
function updateAIResult(ai, result) {
  if (result === null) return;

  currentResults[ai] = result;

  const textEl = document.getElementById(`result${capitalizeAI(ai)}Text`);
  const statusEl = document.getElementById(`${ai}Status`);

  if (textEl) {
    textEl.textContent = result.error ? `错误: ${result.error}` : result.answer;
  }

  if (statusEl) {
    statusEl.textContent = result.error ? '(失败)' : '(完成)';
    statusEl.className = result.error ? 'result-status status-error' : 'result-status status-done';
  }
}

// ========== 辅助函数 ==========
function capitalizeAI(ai) {
  const map = {
    claude: 'Claude',
    chatgpt: 'ChatGPT',
    gemini: 'Gemini'
  };
  return map[ai] || ai;
}

function getAIName(ai) {
  return capitalizeAI(ai);
}

function updateStatus(message) {
  statusText.textContent = message;
}

function resetUI() {
  hideError();
  hideSuccess();
  statusArea.classList.add('hidden');
  resultClaude.classList.add('hidden');
  resultChatGPT.classList.add('hidden');
  resultGemini.classList.add('hidden');
  copyBtn.classList.add('hidden');

  // 清空结果文本
  resultClaudeText.textContent = '';
  resultChatGPTText.textContent = '';
  resultGeminiText.textContent = '';

  // 重置状态标签
  document.getElementById('claudeStatus').textContent = '';
  document.getElementById('chatgptStatus').textContent = '';
  document.getElementById('geminiStatus').textContent = '';
}

function resetSendButton() {
  sendBtn.disabled = false;
  sendBtn.innerHTML = '<span>发送问题</span>';
}

function showError(message) {
  errorArea.classList.remove('hidden');
  errorText.textContent = message;
  successArea.classList.add('hidden');
}

function hideError() {
  errorArea.classList.add('hidden');
}

function showSuccess(message) {
  successArea.classList.remove('hidden');
  successText.textContent = message;
  errorArea.classList.add('hidden');

  // 3秒后自动隐藏成功消息
  setTimeout(() => {
    hideSuccess();
  }, 3000);
}

function hideSuccess() {
  successArea.classList.add('hidden');
}

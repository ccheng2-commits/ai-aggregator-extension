/**
 * AI Aggregator - Dashboard 主逻辑
 * 负责：UI 交互、与 background.js 通信、显示结果
 */

// ========== DOM 元素 ==========
const questionInput = document.getElementById('questionInput');
const sendBtn = document.getElementById('sendBtn');
const statusBar = document.getElementById('statusBar');
const statusText = document.getElementById('statusText');
const resultsSection = document.getElementById('resultsSection');
const summarySection = document.getElementById('summarySection');
const actionButtons = document.getElementById('actionButtons');
const toastContainer = document.getElementById('toastContainer');

// AI Checkboxes
const checkClaude = document.getElementById('checkClaude');
const checkChatGPT = document.getElementById('checkChatGPT');
const checkGemini = document.getElementById('checkGemini');
const checkPerplexity = document.getElementById('checkPerplexity');

// Result elements
const resultClaude = document.getElementById('resultClaude');
const resultChatGPT = document.getElementById('resultChatGPT');
const resultGemini = document.getElementById('resultGemini');
const resultPerplexity = document.getElementById('resultPerplexity');
const resultSummary = document.getElementById('resultSummary');

// Cards
const cardClaude = document.getElementById('cardClaude');
const cardChatGPT = document.getElementById('cardChatGPT');
const cardGemini = document.getElementById('cardGemini');
const cardPerplexity = document.getElementById('cardPerplexity');

// Status elements
const statusClaude = document.getElementById('statusClaude');
const statusChatGPT = document.getElementById('statusChatGPT');
const statusGemini = document.getElementById('statusGemini');
const statusPerplexity = document.getElementById('statusPerplexity');
const statusSummary = document.getElementById('statusSummary');

// Buttons
const copyBtn = document.getElementById('copyBtn');
const saveNotionBtn = document.getElementById('saveNotionBtn');
const resetBtn = document.getElementById('resetBtn');
const settingsBtn = document.getElementById('settingsBtn');
const closeSettings = document.getElementById('closeSettings');
const saveSettings = document.getElementById('saveSettings');

// Settings Modal
const settingsModal = document.getElementById('settingsModal');
const notionApiKey = document.getElementById('notionApiKey');
const notionDbId = document.getElementById('notionDbId');
const autoSummary = document.getElementById('autoSummary');

// ========== 状态存储 ==========
let currentResults = {
  question: '',
  claude: null,
  chatgpt: null,
  gemini: null,
  perplexity: null,
  summary: null
};

let selectedAIs = [];

// ========== 初始化 ==========
document.addEventListener('DOMContentLoaded', async () => {
  console.log('[Dashboard] 初始化...');
  
  // 加载设置
  await loadSettings();
  
  // 绑定事件
  bindEvents();
});

// ========== 事件绑定 ==========
function bindEvents() {
  // 发送问题
  sendBtn.addEventListener('click', handleSendQuestion);
  
  // 快捷键发送
  questionInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      handleSendQuestion();
    }
  });
  
  // 复制结果
  copyBtn.addEventListener('click', handleCopyResults);
  
  // 保存到 Notion
  saveNotionBtn.addEventListener('click', handleSaveToNotion);
  
  // 重置
  resetBtn.addEventListener('click', handleReset);
  
  // 设置相关
  settingsBtn.addEventListener('click', () => settingsModal.classList.remove('hidden'));
  closeSettings.addEventListener('click', () => settingsModal.classList.add('hidden'));
  settingsModal.querySelector('.modal-backdrop').addEventListener('click', () => settingsModal.classList.add('hidden'));
  saveSettings.addEventListener('click', handleSaveSettings);
}

// ========== 发送问题 ==========
async function handleSendQuestion() {
  const question = questionInput.value.trim();
  if (!question) {
    showToast('请输入问题', 'error');
    return;
  }
  
  // 获取选中的 AI
  selectedAIs = [];
  if (checkClaude.checked) selectedAIs.push('claude');
  if (checkChatGPT.checked) selectedAIs.push('chatgpt');
  if (checkGemini.checked) selectedAIs.push('gemini');
  if (checkPerplexity.checked) selectedAIs.push('perplexity');
  
  if (selectedAIs.length === 0) {
    showToast('请至少选择一个 AI', 'error');
    return;
  }
  
  console.log('[Dashboard] 发送问题:', question);
  console.log('[Dashboard] 选中的 AI:', selectedAIs);
  
  // 重置 UI
  resetUI();
  currentResults = {
    question: question,
    claude: null,
    chatgpt: null,
    gemini: null,
    perplexity: null,
    summary: null
  };
  
  // 禁用发送按钮
  sendBtn.disabled = true;
  sendBtn.innerHTML = '<div class="status-spinner"></div><span>发送中...</span>';
  
  // 显示状态栏和结果区域
  statusBar.classList.remove('hidden');
  resultsSection.classList.remove('hidden');
  updateStatus('正在查找 AI 标签页并发送问题...');
  
  // 显示/隐藏对应的卡片
  cardClaude.style.display = selectedAIs.includes('claude') ? '' : 'none';
  cardChatGPT.style.display = selectedAIs.includes('chatgpt') ? '' : 'none';
  cardGemini.style.display = selectedAIs.includes('gemini') ? '' : 'none';
  cardPerplexity.style.display = selectedAIs.includes('perplexity') ? '' : 'none';
  
  // 设置等待状态
  selectedAIs.forEach(ai => {
    setCardStatus(ai, 'loading', '请求中...');
  });
  
  // 发送消息到 background
  try {
    const response = await chrome.runtime.sendMessage({
      type: 'SEND_QUESTION',
      question: question,
      selectedAIs: selectedAIs
    });
    
    console.log('[Dashboard] Background 响应:', response);
    
    if (response && response.error) {
      showToast(response.error, 'error');
      resetSendButton();
      return;
    }
    
    updateStatus('问题已发送，等待各 AI 回答...');
    
    // 开始轮询结果
    pollResults();
    
  } catch (error) {
    console.error('[Dashboard] 发送失败:', error);
    showToast('发送失败: ' + error.message, 'error');
    resetSendButton();
  }
}

// ========== 轮询结果 ==========
async function pollResults() {
  const pollInterval = 1500;
  const maxPolls = 120; // 3 分钟
  let pollCount = 0;
  
  const poll = async () => {
    pollCount++;
    console.log(`[Dashboard] 轮询结果 (${pollCount}/${maxPolls})...`);
    
    try {
      const response = await chrome.runtime.sendMessage({ type: 'GET_RESULTS' });
      console.log('[Dashboard] 获取结果:', response);
      
      // 更新各个 AI 的结果
      selectedAIs.forEach(ai => {
        if (response[ai] !== undefined && response[ai] !== null) {
          updateAIResult(ai, response[ai]);
        }
      });
      
      // 检查是否所有选中的 AI 都完成了
      const allDone = selectedAIs.every(ai => currentResults[ai] !== null);
      
      // 检查成功数量
      const successCount = selectedAIs.filter(ai =>
        currentResults[ai] !== null && !currentResults[ai].error
      ).length;
      
      if (allDone) {
        console.log('[Dashboard] 所有 AI 回答完成');
        
        if (successCount === 0) {
          showToast('所有 AI 都无法获取回答，请检查是否已登录各网站', 'error');
          resetSendButton();
          actionButtons.classList.remove('hidden');
          return;
        }
        
        // 检查是否需要生成汇总
        if (autoSummary.checked && successCount >= 2) {
          updateStatus('正在生成 AI 汇总分析...');
          summarySection.classList.remove('hidden');
          setCardStatus('summary', 'loading', '生成中...');
          await requestSummary();
        } else {
          updateStatus('完成！');
          statusBar.classList.add('hidden');
          resetSendButton();
          actionButtons.classList.remove('hidden');
        }
        return;
      }
      
      // 更新状态
      const pending = selectedAIs.filter(ai => currentResults[ai] === null);
      const done = selectedAIs.filter(ai => currentResults[ai] !== null);
      updateStatus(`已完成: ${done.length}/${selectedAIs.length}，等待: ${pending.map(getAIName).join(', ')}...`);
      
      // 继续轮询
      if (pollCount < maxPolls) {
        setTimeout(poll, pollInterval);
      } else {
        showToast('等待超时，部分 AI 可能没有响应', 'error');
        resetSendButton();
        actionButtons.classList.remove('hidden');
        
        if (autoSummary.checked && successCount >= 2) {
          await requestSummary();
        }
      }
    } catch (error) {
      console.error('[Dashboard] 轮询失败:', error);
      if (pollCount < maxPolls) {
        setTimeout(poll, pollInterval);
      }
    }
  };
  
  setTimeout(poll, 2000);
}

// ========== 请求生成汇总 ==========
async function requestSummary() {
  try {
    // 收集所有成功的回答
    const answers = {};
    selectedAIs.forEach(ai => {
      if (currentResults[ai] && !currentResults[ai].error) {
        answers[ai] = currentResults[ai];
      }
    });
    
    const response = await chrome.runtime.sendMessage({
      type: 'GENERATE_SUMMARY',
      question: currentResults.question,
      answers: answers
    });
    
    if (response && response.error) {
      console.error('[Dashboard] 请求汇总失败:', response.error);
      showToast('生成汇总失败: ' + response.error, 'error');
      setCardStatus('summary', 'error', '失败');
      resetSendButton();
      actionButtons.classList.remove('hidden');
      return;
    }
    
    // 等待汇总完成
    await waitForSummary();
    
  } catch (error) {
    console.error('[Dashboard] 请求汇总失败:', error);
    showToast('生成汇总失败: ' + error.message, 'error');
    setCardStatus('summary', 'error', '失败');
    resetSendButton();
    actionButtons.classList.remove('hidden');
  }
}

async function waitForSummary() {
  const pollInterval = 1500;
  const maxPolls = 80;
  let pollCount = 0;
  
  return new Promise((resolve) => {
    const poll = async () => {
      pollCount++;
      console.log(`[Dashboard] 等待汇总 (${pollCount}/${maxPolls})...`);
      
      try {
        const response = await chrome.runtime.sendMessage({ type: 'GET_RESULTS' });
        
        if (response.summary) {
          currentResults.summary = response.summary;
          
          resultSummary.innerHTML = response.summary.error
            ? `<div class="error-text">错误: ${response.summary.error}</div>`
            : formatMarkdown(response.summary.answer);
          
          setCardStatus('summary', response.summary.error ? 'error' : 'done', 
            response.summary.error ? '失败' : '完成');
          
          updateStatus('完成！');
          statusBar.classList.add('hidden');
          resetSendButton();
          actionButtons.classList.remove('hidden');
          resolve();
          return;
        }
        
        if (pollCount < maxPolls) {
          setTimeout(poll, pollInterval);
        } else {
          updateStatus('汇总超时');
          setCardStatus('summary', 'error', '超时');
          resetSendButton();
          actionButtons.classList.remove('hidden');
          resolve();
        }
      } catch (error) {
        console.error('[Dashboard] 获取汇总失败:', error);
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
  
  const resultEl = document.getElementById(`result${capitalizeAI(ai)}`);
  
  if (resultEl) {
    if (result.error) {
      resultEl.innerHTML = `<div class="error-text">错误: ${result.error}</div>`;
      setCardStatus(ai, 'error', '失败');
    } else {
      resultEl.innerHTML = formatMarkdown(result.answer);
      setCardStatus(ai, 'done', '完成');
    }
  }
}

// ========== 设置卡片状态 ==========
function setCardStatus(ai, status, text) {
  const card = ai === 'summary' ? document.querySelector('.summary-card') : document.getElementById(`card${capitalizeAI(ai)}`);
  const statusEl = document.getElementById(`status${capitalizeAI(ai)}`);
  
  if (card) {
    card.classList.remove('loading', 'done', 'error');
    if (status !== 'waiting') {
      card.classList.add(status);
    }
  }
  
  if (statusEl) {
    statusEl.className = 'card-status';
    if (status !== 'waiting') {
      statusEl.classList.add(status);
    }
    statusEl.textContent = text;
  }
}

// ========== 复制结果 ==========
async function handleCopyResults() {
  const text = formatResultsForCopy();
  
  try {
    await navigator.clipboard.writeText(text);
    showToast('已复制到剪贴板', 'success');
  } catch (error) {
    console.error('[Dashboard] 复制失败:', error);
    showToast('复制失败: ' + error.message, 'error');
  }
}

function formatResultsForCopy() {
  let text = `## 问题\n${currentResults.question}\n\n`;
  
  const aiNames = { claude: 'Claude', chatgpt: 'ChatGPT', gemini: 'Gemini', perplexity: 'Perplexity' };
  
  selectedAIs.forEach(ai => {
    if (currentResults[ai]) {
      text += `## ${aiNames[ai]} 回答\n`;
      text += currentResults[ai].error
        ? `错误: ${currentResults[ai].error}\n\n`
        : `${currentResults[ai].answer}\n\n`;
    }
  });
  
  if (currentResults.summary) {
    text += `## AI 汇总分析\n`;
    text += currentResults.summary.error
      ? `错误: ${currentResults.summary.error}\n\n`
      : `${currentResults.summary.answer}\n\n`;
  }
  
  return text.trim();
}

// ========== 保存到 Notion ==========
async function handleSaveToNotion() {
  const apiKey = notionApiKey.value.trim();
  const dbId = notionDbId.value.trim();
  
  if (!apiKey || !dbId) {
    showToast('请先在设置中配置 Notion API Key 和 Database ID', 'error');
    settingsModal.classList.remove('hidden');
    return;
  }
  
  saveNotionBtn.disabled = true;
  saveNotionBtn.innerHTML = '<div class="status-spinner"></div><span>保存中...</span>';
  
  try {
    const response = await chrome.runtime.sendMessage({
      type: 'SAVE_TO_NOTION',
      data: currentResults,
      notionApiKey: apiKey,
      notionDbId: dbId
    });
    
    if (response && response.error) {
      showToast('保存失败: ' + response.error, 'error');
    } else {
      showToast('已成功保存到 Notion', 'success');
    }
  } catch (error) {
    console.error('[Dashboard] 保存到 Notion 失败:', error);
    showToast('保存失败: ' + error.message, 'error');
  } finally {
    saveNotionBtn.disabled = false;
    saveNotionBtn.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/>
        <polyline points="17 21 17 13 7 13 7 21"/>
        <polyline points="7 3 7 8 15 8"/>
      </svg>
      <span>保存到 Notion</span>
    `;
  }
}

// ========== 重置 ==========
function handleReset() {
  // 清空输入
  questionInput.value = '';
  
  // 重置结果
  currentResults = {
    question: '',
    claude: null,
    chatgpt: null,
    gemini: null,
    perplexity: null,
    summary: null
  };
  
  // 隐藏结果区域
  resultsSection.classList.add('hidden');
  summarySection.classList.add('hidden');
  actionButtons.classList.add('hidden');
  statusBar.classList.add('hidden');
  
  // 重置卡片内容
  ['Claude', 'ChatGPT', 'Gemini', 'Perplexity'].forEach(ai => {
    const resultEl = document.getElementById(`result${ai}`);
    const statusEl = document.getElementById(`status${ai}`);
    const card = document.getElementById(`card${ai}`);
    
    if (resultEl) resultEl.innerHTML = '<div class="placeholder-text">等待发送问题...</div>';
    if (statusEl) {
      statusEl.className = 'card-status';
      statusEl.textContent = '等待中';
    }
    if (card) {
      card.classList.remove('loading', 'done', 'error');
      card.style.display = '';
    }
  });
  
  resultSummary.innerHTML = '<div class="placeholder-text">所有 AI 回答完成后自动生成汇总...</div>';
  statusSummary.className = 'card-status';
  statusSummary.textContent = '等待中';
  
  resetSendButton();
  
  // 聚焦到输入框
  questionInput.focus();
}

// ========== 设置 ==========
async function loadSettings() {
  try {
    const result = await chrome.storage.local.get(['notionApiKey', 'notionDbId', 'autoSummary']);
    if (result.notionApiKey) notionApiKey.value = result.notionApiKey;
    if (result.notionDbId) notionDbId.value = result.notionDbId;
    if (result.autoSummary !== undefined) autoSummary.checked = result.autoSummary;
  } catch (error) {
    console.error('[Dashboard] 加载设置失败:', error);
  }
}

async function handleSaveSettings() {
  try {
    await chrome.storage.local.set({
      notionApiKey: notionApiKey.value.trim(),
      notionDbId: notionDbId.value.trim(),
      autoSummary: autoSummary.checked
    });
    
    showToast('设置已保存', 'success');
    settingsModal.classList.add('hidden');
  } catch (error) {
    console.error('[Dashboard] 保存设置失败:', error);
    showToast('保存设置失败: ' + error.message, 'error');
  }
}

// ========== 辅助函数 ==========
function capitalizeAI(ai) {
  const map = {
    claude: 'Claude',
    chatgpt: 'ChatGPT',
    gemini: 'Gemini',
    perplexity: 'Perplexity',
    summary: 'Summary'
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
  statusBar.classList.add('hidden');
  summarySection.classList.add('hidden');
  actionButtons.classList.add('hidden');
  
  // 重置卡片
  ['Claude', 'ChatGPT', 'Gemini', 'Perplexity'].forEach(ai => {
    const resultEl = document.getElementById(`result${ai}`);
    const statusEl = document.getElementById(`status${ai}`);
    const card = document.getElementById(`card${ai}`);
    
    if (resultEl) resultEl.innerHTML = '<div class="placeholder-text">等待中...</div>';
    if (statusEl) {
      statusEl.className = 'card-status';
      statusEl.textContent = '等待中';
    }
    if (card) card.classList.remove('loading', 'done', 'error');
  });
  
  resultSummary.innerHTML = '<div class="placeholder-text">所有 AI 回答完成后自动生成汇总...</div>';
  statusSummary.className = 'card-status';
  statusSummary.textContent = '等待中';
}

function resetSendButton() {
  sendBtn.disabled = false;
  sendBtn.innerHTML = `
    <span>发送问题</span>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
      <line x1="22" y1="2" x2="11" y2="13"/>
      <polygon points="22 2 15 22 11 13 2 9 22 2"/>
    </svg>
  `;
}

function showToast(message, type = 'info') {
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;
  
  toastContainer.appendChild(toast);
  
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(20px)';
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

// 简单的 Markdown 格式化
function formatMarkdown(text) {
  if (!text) return '';
  
  return text
    // 代码块
    .replace(/```(\w+)?\n([\s\S]*?)```/g, '<pre><code>$2</code></pre>')
    // 行内代码
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    // 粗体
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    // 斜体
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    // 标题
    .replace(/^### (.+)$/gm, '<h4>$1</h4>')
    .replace(/^## (.+)$/gm, '<h3>$1</h3>')
    .replace(/^# (.+)$/gm, '<h2>$1</h2>')
    // 列表
    .replace(/^- (.+)$/gm, '<li>$1</li>')
    .replace(/^(\d+)\. (.+)$/gm, '<li>$2</li>')
    // 换行
    .replace(/\n/g, '<br>');
}

console.log('[Dashboard] 初始化完成');



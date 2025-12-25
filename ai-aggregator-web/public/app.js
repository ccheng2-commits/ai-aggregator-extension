/**
 * AI Aggregator - 前端逻辑
 */

// ========== DOM 元素 ==========
const questionInput = document.getElementById('questionInput');
const sendBtn = document.getElementById('sendBtn');
const resultsSection = document.getElementById('resultsSection');
const statusBar = document.getElementById('statusBar');
const statusText = document.getElementById('statusText');
const summarySection = document.getElementById('summarySection');
const actionsBar = document.getElementById('actionsBar');
const toastContainer = document.getElementById('toastContainer');

// Checkboxes
const checkOpenAI = document.getElementById('checkOpenAI');
const checkAnthropic = document.getElementById('checkAnthropic');
const checkGemini = document.getElementById('checkGemini');
const checkPerplexity = document.getElementById('checkPerplexity');

// Cards
const cards = {
  openai: document.getElementById('cardOpenAI'),
  anthropic: document.getElementById('cardAnthropic'),
  gemini: document.getElementById('cardGemini'),
  perplexity: document.getElementById('cardPerplexity')
};

// Results
const results = {
  openai: document.getElementById('resultOpenAI'),
  anthropic: document.getElementById('resultAnthropic'),
  gemini: document.getElementById('resultGemini'),
  perplexity: document.getElementById('resultPerplexity')
};

// Status
const statuses = {
  openai: document.getElementById('statusOpenAI'),
  anthropic: document.getElementById('statusAnthropic'),
  gemini: document.getElementById('statusGemini'),
  perplexity: document.getElementById('statusPerplexity'),
  summary: document.getElementById('statusSummary')
};

const resultSummary = document.getElementById('resultSummary');

// Buttons
const copyBtn = document.getElementById('copyBtn');
const resetBtn = document.getElementById('resetBtn');
const settingsBtn = document.getElementById('settingsBtn');
const closeModal = document.getElementById('closeModal');
const saveSettingsBtn = document.getElementById('saveSettingsBtn');

// Modal & Settings
const settingsModal = document.getElementById('settingsModal');
const apiOpenAI = document.getElementById('apiOpenAI');
const apiAnthropic = document.getElementById('apiAnthropic');
const apiGemini = document.getElementById('apiGemini');
const apiPerplexity = document.getElementById('apiPerplexity');
const summaryProvider = document.getElementById('summaryProvider');

// Model selectors
const modelOpenAI = document.getElementById('modelOpenAI');
const modelAnthropic = document.getElementById('modelAnthropic');
const modelGemini = document.getElementById('modelGemini');
const modelPerplexity = document.getElementById('modelPerplexity');

// File upload elements
const fileInput = document.getElementById('fileInput');
const uploadBtn = document.getElementById('uploadBtn');
const filePreview = document.getElementById('filePreview');
const fileList = document.getElementById('fileList');

// ========== 状态 ==========
let currentQuestion = '';
let currentResults = {};
let selectedProviders = [];
let uploadedFiles = [];

// ========== Provider 名称映射 ==========
const providerNames = {
  openai: 'ChatGPT',
  anthropic: 'Claude',
  gemini: 'Gemini',
  perplexity: 'Perplexity'
};

// ========== 初始化 ==========
document.addEventListener('DOMContentLoaded', () => {
  loadSettings();
  bindEvents();
});

// ========== 事件绑定 ==========
function bindEvents() {
  // 发送问题
  sendBtn.addEventListener('click', handleSend);
  
  // 快捷键：Enter 发送，Shift+Enter 换行
  questionInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  });
  
  // 复制结果
  copyBtn.addEventListener('click', handleCopy);
  
  // 重置
  resetBtn.addEventListener('click', handleReset);
  
  // 设置
  settingsBtn.addEventListener('click', () => settingsModal.classList.remove('hidden'));
  closeModal.addEventListener('click', () => settingsModal.classList.add('hidden'));
  settingsModal.querySelector('.modal-backdrop').addEventListener('click', () => settingsModal.classList.add('hidden'));
  saveSettingsBtn.addEventListener('click', saveSettings);

  // 文件上传
  uploadBtn.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', handleFileSelect);
}

// ========== 文件上传处理 ==========
async function handleFileSelect(e) {
  const files = Array.from(e.target.files);
  if (files.length === 0) return;

  for (const file of files) {
    // 检查文件大小（限制 10MB）
    if (file.size > 10 * 1024 * 1024) {
      showToast(`文件 ${file.name} 太大（最大 10MB）`, 'error');
      continue;
    }

    const fileData = {
      name: file.name,
      type: file.type,
      size: file.size,
      data: null,
      textContent: null
    };

    // 读取文件内容
    if (file.type.startsWith('image/')) {
      fileData.data = await readFileAsDataURL(file);
    } else {
      // 文本文件
      fileData.textContent = await readFileAsText(file);
    }

    uploadedFiles.push(fileData);
  }

  renderFilePreview();
  fileInput.value = ''; // 清空 input 以便重复选择同一文件
}

function readFileAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function readFileAsText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsText(file);
  });
}

function renderFilePreview() {
  if (uploadedFiles.length === 0) {
    filePreview.classList.add('hidden');
    return;
  }

  filePreview.classList.remove('hidden');
  fileList.innerHTML = '';

  uploadedFiles.forEach((file, index) => {
    const item = document.createElement('div');
    item.className = 'file-item' + (file.type.startsWith('image/') ? ' image' : '');

    if (file.type.startsWith('image/')) {
      item.innerHTML = `
        <img src="${file.data}" alt="${file.name}">
        <button class="remove-file" onclick="removeFile(${index})">×</button>
      `;
    } else {
      item.innerHTML = `
        <svg class="file-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
          <polyline points="14 2 14 8 20 8"/>
        </svg>
        <span class="file-name">${file.name}</span>
        <button class="remove-file" onclick="removeFile(${index})">×</button>
      `;
    }

    fileList.appendChild(item);
  });
}

function removeFile(index) {
  uploadedFiles.splice(index, 1);
  renderFilePreview();
}

// ========== 发送问题 ==========
async function handleSend() {
  const question = questionInput.value.trim();
  if (!question) {
    showToast('请输入问题', 'error');
    return;
  }
  
  // 获取选中的 provider
  selectedProviders = [];
  if (checkOpenAI.checked) selectedProviders.push('openai');
  if (checkAnthropic.checked) selectedProviders.push('anthropic');
  if (checkGemini.checked) selectedProviders.push('gemini');
  if (checkPerplexity.checked) selectedProviders.push('perplexity');
  
  if (selectedProviders.length === 0) {
    showToast('请至少选择一个 AI', 'error');
    return;
  }
  
  // 检查 API Keys
  const apiKeys = getApiKeys();
  const missingKeys = selectedProviders.filter(p => !apiKeys[p]);
  if (missingKeys.length > 0) {
    showToast(`请先配置 ${missingKeys.map(p => providerNames[p]).join(', ')} 的 API Key`, 'error');
    settingsModal.classList.remove('hidden');
    return;
  }
  
  currentQuestion = question;
  currentResults = {};
  
  // 更新 UI
  sendBtn.disabled = true;
  sendBtn.innerHTML = '<div class="status-spinner"></div><span>请求中...</span>';
  
  resultsSection.classList.remove('hidden');
  statusBar.classList.remove('done');
  statusText.textContent = '正在请求 AI 回答...';
  
  summarySection.classList.add('hidden');
  actionsBar.classList.add('hidden');
  
  // 显示选中的卡片
  Object.keys(cards).forEach(provider => {
    if (selectedProviders.includes(provider)) {
      cards[provider].classList.add('visible');
      cards[provider].classList.remove('loading', 'success', 'error');
      cards[provider].classList.add('loading');
      results[provider].textContent = '请求中...';
      results[provider].classList.remove('has-content');
      statuses[provider].textContent = '请求中';
      statuses[provider].className = 'card-status loading';
    } else {
      cards[provider].classList.remove('visible');
    }
  });
  
  // 获取选中的模型
  const models = getSelectedModels();

  // 并行请求所有 AI
  try {
    const response = await fetch('/api/ask-all', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: question,
        providers: selectedProviders,
        apiKeys: apiKeys,
        models: models,
        files: uploadedFiles.length > 0 ? uploadedFiles : undefined
      })
    });
    
    const data = await response.json();
    
    if (data.error) {
      showToast(data.error, 'error');
      resetSendButton();
      return;
    }
    
    // 更新各个卡片
    let successCount = 0;
    Object.entries(data.results).forEach(([provider, result]) => {
      currentResults[provider] = result;
      
      if (result.error) {
        cards[provider].classList.remove('loading');
        cards[provider].classList.add('error');
        results[provider].innerHTML = `<span class="error-text">错误: ${result.error}</span>`;
        statuses[provider].textContent = '失败';
        statuses[provider].className = 'card-status error';
      } else {
        successCount++;
        cards[provider].classList.remove('loading');
        cards[provider].classList.add('success');
        results[provider].textContent = result.answer;
        results[provider].classList.add('has-content');
        statuses[provider].textContent = '完成';
        statuses[provider].className = 'card-status success';
      }
    });
    
    // 生成汇总
    if (successCount >= 2) {
      statusText.textContent = '正在生成汇总分析...';
      await generateSummary(apiKeys);
    } else if (successCount === 1) {
      statusBar.classList.add('done');
      statusText.textContent = '完成（只有一个 AI 返回结果，跳过汇总）';
    } else {
      statusBar.classList.add('done');
      statusText.textContent = '所有 AI 请求失败';
    }
    
    actionsBar.classList.remove('hidden');
    resetSendButton();
    
  } catch (error) {
    console.error('请求失败:', error);
    showToast('请求失败: ' + error.message, 'error');
    resetSendButton();
  }
}

// ========== 生成汇总 ==========
async function generateSummary(apiKeys) {
  const provider = summaryProvider.value;
  const apiKey = apiKeys[provider];
  
  if (!apiKey) {
    statusBar.classList.add('done');
    statusText.textContent = `完成（未配置 ${providerNames[provider]} API Key，跳过汇总）`;
    return;
  }
  
  summarySection.classList.remove('hidden');
  statuses.summary.textContent = '生成中';
  statuses.summary.className = 'card-status loading';
  resultSummary.textContent = '正在生成汇总分析...';
  
  try {
    const response = await fetch('/api/summarize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        question: currentQuestion,
        answers: currentResults,
        apiKey: apiKey,
        provider: provider
      })
    });
    
    const data = await response.json();
    
    if (data.error) {
      statuses.summary.textContent = '失败';
      statuses.summary.className = 'card-status error';
      resultSummary.innerHTML = `<span class="error-text">汇总生成失败: ${data.error}</span>`;
    } else {
      currentResults.summary = { answer: data.summary };
      statuses.summary.textContent = '完成';
      statuses.summary.className = 'card-status success';
      resultSummary.textContent = data.summary;
    }
    
    statusBar.classList.add('done');
    statusText.textContent = '全部完成！';
    
  } catch (error) {
    console.error('汇总失败:', error);
    statuses.summary.textContent = '失败';
    statuses.summary.className = 'card-status error';
    resultSummary.innerHTML = `<span class="error-text">汇总生成失败: ${error.message}</span>`;
    statusBar.classList.add('done');
    statusText.textContent = '完成（汇总生成失败）';
  }
}

// ========== 复制结果 ==========
async function handleCopy() {
  let text = `## 问题\n${currentQuestion}\n\n`;
  
  selectedProviders.forEach(provider => {
    if (currentResults[provider]) {
      text += `## ${providerNames[provider]} 回答\n`;
      text += currentResults[provider].error
        ? `错误: ${currentResults[provider].error}\n\n`
        : `${currentResults[provider].answer}\n\n`;
    }
  });
  
  if (currentResults.summary) {
    text += `## AI 汇总分析\n${currentResults.summary.answer}\n`;
  }
  
  try {
    await navigator.clipboard.writeText(text);
    showToast('已复制到剪贴板', 'success');
  } catch (error) {
    showToast('复制失败', 'error');
  }
}

// ========== 重置 ==========
function handleReset() {
  questionInput.value = '';
  currentQuestion = '';
  currentResults = {};

  // 清空上传的文件
  uploadedFiles = [];
  renderFilePreview();

  resultsSection.classList.add('hidden');
  summarySection.classList.add('hidden');
  actionsBar.classList.add('hidden');

  Object.keys(cards).forEach(provider => {
    cards[provider].classList.remove('visible', 'loading', 'success', 'error');
    results[provider].textContent = '';
    results[provider].classList.remove('has-content');
    statuses[provider].textContent = '等待中';
    statuses[provider].className = 'card-status';
  });

  resultSummary.textContent = '';
  statuses.summary.textContent = '等待中';
  statuses.summary.className = 'card-status';

  resetSendButton();
  questionInput.focus();
}

// ========== 设置 ==========
function loadSettings() {
  const saved = localStorage.getItem('ai-aggregator-settings');
  if (saved) {
    try {
      const settings = JSON.parse(saved);
      if (settings.openai) apiOpenAI.value = settings.openai;
      if (settings.anthropic) apiAnthropic.value = settings.anthropic;
      if (settings.gemini) apiGemini.value = settings.gemini;
      if (settings.perplexity) apiPerplexity.value = settings.perplexity;
      if (settings.summaryProvider) summaryProvider.value = settings.summaryProvider;
    } catch (e) {
      console.error('加载设置失败:', e);
    }
  }
}

function saveSettings() {
  const settings = {
    openai: apiOpenAI.value.trim(),
    anthropic: apiAnthropic.value.trim(),
    gemini: apiGemini.value.trim(),
    perplexity: apiPerplexity.value.trim(),
    summaryProvider: summaryProvider.value
  };
  
  localStorage.setItem('ai-aggregator-settings', JSON.stringify(settings));
  showToast('设置已保存', 'success');
  settingsModal.classList.add('hidden');
}

function getApiKeys() {
  return {
    openai: apiOpenAI.value.trim(),
    anthropic: apiAnthropic.value.trim(),
    gemini: apiGemini.value.trim(),
    perplexity: apiPerplexity.value.trim()
  };
}

function getSelectedModels() {
  return {
    openai: modelOpenAI.value,
    anthropic: modelAnthropic.value,
    gemini: modelGemini.value,
    perplexity: modelPerplexity.value
  };
}

// ========== 辅助函数 ==========
function resetSendButton() {
  sendBtn.disabled = false;
  sendBtn.innerHTML = `
    <span>发送</span>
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

console.log('AI Aggregator 前端已加载');



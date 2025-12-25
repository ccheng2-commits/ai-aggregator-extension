/**
 * AI Aggregator - Notion API 工具
 * 封装 Notion API 调用
 */

const NOTION_API_VERSION = '2022-06-28';
const NOTION_API_BASE = 'https://api.notion.com/v1';

/**
 * 创建 Notion 页面
 * @param {string} apiKey - Notion API Key
 * @param {string} databaseId - Database ID
 * @param {object} data - 数据对象
 * @returns {Promise<object>} - 创建结果
 */
async function createNotionPage(apiKey, databaseId, data) {
  const response = await fetch(`${NOTION_API_BASE}/pages`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'Notion-Version': NOTION_API_VERSION
    },
    body: JSON.stringify({
      parent: { database_id: databaseId },
      properties: buildProperties(data)
    })
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.message || 'Notion API 错误');
  }

  return response.json();
}

/**
 * 构建 Notion 属性
 * @param {object} data - 数据对象
 * @returns {object} - Notion properties 格式
 */
function buildProperties(data) {
  return {
    Question: {
      title: [
        {
          text: {
            content: truncateText(data.question, 2000)
          }
        }
      ]
    },
    Claude_Answer: {
      rich_text: [
        {
          text: {
            content: truncateText(data.claude?.answer || data.claude?.error || 'N/A', 2000)
          }
        }
      ]
    },
    ChatGPT_Answer: {
      rich_text: [
        {
          text: {
            content: truncateText(data.chatgpt?.answer || data.chatgpt?.error || 'N/A', 2000)
          }
        }
      ]
    },
    Gemini_Answer: {
      rich_text: [
        {
          text: {
            content: truncateText(data.gemini?.answer || data.gemini?.error || 'N/A', 2000)
          }
        }
      ]
    },
    Perplexity_Answer: {
      rich_text: [
        {
          text: {
            content: truncateText(data.perplexity?.answer || data.perplexity?.error || 'N/A', 2000)
          }
        }
      ]
    },
    Summary: {
      rich_text: [
        {
          text: {
            content: truncateText(data.summary?.answer || data.summary?.error || 'N/A', 2000)
          }
        }
      ]
    }
  };
}

/**
 * 截断文本到指定长度
 * @param {string} text - 原始文本
 * @param {number} maxLength - 最大长度
 * @returns {string} - 截断后的文本
 */
function truncateText(text, maxLength) {
  if (!text) return 'N/A';
  if (text.length <= maxLength) return text;
  return text.substring(0, maxLength - 3) + '...';
}

/**
 * 验证 Notion 配置
 * @param {string} apiKey - Notion API Key
 * @param {string} databaseId - Database ID
 * @returns {Promise<boolean>} - 是否有效
 */
async function validateNotionConfig(apiKey, databaseId) {
  try {
    const response = await fetch(`${NOTION_API_BASE}/databases/${databaseId}`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Notion-Version': NOTION_API_VERSION
      }
    });
    return response.ok;
  } catch (error) {
    console.error('[Notion] 验证配置失败:', error);
    return false;
  }
}

// 导出（用于可能的模块化使用）
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    createNotionPage,
    validateNotionConfig,
    buildProperties,
    truncateText
  };
}

import { Router, Request, Response } from 'express';
import { Database } from 'bun:sqlite';

const OBFUSCATION_PREFIX = 'obf:';

function deobfuscateApiKey(stored: string): string {
  if (stored.startsWith(OBFUSCATION_PREFIX)) {
    const encoded = stored.slice(OBFUSCATION_PREFIX.length);
    return Buffer.from(encoded, 'base64').toString('utf-8');
  }

  return stored;
}
import { Server } from 'socket.io';

interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export function createChatRouter(db: Database, io?: Server): Router {
  const router = Router();

  // POST /api/projects/:id/chat - 与Agent对话
  router.post('/:id/chat', async (req: Request, res: Response) => {
    try {
      const projectId = parseInt(req.params.id);
      const { message, history = [] } = req.body;

      if (!message) {
        return res.status(400).json({ error: 'Message is required' });
      }

      // 获取项目信息
      const project = db.prepare('SELECT * FROM novel_projects WHERE id = ?').get(projectId) as any;
      if (!project) {
        return res.status(404).json({ error: 'Project not found' });
      }

      // 获取模型配置
      const settingsRow = db.prepare('SELECT value FROM settings WHERE key = ?').get('models') as any;
      if (!settingsRow) {
        return res.status(500).json({ error: 'Model settings not configured' });
      }

      const modelsConfig = JSON.parse(settingsRow.value);
      const modelName = modelsConfig.contentModel || modelsConfig.outlineModel;

      // 获取模型详细信息
      const modelRow = db.prepare(`
        SELECT model_name, api_endpoint, api_key_ref, max_context_tokens
        FROM available_models
        WHERE model_name = ?
        LIMIT 1
      `).get(modelName) as any;

      if (!modelRow) {
        return res.status(500).json({ error: 'Model not found in available_models' });
      }

      // 获取项目上下文（大纲、人物等）
      const outline = db.prepare('SELECT * FROM outlines WHERE project_id = ?').get(projectId) as any;
      const characters = db.prepare('SELECT * FROM characters WHERE project_id = ?').all(projectId) as any[];

      // 构建系统提示
      const systemPrompt = buildSystemPrompt(project, outline, characters);

      // 构建消息历史
      const messages: ChatMessage[] = [
        { role: 'system', content: systemPrompt },
        ...history.map((h: any) => {
          // Ensure role is valid for LLM API
          let role: 'user' | 'assistant' | 'system' = 'user';
          if (h.role === 'assistant' || h.role === 'agent') {
            role = 'assistant';
          } else if (h.role === 'system') {
            role = 'system';
          }
          return {
            role,
            content: h.content
          };
        }),
        { role: 'user', content: message }
      ];

      // 调用LLM
      const response = await callLLM(modelRow, messages);

      // 广播聊天消息到项目房间
      if (io) {
        io.to(`project:${projectId}`).emit('chat:message', {
          projectId,
          message: response,
          timestamp: Date.now()
        });
      }

      res.json({
        success: true,
        response,
        timestamp: Date.now()
      });

    } catch (error) {
      console.error('[Chat] Error:', error);
      res.status(500).json({
        error: 'Failed to process chat message',
        details: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  return router;
}

/**
 * 构建系统提示，包含项目上下文
 */
function buildSystemPrompt(project: any, outline: any, characters: any[]): string {
  let prompt = `你是《${project.name}》的创作助手，这是一部${project.genre}类型的网络小说。

项目信息：
- 目标字数：${project.target_word_count_optimal}字
- 当前状态：${project.status}

`;

  if (outline) {
    prompt += `小说大纲：
${outline.main_plot}

世界观设定：
- 时代背景：${outline.world_setting?.era || '未指定'}
- 地理环境：${outline.world_setting?.geography || '未指定'}
- 社会结构：${outline.world_setting?.society || '未指定'}
- 力量体系：${outline.world_setting?.powerSystem || '未指定'}

`;
  }

  if (characters && characters.length > 0) {
    prompt += `主要人物：
${characters.map(c => `- ${c.name}（${c.character_type}）：${c.profile?.substring(0, 100) || '人物介绍待完善'}`).join('\n')}

`;
  }

  prompt += `你的职责：
1. 回答关于小说的问题
2. 提供创作建议
3. 帮助修改情节、人物、世界观
4. 讨论剧情走向和发展方向

请以专业、友好的方式回复用户的请求。如果用户要求修改内容，请提供具体的建议，并说明可能的影响。`;

  return prompt;
}

/**
 * 调用LLM API
 */
async function callLLM(modelConfig: any, messages: ChatMessage[]): Promise<string> {
  const response = await fetch(`${modelConfig.api_endpoint}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${deobfuscateApiKey(modelConfig.api_key_ref)}`
    },
    body: JSON.stringify({
      model: modelConfig.model_name,
      messages: messages.map(m => ({
        role: m.role,
        content: m.content
      })),
      temperature: 0.7,
      max_tokens: 2000
    })
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`LLM API error: ${response.status} - ${error}`);
  }

  const data = await response.json() as any;
  return data.choices[0].message.content;
}

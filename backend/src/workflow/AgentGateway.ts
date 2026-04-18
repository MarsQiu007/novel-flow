import { spawn } from 'child_process'
import { existsSync } from 'fs'
import { Database } from 'bun:sqlite'
import type { WorkflowNodeId, WorkflowNodeDefinition } from './runtime.js'
import type { AgentCallResult } from '../models/Workflow.js'
import {
  type AgentStyleProfile,
  type AgentVerificationProfile,
} from './agentModelConfig.js'
import { createPythonStreamParser, type PythonStreamChunkEvent } from './pythonStreamProtocol.js'
import { resolveAgentModelConfig } from './agentModelResolver.js'
import { resolveAgentTimeoutMs } from './agentTimeout.js'

type PythonAgentResponse = {
  success: boolean
  result?: unknown
  qualityScore?: number
  tokenUsage?: number
  error?: string
  metadata?: Record<string, unknown>
}

const OBFUSCATION_PREFIX = 'obf:'

function deobfuscateApiKey(stored: string): string {
  if (stored.startsWith(OBFUSCATION_PREFIX)) {
    const encoded = stored.slice(OBFUSCATION_PREFIX.length)
    return Buffer.from(encoded, 'base64').toString('utf-8')
  }

  return stored
}

const NODE_TO_AGENT: Record<WorkflowNodeId, string> = {
  A: 'OutlineAgent',
  B: 'FactionDesignAgent',
  C: 'CharacterAgent',
  D: 'VolumeOutlineAgent',
  E: 'ChapterOutlineAgent',
  F: 'WorldRefreshAgent',
  G: 'CharacterRefreshAgent',
  H: 'ContentGenerationAgent',
  I: 'PlotOptimizationAgent',
  J: 'StyleConsistencyAgent',
  K: 'CharacterConsistencyAgent',
  L: 'PolishAgent',
  M: 'FinalApprovalAgent',
}

function resolvePythonCommand(projectRoot: string): string {
  const configuredPython = process.env.AGENTS_PYTHON
  if (configuredPython) {
    return configuredPython
  }

  // 跨平台 Python 路径候选：同时支持 POSIX 和 Windows
  const candidates = [
    // POSIX (Linux/macOS)
    `${projectRoot}/agents/.venv/bin/python3`,
    `${projectRoot}/agents/venv/bin/python3`,
    '/usr/bin/python3',
    // Windows
    `${projectRoot}/agents/.venv/Scripts/python.exe`,
    `${projectRoot}/agents/venv/Scripts/python.exe`,
    // 系统命令（跨平台）
    'python3',
    'python'
  ]

  for (const candidate of candidates) {
    // 对于系统命令（不带路径），直接返回
    if (candidate === 'python3' || candidate === 'python') {
      return candidate
    }
    // 对于绝对路径，检查是否存在
    if (existsSync(candidate)) {
      return candidate
    }
  }

  // 最终 fallback：使用 python（Windows 和 POSIX 都支持）
  return 'python'
}

export class AgentGateway {
  constructor(
    private readonly db: Database,
    private readonly onChunk?: (event: PythonStreamChunkEvent) => void,
  ) {}

  getAgentName(nodeId: WorkflowNodeId): string {
    return NODE_TO_AGENT[nodeId]
  }

  getNodeDefinition(nodeId: WorkflowNodeId): WorkflowNodeDefinition {
    const mapping = this.getAgentName(nodeId)
    const allNodes = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M']
    return {
      id: nodeId,
      agentType: mapping,
      judgeEnabled: true,
      rollbackTargets: allNodes.slice(0, allNodes.indexOf(nodeId) + 1) as WorkflowNodeId[],
      checkpointable: true,
      loopGroup: nodeId === 'A' || nodeId === 'B' || nodeId === 'C' ? 'book' : nodeId === 'D' ? 'volume' : 'chapter'
    }
  }

  async execute(nodeId: WorkflowNodeId, input: Record<string, unknown>): Promise<AgentCallResult> {
    const agentType = this.getAgentName(nodeId)
    return this.executeAgentType(agentType, {
      ...input,
      nodeId,
      streamType: nodeId === 'H' ? 'chapter_content' : 'agent_output',
    })
  }

  async executeAgentType(agentType: string, input: Record<string, unknown>): Promise<AgentCallResult> {
    const agentScript = this.getAgentScriptPath()
    const modelConfig = this.getModelConfigForAgent(agentType)
    const memorySnapshot = this.getMemorySnapshot(Number(input.projectId), agentType)

    const response = await this.callPythonAgent(agentScript, {
      ...input,
      agentType,
      modelConfig,
      agentProfile: modelConfig.agentProfile,
      allowedSkills: modelConfig.allowedSkills,
      styleProfile: modelConfig.styleProfile,
      verificationProfile: modelConfig.verificationProfile,
      memorySnapshot,
      streamMeta: {
        streamType: input.streamType ?? 'agent_output',
        projectId: input.projectId,
        chapterId: input.chapterId,
        volumeNumber: input.volumeNumber,
        chapterNumber: input.chapterNumber,
      },
    })

    return {
      success: !!response.success,
      output: response.result ?? null,
      qualityScore: response.qualityScore ?? 0,
      tokenUsage: response.tokenUsage ?? 0,
      error: response.error,
      metadata: response.metadata,
    }
  }

  private getAgentScriptPath(): string {
    // 跨平台路径处理：同时支持 POSIX (/backend) 和 Windows (\backend)
    const cwd = process.cwd()
    const projectRoot = cwd.replace(/[/\\]backend$/, '')
    return `${projectRoot}/agents/src/agents/run_agent.py`
  }

  private getModelConfigForAgent(agentType: string): {
    modelId: number | null;
    modelName: string;
    apiEndpoint: string;
    apiKey: string;
    maxTokens: number;
    allowedSkills: string[];
    styleProfile: AgentStyleProfile;
    verificationProfile: AgentVerificationProfile;
    agentProfile: Record<string, unknown>;
  } {
    return resolveAgentModelConfig(this.db, agentType)
  }

  private getMemorySnapshot(projectId: number, agentType: string): Record<string, unknown> {
    if (!projectId) {
      return {}
    }

    const row = this.db.prepare(`
      SELECT output_data
      FROM agent_memories
      WHERE project_id = ? AND agent_type = ?
      LIMIT 1
    `).get(projectId, agentType) as { output_data?: string } | null

    if (!row?.output_data) {
      return {}
    }

    try {
      return JSON.parse(row.output_data) as Record<string, unknown>
    } catch {
      return {}
    }
  }

  private async callPythonAgent(scriptPath: string, input: Record<string, unknown>): Promise<PythonAgentResponse> {
    return new Promise((resolve, reject) => {
      const timeoutMs = resolveAgentTimeoutMs()
      // 跨平台路径处理：同时支持 POSIX (/backend) 和 Windows (\backend)
      const cwd = process.cwd()
      const projectRoot = cwd.replace(/[/\\]backend$/, '')
      const pythonCmd = resolvePythonCommand(projectRoot)
      const env = {
        ...process.env,
        PYTHONPATH: `${projectRoot}/agents/src`
      }

      const pythonProcess = spawn(pythonCmd, [scriptPath], { cwd: process.cwd(), env })

      let stderr = ''
      let timedOut = false
      let resultPayload: PythonAgentResponse | null = null

      const parser = createPythonStreamParser((event) => {
        if (event.type === 'chunk') {
          this.onChunk?.(event)
          return
        }

        resultPayload = event.payload
      })

      const timeout = setTimeout(() => {
        timedOut = true
        pythonProcess.kill('SIGTERM')
      }, timeoutMs)

      pythonProcess.stdout.on('data', (data) => {
        parser.push(data.toString())
      })

      pythonProcess.stderr.on('data', (data) => {
        stderr += data.toString()
      })

      pythonProcess.on('close', (code) => {
        clearTimeout(timeout)
        if (timedOut) {
          reject(new Error(`Agent execution timed out after ${timeoutMs / 1000}s`))
          return
        }

        parser.finish()

        if (code === 0) {
          if (resultPayload) {
            resolve(resultPayload)
            return
          }

          reject(new Error('Failed to parse streamed agent output: missing result payload'))
        } else {
          reject(new Error(`Agent execution failed: ${stderr}`))
        }
      })

      pythonProcess.on('error', (error) => {
        clearTimeout(timeout)
        pythonProcess.kill('SIGTERM')  // 确保进程终止
        reject(new Error(`Failed to spawn Python process: ${error.message}`))
      })

      pythonProcess.stdin.write(JSON.stringify(input))
      pythonProcess.stdin.end()
    })
  }
}

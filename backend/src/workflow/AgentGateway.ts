import { spawn } from 'child_process'
import { existsSync } from 'fs'
import { Database } from 'bun:sqlite'
import type { WorkflowNodeId, WorkflowNodeDefinition } from './runtime.js'
import type { AgentCallResult } from '../models/Workflow.js'
import {
  normalizeAgentModelConfig,
  type AgentStyleProfile,
  type AgentVerificationProfile,
} from './agentModelConfig.js'
import { createPythonStreamParser, type PythonStreamChunkEvent } from './pythonStreamProtocol.js'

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
}

function resolvePythonCommand(projectRoot: string): string {
  const configuredPython = process.env.AGENTS_PYTHON
  if (configuredPython) {
    return configuredPython
  }

  const candidates = [
    `${projectRoot}/agents/.venv/bin/python3`,
    `${projectRoot}/agents/venv/bin/python3`,
    '/usr/bin/python3',
    'python3'
  ]

  for (const candidate of candidates) {
    if (candidate === 'python3' || existsSync(candidate)) {
      return candidate
    }
  }

  return 'python3'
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
    return {
      id: nodeId,
      agentType: mapping,
      judgeEnabled: true,
      rollbackTargets: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'].slice(0, ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'].indexOf(nodeId) + 1) as WorkflowNodeId[],
      checkpointable: true,
      loopGroup: nodeId === 'A' || nodeId === 'B' || nodeId === 'C' ? 'book' : nodeId === 'D' ? 'volume' : 'chapter'
    }
  }

  async execute(nodeId: WorkflowNodeId, input: Record<string, unknown>): Promise<AgentCallResult> {
    const agentType = this.getAgentName(nodeId)
    const agentScript = this.getAgentScriptPath()
    const modelConfig = this.getModelConfigForAgent(agentType)
    const memorySnapshot = this.getMemorySnapshot(Number(input.projectId), agentType)

    const response = await this.callPythonAgent(agentScript, {
      ...input,
      agentType,
      nodeId,
      modelConfig,
      agentProfile: modelConfig.agentProfile,
      allowedSkills: modelConfig.allowedSkills,
      styleProfile: modelConfig.styleProfile,
      verificationProfile: modelConfig.verificationProfile,
      memorySnapshot,
      streamMeta: {
        streamType: nodeId === 'H' ? 'chapter_content' : 'agent_output',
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
    const projectRoot = process.cwd().replace('/backend', '')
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
    const settingsRow = this.db.prepare('SELECT value FROM settings WHERE key = ?').get('models') as any

    let modelName = ''
    if (settingsRow) {
      try {
        const modelsConfig = normalizeAgentModelConfig(JSON.parse(settingsRow.value))
        modelName = modelsConfig[agentType as keyof typeof modelsConfig]?.modelName || ''
      } catch {
        modelName = ''
      }
    }

    if (!modelName) {
      throw new Error(`Model not configured for ${agentType}. Missing field: ${agentType}`)
    }

    const modelRow = this.db.prepare(`
      SELECT id, model_name, api_endpoint, api_key_ref, max_context_tokens
      FROM available_models WHERE model_name = ? LIMIT 1
    `).get(modelName) as any

    if (!modelRow) {
      throw new Error(`Model '${modelName}' not found in available_models table.`)
    }

    const runtimeProfile = normalizeAgentModelConfig(JSON.parse(settingsRow?.value || '{}'))[agentType as keyof ReturnType<typeof normalizeAgentModelConfig>]

    return {
      modelId: modelRow.id,
      modelName: modelRow.model_name,
      apiEndpoint: modelRow.api_endpoint,
      apiKey: deobfuscateApiKey(modelRow.api_key_ref),
      maxTokens: modelRow.max_context_tokens,
      allowedSkills: runtimeProfile?.allowedSkills || [],
      styleProfile: runtimeProfile?.styleProfile || {},
      verificationProfile: runtimeProfile?.verificationProfile || {},
      agentProfile: {
        name: agentType,
        preferredModel: modelRow.model_name,
        skills: runtimeProfile?.allowedSkills || [],
        memoryProfile: runtimeProfile?.memoryProfile || {},
        styleProfile: runtimeProfile?.styleProfile || {},
        verificationProfile: runtimeProfile?.verificationProfile || {},
        improvementProfile: runtimeProfile?.improvementProfile || {},
      },
    }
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
      const timeoutMs = parseInt(process.env.AGENT_TIMEOUT_MS || '120000', 10)
      const projectRoot = process.cwd().replace('/backend', '')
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
        reject(new Error(`Failed to spawn Python process: ${error.message}`))
      })

      pythonProcess.stdin.write(JSON.stringify(input))
      pythonProcess.stdin.end()
    })
  }
}

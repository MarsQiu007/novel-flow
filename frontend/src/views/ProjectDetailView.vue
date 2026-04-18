<template>
  <div class="project-detail page-shell">
    <!-- 标题栏 -->
    <ProjectHeader
      :project="project"
      :can-pause-workflow="canPauseWorkflow"
      :can-resume-workflow="canResumeWorkflow"
      :workflow-action-loading="workflowActionLoading"
      @go-back="goBack"
      @pause-workflow="pauseWorkflow"
      @resume-workflow="resumeWorkflow"
      @open-chat="showChatDialog = true"
    />

    <div :class="['project-workbench', { 'project-workbench--agents-expanded': activeTab === 'agents' }]">
      <main class="editor-main">
        <section class="editor-main__surface editor-surface manuscript-stage">
          <div class="manuscript-stage__header">
            <div>
              <p class="manuscript-stage__eyebrow">{{ manuscriptEyebrow }}</p>
              <h2>{{ manuscriptTitle }}</h2>
              <p class="manuscript-stage__description">{{ manuscriptDescription }}</p>
            </div>
            <button
              v-if="showChapterDialog"
              @click="closeChapterDialog"
              class="btn-text manuscript-stage__close"
            >
              收起正文
            </button>
          </div>

          <div class="manuscript-stage__body">
            <!-- Agent Main Panel -->
            <ProjectAgentMainPanel
              v-if="activeTab === 'agents'"
              :workflow-state="workflowState"
              :workflow-overview="workflowOverview"
              :agents="agents"
              :workflow-nodes="workflowNodes"
              :workflow-node-groups="workflowNodeGroups"
              :workflow-stage-meta="workflowStageMeta"
              :workflow-cycle-display="workflowCycleDisplay"
              :running-workflow-nodes="runningWorkflowNodes"
              :completed-node-count="completedNodeCount"
              :total-node-calls="totalNodeCalls"
            />

            <!-- Character Main Panel -->
            <div v-else-if="activeTab === 'characters'" class="character-main-panel">
              <div v-if="showCharactersLoading" class="loading">人物加载中...</div>
              <div v-else-if="selectedCharacter" class="character-detail panel-surface">
                <div class="character-detail__header">
                  <div>
                    <p class="character-detail__eyebrow">人物卡片</p>
                    <h2>{{ selectedCharacter.name }}</h2>
                    <p class="character-detail__type">{{ getProjectCharacterTypeLabel(selectedCharacter.characterType) }}</p>
                  </div>
                  <span v-if="selectedCharacter.qualityScore" class="character-detail__quality">
                    质量 {{ selectedCharacter.qualityScore }}/100
                  </span>
                </div>

                <div class="character-detail__body editor-copy">
                  <p>{{ selectedCharacter.profile }}</p>
                </div>
              </div>
              <div v-else class="manuscript-empty editor-copy">
                <p class="manuscript-empty__lead">当前还没有可展示的人物卡片。</p>
                <p>右侧人物列表加载完成后，点击任意角色即可在这里查看完整信息。</p>
              </div>
            </div>

            <!-- Chapter Viewer -->
            <ProjectChapterViewer
              v-else-if="showChapterDialog"
              :selected-chapter="selectedChapter"
              :selected-chapter-content="selectedChapterContent"
              :loading-chapter-content="loadingChapterContent"
              :chapter-content-error="chapterContentError"
              :chapter-streaming-buffer="chapterStreamingBuffer"
              @close="closeChapterDialog"
            />

            <!-- Outline Content -->
            <div v-else-if="showOutlineLoading" class="loading">大纲加载中...</div>
            <div v-else-if="outline" class="outline-content outline-content--main manuscript-surface editor-copy">
              <div class="outline-section">
                <h3>主线剧情</h3>
                <div class="outline-text outline-text--markdown" v-html="renderMarkdown(outline.mainPlot)"></div>
              </div>
              <div class="outline-section">
                <h3>世界观设定</h3>
                <div class="outline-text outline-text--markdown" v-html="renderMarkdown(outline.worldSetting)"></div>
              </div>
              <div class="outline-meta">
                <span>卷数: {{ outline.volumeCount }}</span>
                <span>章节: {{ outline.totalChapters }}</span>
                <span>质量: {{ outline.qualityScore }}/100</span>
              </div>
            </div>

            <!-- Empty State -->
            <div v-else class="manuscript-empty editor-copy">
              <p class="manuscript-empty__lead">
                {{ outlinePending ? '大纲仍在生成中，右侧工具栏会持续刷新状态。' : '当前还没有可展开的正文。' }}
              </p>
              <p>
                你可以先在右侧查看 Agent 进度、章节计划与人物设定；章节生成完成后，点击章节即可在这里进入阅读视图。
              </p>
            </div>
          </div>
        </section>
      </main>

      <aside class="editor-sidebar">
        <div class="editor-sidebar__stack">
          <!-- Workflow Progress -->
          <ProjectWorkflowProgress
            :workflow-state="workflowState"
            :workflow-step-runtime-label="workflowStepRuntimeLabel"
            :workflow-cycle-display="workflowCycleDisplay"
            :chapter-loop-timeline="chapterLoopTimeline"
          />

          <!-- Sidebar Tabs -->
          <ProjectSidebarTabs
            :active-tab="activeTab"
            :tabs="tabs"
            :current-agent-node="currentAgentNode"
            :recent-workflow-nodes="recentWorkflowNodes"
            :upcoming-workflow-nodes="upcomingWorkflowNodes"
            :validation-issues="workflowState?.validationIssues ?? []"
            :current-workflow-updated-label="currentWorkflowUpdatedLabel"
            :overall-progress="workflowState?.progress ?? workflowOverview?.progress ?? currentAgentNode?.progress ?? 0"
            :quality-score="currentAgent?.qualityScore ?? workflowOverview?.lastQualityScore ?? null"
            :reason="workflowState?.reason ?? undefined"
            :outline="outline"
            :show-outline-loading="showOutlineLoading"
            :outline-pending="outlinePending"
            :characters="characters"
            :show-characters-loading="showCharactersLoading"
            :selected-character="selectedCharacter"
            :grouped-characters="groupedCharacters"
            :chapters="chapters"
            :show-chapters-loading="showChaptersLoading"
            :selected-chapter="selectedChapter"
            :show-chapter-dialog="showChapterDialog"
            :grouped-chapters="groupedChapters"
            :workflow-state="workflowState"
            :project="project"
            @change-tab="activeTab = $event"
            @select-character="selectCharacter"
            @open-chapter="openChapter"
            @scroll-to-outline-section="scrollToOutlineSection"
          />

          <!-- Chat Panel -->
          <ProjectChatPanel
            v-if="showChatDialog"
            :chat-messages="chatMessages"
            :pending-revision-plan="pendingRevisionPlan"
            :applying-revision-plan="applyingRevisionPlan"
            @close="showChatDialog = false"
            @send-chat="handleSendChat"
            @dismiss-revision-plan="dismissRevisionPlan"
            @apply-revision-plan="applyRevisionPlan"
          />
        </div>
      </aside>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch, nextTick } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useProjectStore } from '@/stores/project'
import { useAgentStore, type WorkflowStatus } from '@/stores/agent'
import { api, ApiError } from '@/utils/api'
import { getAgentLabel, getAgentNameForStep } from '@/utils/workflow'
import { renderMarkdown } from '@/utils/markdown'
import { getProjectCharacterTypeLabel } from './projectDetailFormatting'
import type { Project, Outline, Character, Chapter, ChapterContent } from '@/types'
import { resolveManuscriptPresentation } from './projectDetailManuscript'
import {
  formatProjectDateTime,
} from './projectDetailFormatting'
import {
  buildChapterLoopTimeline,
  buildWorkflowCycleDisplay,
  buildWorkflowNodes,
  buildWorkflowNodeGroups,
  resolveWorkflowStepRuntimeLabel,
  selectCurrentWorkflowNode,
  selectRecentWorkflowNodes,
  selectUpcomingWorkflowNodes,
  type WorkflowBlueprintNode,
  type WorkflowPanelNode,
  type WorkflowStageKey,
} from './projectDetailWorkflow'
import {
  buildGroupedChapters,
  buildGroupedCharacters,
  determineChapterSelectionDecision,
  interpretChapterContentError,
  normalizeLegacyOutline,
  normalizeChapterContent,
  prepareChapterOpenState,
  resolveSelectedCharacter,
} from './projectDetailContent'
import {
  appendChatChunkToState,
  finalizeChatStreamState,
  createInitialChapterContent,
  appendChapterChunkToState,
  buildDisplayedChapterText,
  finalizeChapterStreamState,
  createStreamingHandlerBinder,
  type ChatChunkPayload,
  type ChatCompletePayload,
  type ChapterChunkPayload,
  type ChapterCompletePayload,
} from './projectDetailStreaming'
import {
  shouldLoadInitialOutline,
  deriveInitialOutlinePending,
  isSameWorkflowTick,
  planWorkflowSideEffects,
} from './projectDetailOrchestration'
import {
  ProjectHeader,
  ProjectWorkflowProgress,
  ProjectAgentMainPanel,
  ProjectChapterViewer,
  ProjectSidebarTabs,
  ProjectChatPanel,
} from './projectDetail'
import type { RevisionPlan, WorkflowOverview } from './projectDetail/types'

const route = useRoute()
const router = useRouter()
const projectStore = useProjectStore()
const agentStore = useAgentStore()
const projectId = Number(route.params.id)

const project = computed(() => projectStore.currentProject)
const agents = computed(() => agentStore.agents)
const workflowActionLoading = ref(false)

const isOutlineReady = computed(() => {
  const state = workflowState.value
  if (!state || state.projectId !== projectId) {
    return false
  }

  return state.currentStep >= 2 || state.status === 'completed'
})

function fallbackWorkflowState(current: Project | null): WorkflowStatus | null {
  if (!current?.workflowStatus) {
    return null
  }

  return {
    projectId: current.id,
    currentStep: current.workflowStep ?? 0,
    status: current.workflowStatus,
    progress: current.workflowProgress ?? 0,
    reason: current.workflowReason,
    updatedAt: current.workflowUpdatedAt ?? current.updatedAt,
  }
}

const workflowState = computed<WorkflowStatus | null>(() => {
  const liveState = agentStore.workflowStatus
  if (liveState && liveState.projectId === projectId && liveState.status !== 'connected') {
    return liveState
  }

  return fallbackWorkflowState(project.value)
})

const workflowCycleDisplay = computed(() => buildWorkflowCycleDisplay({
  currentVolumeNumber: workflowState.value?.currentVolumeNumber ?? project.value?.workflowCurrentVolumeNumber ?? workflowOverview.value?.currentVolumeNumber ?? null,
  currentChapterNumber: workflowState.value?.currentChapterNumber ?? project.value?.workflowCurrentChapterNumber ?? workflowOverview.value?.currentChapterNumber ?? null,
  currentVolumeChapterTarget: workflowState.value?.currentVolumeChapterTarget ?? project.value?.workflowCurrentVolumeChapterTarget ?? workflowOverview.value?.currentVolumeChapterTarget ?? null,
  totalVolumes: workflowState.value?.totalVolumes ?? project.value?.workflowTotalVolumes ?? workflowOverview.value?.totalVolumes ?? null,
  totalChaptersGenerated: workflowState.value?.totalChaptersGenerated ?? project.value?.workflowTotalChaptersGenerated ?? workflowOverview.value?.totalChaptersGenerated ?? null,
  totalChaptersTarget: workflowState.value?.totalChaptersTarget ?? project.value?.workflowTotalChaptersTarget ?? workflowOverview.value?.totalChaptersTarget ?? null,
}))

const workflowStepRuntimeLabel = computed(() => {
  const context = {
    currentVolumeNumber: workflowState.value?.currentVolumeNumber ?? project.value?.workflowCurrentVolumeNumber ?? workflowOverview.value?.currentVolumeNumber ?? null,
    currentChapterNumber: workflowState.value?.currentChapterNumber ?? project.value?.workflowCurrentChapterNumber ?? workflowOverview.value?.currentChapterNumber ?? null,
    currentVolumeChapterTarget: workflowState.value?.currentVolumeChapterTarget ?? project.value?.workflowCurrentVolumeChapterTarget ?? workflowOverview.value?.currentVolumeChapterTarget ?? null,
    totalVolumes: workflowState.value?.totalVolumes ?? project.value?.workflowTotalVolumes ?? workflowOverview.value?.totalVolumes ?? null,
  }
  return resolveWorkflowStepRuntimeLabel(workflowState.value?.currentStep, context)
})

const chapterLoopTimeline = computed(() => buildChapterLoopTimeline(workflowState.value?.currentStep, workflowState.value?.reason))

const canPauseWorkflow = computed(() => {
  const status = workflowState.value?.status ?? project.value?.workflowStatus
  return status === 'running' || project.value?.status === 'in_progress'
})

const canResumeWorkflow = computed(() => {
  const status = workflowState.value?.status ?? project.value?.workflowStatus
  return status === 'paused' || status === 'failed' || status === 'rollback'
})

const activeTab = ref('agents')
const tabs = [
  { id: 'agents', label: '🤖 Agent状态' },
  { id: 'outline', label: '📖 大纲' },
  { id: 'characters', label: '👥 人物' },
  { id: 'chapters', label: '📚 章节' }
]

const workflowOverview = ref<WorkflowOverview | null>(null)

const workflowNodeBlueprints: WorkflowBlueprintNode[] = [
  { nodeId: 'A', step: 1, stage: 'book', agentName: getAgentNameForStep(1), label: getAgentLabel(getAgentNameForStep(1)), hint: '生成主线与最初的大纲骨架。' },
  { nodeId: 'B', step: 2, stage: 'book', agentName: getAgentNameForStep(2), label: getAgentLabel(getAgentNameForStep(2)), hint: '建立阵营关系和核心冲突。' },
  { nodeId: 'C', step: 3, stage: 'book', agentName: getAgentNameForStep(3), label: getAgentLabel(getAgentNameForStep(3)), hint: '补齐主要角色与人物弧线。' },
  { nodeId: 'D', step: 4, stage: 'volume', agentName: getAgentNameForStep(4), label: getAgentLabel(getAgentNameForStep(4)), hint: '规划卷级结构和阶段节奏。' },
  { nodeId: 'E', step: 5, stage: 'chapter', agentName: getAgentNameForStep(5), label: getAgentLabel(getAgentNameForStep(5)), hint: '拆出章节目标与情节节点。' },
  { nodeId: 'F', step: 6, stage: 'chapter', agentName: getAgentNameForStep(6), label: getAgentLabel(getAgentNameForStep(6)), hint: '刷新世界设定，避免上下文漂移。' },
  { nodeId: 'G', step: 7, stage: 'chapter', agentName: getAgentNameForStep(7), label: getAgentLabel(getAgentNameForStep(7)), hint: '校准人物状态和行为一致性。' },
  { nodeId: 'H', step: 8, stage: 'chapter', agentName: getAgentNameForStep(8), label: getAgentLabel(getAgentNameForStep(8)), hint: '输出正文并完成当前章节创作。' },
  { nodeId: 'I', step: 9, stage: 'chapter', agentName: getAgentNameForStep(9), label: getAgentLabel(getAgentNameForStep(9)), hint: '优化情节结构和叙事节奏。' },
  { nodeId: 'J', step: 10, stage: 'chapter', agentName: getAgentNameForStep(10), label: getAgentLabel(getAgentNameForStep(10)), hint: '检查并统一文风与表达方式。' },
  { nodeId: 'K', step: 11, stage: 'chapter', agentName: getAgentNameForStep(11), label: getAgentLabel(getAgentNameForStep(11)), hint: '校验人物行为与设定的一致性。' },
  { nodeId: 'L', step: 12, stage: 'chapter', agentName: getAgentNameForStep(12), label: getAgentLabel(getAgentNameForStep(12)), hint: '润色文字，提升阅读体验。' },
  { nodeId: 'M', step: 13, stage: 'chapter', agentName: getAgentNameForStep(13), label: getAgentLabel(getAgentNameForStep(13)), hint: '最终审核，确认章节质量达标。' },
]

const workflowStageMeta: Record<WorkflowStageKey, { label: string; description: string }> = {
  book: { label: '全书搭建', description: '先把故事骨架、世界与角色立住。' },
  volume: { label: '卷级编排', description: '把宏观结构拆成卷级推进。' },
  chapter: { label: '章节落地', description: '在章节循环里持续生成并修正正文。' },
}

const completedStepCounts = computed<Record<string, number>>(() => {
  return (workflowOverview.value?.completedSteps ?? []).reduce<Record<string, number>>((counts, nodeId) => {
    counts[nodeId] = (counts[nodeId] ?? 0) + 1
    return counts
  }, {})
})

const workflowNodes = computed<WorkflowPanelNode[]>(() => {
  return buildWorkflowNodes({
    blueprintNodes: workflowNodeBlueprints,
    currentStep: workflowState.value?.currentStep ?? workflowOverview.value?.currentStepNumber ?? 0,
    workflowStatus: workflowState.value?.status,
    workflowProgress: workflowState.value?.progress,
    completedStepCounts: completedStepCounts.value,
    agents: agents.value.map((agent) => ({
      name: agent.name,
      status: agent.status,
      progress: agent.progress,
    })),
  })
})

const workflowNodeGroups = computed(() => {
  return buildWorkflowNodeGroups(workflowNodes.value, workflowStageMeta)
})

const runningWorkflowNodes = computed(() => workflowNodes.value.filter((node) => node.isRunning))
const completedNodeCount = computed(() => workflowNodes.value.filter((node) => node.status === 'completed').length)
const totalNodeCalls = computed(() => workflowNodes.value.reduce((sum, node) => sum + node.callCount, 0))

const currentAgentNode = computed(() => {
  return selectCurrentWorkflowNode(workflowNodes.value)
})

const currentAgent = computed(() => {
  if (!currentAgentNode.value) {
    return null
  }

  return agents.value.find((agent) => agent.name === currentAgentNode.value?.agentName) ?? null
})

const recentWorkflowNodes = computed(() => {
  return selectRecentWorkflowNodes(workflowNodes.value)
})

const upcomingWorkflowNodes = computed(() => {
  return selectUpcomingWorkflowNodes(
    workflowNodes.value,
    currentAgentNode.value?.step ?? workflowState.value?.currentStep ?? 0,
  )
})

const currentWorkflowUpdatedLabel = computed(() => {
  const updatedAt = workflowState.value?.updatedAt ?? workflowOverview.value?.lastUpdated
  return updatedAt ? formatProjectDateTime(updatedAt) : '等待更新'
})

const outline = ref<Outline | null>(null)
const characters = ref<Character[]>([])
const chapters = ref<Chapter[]>([])
const loadingOutline = ref(false)
const loadingCharacters = ref(false)
const loadingChapters = ref(false)
const showChapterDialog = ref(false)

const groupedCharacters = computed(() => {
  return buildGroupedCharacters(characters.value)
})
const groupedChapters = computed(() => {
  return buildGroupedChapters(chapters.value)
})
const selectedChapter = ref<Chapter | null>(null)
const selectedChapterContent = ref<ChapterContent | null>(null)
const selectedCharacter = ref<Character | null>(null)
const loadingChapterContent = ref(false)
const chapterContentError = ref('')
const outlinePending = ref(false)
const outlineRetryCount = ref(0)
const outlineRetryTimer = ref<number | null>(null)

const OUTLINE_RETRY_DELAY = 3000
const MAX_OUTLINE_RETRIES = 20
const OUTLINE_FETCH_DEBOUNCE_MS = 800

let lastOutlineLoadAt = 0
let pendingForcedOutlineReload = false

const showOutlineLoading = computed(() => loadingOutline.value && !outline.value)
const showCharactersLoading = computed(() => loadingCharacters.value && characters.value.length === 0)
const showChaptersLoading = computed(() => loadingChapters.value && chapters.value.length === 0)

function isWorkflowActive(status?: string): boolean {
  return status === 'running' || status === 'rollback'
}

function isOutlinePendingStatus(status?: string): boolean {
  return status === 'connected' || status === 'pending' || isWorkflowActive(status)
}

function isOutlineExpectedToBeReady(status?: string): boolean {
  return isWorkflowActive(status) || status === 'completed'
}

function clearOutlineRetryTimer() {
  if (outlineRetryTimer.value === null) {
    return
  }

  window.clearTimeout(outlineRetryTimer.value)
  outlineRetryTimer.value = null
}

function scheduleOutlineRetry(projectId: number) {
  clearOutlineRetryTimer()

  const status = workflowState.value?.status ?? project.value?.workflowStatus
  if (!isOutlineExpectedToBeReady(status)) {
    outlinePending.value = isOutlinePendingStatus(status)
    return
  }

  if (outlineRetryCount.value >= MAX_OUTLINE_RETRIES) {
    outlinePending.value = false
    return
  }

  outlineRetryTimer.value = window.setTimeout(() => {
    outlineRetryTimer.value = null
    void loadOutline(projectId)
  }, OUTLINE_RETRY_DELAY)
}

const showChatDialog = ref(false)
const chatMessages = ref<Array<{ id: number; role: string; content: string }>>([])
const pendingRevisionPlan = ref<RevisionPlan | null>(null)
const applyingRevisionPlan = ref(false)
const activeChatStreamId = ref<string | null>(null)
const activeChatMessageId = ref<number | null>(null)
const chapterStreamAnchor = ref<HTMLElement | null>(null)
const chapterStreamingBuffer = ref('')
const displayedChapterText = ref('')
const isChapterStreaming = ref(false)

const CHAPTER_REFRESH_DEBOUNCE_MS = 1200
let chapterRefreshTimer: ReturnType<typeof setTimeout> | null = null
let chapterStreamFlushTimer: ReturnType<typeof setTimeout> | null = null
let registeredSocket: { on: Function; off: Function } | null = null
let streamingDetach: (() => void) | null = null

async function loadWorkflowOverview(projectId: number) {
  try {
    workflowOverview.value = await api.get(`/api/novels/${projectId}/status`, {
      silentErrorStatuses: [404],
    }) as WorkflowOverview
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      workflowOverview.value = null
      return
    }

    console.error('Failed to load workflow overview:', error)
  }
}

function cancelChapterStreamFlush() {
  if (!chapterStreamFlushTimer) {
    return
  }

  clearTimeout(chapterStreamFlushTimer)
  chapterStreamFlushTimer = null
}

function syncDisplayedChapterText() {
  displayedChapterText.value = buildDisplayedChapterText(
    selectedChapterContent.value,
    chapterStreamingBuffer.value,
  )
}

function scheduleChapterStreamFlush() {
  if (chapterStreamFlushTimer) {
    return
  }

  chapterStreamFlushTimer = setTimeout(() => {
    chapterStreamFlushTimer = null
    syncDisplayedChapterText()
    void nextTick(() => {
      chapterStreamAnchor.value?.scrollIntoView({ block: 'end', behavior: 'smooth' })
    })
  }, 80)
}

const manuscriptEyebrow = computed(() => {
  return resolveManuscriptPresentation({
    activeTab: activeTab.value as 'agents' | 'outline' | 'characters' | 'chapters',
    selectedCharacterName: selectedCharacter.value?.name,
    selectedChapterName: selectedChapter.value?.name,
    hasOutline: !!outline.value,
  }).eyebrow
})

const manuscriptTitle = computed(() => {
  return resolveManuscriptPresentation({
    activeTab: activeTab.value as 'agents' | 'outline' | 'characters' | 'chapters',
    selectedCharacterName: selectedCharacter.value?.name,
    selectedChapterName: selectedChapter.value?.name,
    hasOutline: !!outline.value,
  }).title
})

const manuscriptDescription = computed(() => {
  return resolveManuscriptPresentation({
    activeTab: activeTab.value as 'agents' | 'outline' | 'characters' | 'chapters',
    selectedCharacterName: selectedCharacter.value?.name,
    selectedChapterName: selectedChapter.value?.name,
    hasOutline: !!outline.value,
  }).description
})

onMounted(async () => {
  // 初始化WebSocket
  agentStore.initializeWebSocket()
  agentStore.joinProject(projectId)
  registerStreamingListeners(agentStore.socket)

  // 加载项目详情
  try {
    await projectStore.fetchProject(projectId)
  } catch (error) {
    console.error('Failed to fetch project:', error)
  }

  void loadWorkflowOverview(projectId)

  const initialWorkflow = workflowState.value
  agentStore.syncAgentsFromWorkflow(initialWorkflow)

  if (shouldLoadInitialOutline({ workflowState: initialWorkflow, projectId, outlineReady: isOutlineReady.value })) {
    void loadOutline(projectId)
  } else {
    outline.value = null
    outlinePending.value = deriveInitialOutlinePending(initialWorkflow?.status)
  }

  // 加载其他数据
  loadCharacters(projectId)
  loadChapters(projectId)
})

onUnmounted(() => {
  if (chapterRefreshTimer) {
    clearTimeout(chapterRefreshTimer)
    chapterRefreshTimer = null
  }
  cancelChapterStreamFlush()
  clearOutlineRetryTimer()
  unregisterStreamingListeners()
  agentStore.leaveProject()
  agentStore.resetAgents()
  workflowOverview.value = null
})

watch(() => agentStore.socket, (socket) => {
  registerStreamingListeners(socket)
})

watch(isOutlineReady, (ready) => {
  if (ready && !outline.value && !loadingOutline.value) {
    void loadOutline(projectId)
  }
})

watch(
  () => [workflowState.value?.currentStep, workflowState.value?.status, workflowState.value?.nodeId] as const,
  () => {
    void loadWorkflowOverview(projectId)
  },
  { immediate: true },
)

watch(workflowState, async (state, previous) => {
  if (!state || state.projectId !== projectId) {
    return
  }

  if (isSameWorkflowTick(previous, state)) {
    return
  }

  const sideEffects = planWorkflowSideEffects({
    state,
    previous,
    hasOutline: !!outline.value,
  })

  if (sideEffects.syncAgents) {
    agentStore.syncAgentsFromWorkflow(state)
  }

  if (sideEffects.reloadWorkflowOverview) {
    void loadWorkflowOverview(projectId)
  }

  outlinePending.value = sideEffects.outlinePending

  if (sideEffects.reloadOutline) {
    await loadOutline(projectId)
  }

  if (sideEffects.reloadCharacters) {
    await loadCharacters(projectId)
  }

  if (sideEffects.scheduleChapterRefresh) {
    scheduleChapterRefresh()
  }

  if (sideEffects.completionRefresh) {
    cancelScheduledChapterRefresh()
    await Promise.all([
      loadOutline(projectId, { force: true }),
      loadCharacters(projectId),
      loadChapters(projectId),
      refreshProject(),
    ])
  }
})

async function loadOutline(projectId: number, options: { force?: boolean } = {}) {
  const force = options.force ?? false

  if (loadingOutline.value) {
    pendingForcedOutlineReload = pendingForcedOutlineReload || force
    return
  }

  const now = Date.now()
  if (!force && now - lastOutlineLoadAt < OUTLINE_FETCH_DEBOUNCE_MS) {
    return
  }

  lastOutlineLoadAt = now

  const workflowStatus = workflowState.value?.status ?? project.value?.workflowStatus
  const shouldSilentNotFound = !isOutlineExpectedToBeReady(workflowStatus)

  loadingOutline.value = true
  try {
    outline.value = await api.get(`/api/projects/${projectId}/outline`, {
      silentErrorStatuses: shouldSilentNotFound ? [404] : []
    })
    outlinePending.value = false
    outlineRetryCount.value = 0
    clearOutlineRetryTimer()
  } catch (error: any) {
    if (error instanceof ApiError && error.status === 404) {
      try {
        const legacyOutline = await api.get(`/api/outlines/${projectId}`, {
          silentErrorStatuses: shouldSilentNotFound ? [404] : []
        })
        outline.value = normalizeLegacyOutline(legacyOutline)
        outlinePending.value = false
        outlineRetryCount.value = 0
        clearOutlineRetryTimer()
      } catch (legacyError: any) {
        if (legacyError instanceof ApiError && legacyError.status === 404) {
          if (!outline.value) {
            outline.value = null
          }
          outlinePending.value = isOutlinePendingStatus(workflowStatus) || isOutlineExpectedToBeReady(workflowStatus)
          outlineRetryCount.value += 1
          scheduleOutlineRetry(projectId)
        } else {
          outlinePending.value = false
          clearOutlineRetryTimer()
          console.error('Failed to load outline from fallback endpoint:', legacyError)
        }
      }
    } else {
      outlinePending.value = false
      clearOutlineRetryTimer()
      console.error('Failed to load outline:', error)
    }
  } finally {
    loadingOutline.value = false

    if (pendingForcedOutlineReload) {
      pendingForcedOutlineReload = false
      void loadOutline(projectId, { force: true })
    }
  }
}

async function loadCharacters(projectId: number) {
  loadingCharacters.value = true
  try {
    const nextCharacters = await api.get(`/api/projects/${projectId}/characters`) as Character[]
    characters.value = nextCharacters
    selectedCharacter.value = resolveSelectedCharacter(nextCharacters, selectedCharacter.value?.id)
  } catch (error: any) {
    if (error instanceof ApiError && error.status === 404) {
      if (characters.value.length === 0) {
        characters.value = []
      }
      selectedCharacter.value = null
    } else {
      console.error('Failed to load characters:', error)
    }
  } finally {
    loadingCharacters.value = false
  }
}

function selectCharacter(character: Character) {
  selectedCharacter.value = character
}

async function loadChapters(projectId: number) {
  loadingChapters.value = true
  try {
    const nextChapters = await api.get(`/api/projects/${projectId}/chapters`) as Chapter[]
    const previousSelected = selectedChapter.value
    chapters.value = nextChapters

    const decision = determineChapterSelectionDecision({
      nextChapters,
      previousSelected,
      activeTab: activeTab.value,
      previousShowChapterDialog: showChapterDialog.value,
    })

    selectedChapter.value = decision.selectedChapter
    showChapterDialog.value = decision.showChapterDialog
    chapterContentError.value = decision.chapterContentError

    if (decision.selectedChapterContentShouldBeCleared) {
      selectedChapterContent.value = null
    }

    if (decision.shouldLoadChapterContent && decision.targetChapterIdToLoad != null) {
      void loadChapterContent(decision.targetChapterIdToLoad)
    }
  } catch (error: any) {
    if (error instanceof ApiError && error.status === 404) {
      if (chapters.value.length === 0) {
        chapters.value = []
      }
    } else {
      console.error('Failed to load chapters:', error)
    }
  } finally {
    loadingChapters.value = false
  }
}

async function openChapter(chapter: Chapter) {
  selectedChapter.value = chapter
  showChapterDialog.value = true
  selectedChapterContent.value = null
  chapterStreamingBuffer.value = ''
  displayedChapterText.value = ''
  const nextState = prepareChapterOpenState(chapter)
  isChapterStreaming.value = nextState.isChapterStreaming
  chapterContentError.value = nextState.chapterContentError

  if (nextState.isChapterStreaming) {
    return
  }

  await loadChapterContent(chapter.id)
}

function closeChapterDialog() {
  showChapterDialog.value = false
  selectedChapter.value = null
  selectedChapterContent.value = null
  chapterStreamingBuffer.value = ''
  displayedChapterText.value = ''
  isChapterStreaming.value = false
  chapterContentError.value = ''
}

async function loadChapterContent(chapterId: number) {
  loadingChapterContent.value = true
  chapterContentError.value = ''

  try {
    const raw = await api.get(`/api/chapters/${chapterId}`)
    selectedChapterContent.value = normalizeChapterContent(raw)
    chapterStreamingBuffer.value = ''
    syncDisplayedChapterText()
  } catch (error: any) {
    selectedChapterContent.value = null
    displayedChapterText.value = ''
    chapterContentError.value = interpretChapterContentError(error)
    if (!(error instanceof ApiError && error.status === 404)) {
      console.error('Failed to load chapter content:', error)
    }
  } finally {
    loadingChapterContent.value = false
  }
}

function goBack() {
  agentStore.disconnectWebSocket()
  projectStore.clearCurrentProject()
  router.push('/bookshelf')
}

function scrollToOutlineSection(section: 'mainPlot' | 'worldSetting') {
  const mainContent = document.querySelector('.editor-main')
  if (!mainContent) return

  const headings = Array.from(mainContent.querySelectorAll<HTMLElement>('h3'))
  const keyword = section === 'mainPlot' ? '主线剧情' : '世界观设定'
  const targetHeading = headings.find((heading) => (heading.textContent || '').includes(keyword))

  if (targetHeading) {
    targetHeading.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
}

async function refreshProject() {
  const freshProject = await projectStore.fetchProject(projectId)
  projectStore.syncProject(freshProject)
}

async function pauseWorkflow() {
  if (workflowActionLoading.value) return

  workflowActionLoading.value = true
  try {
    await api.post(`/api/projects/${projectId}/workflow/pause`, { reason: '用户手动暂停' })
    await refreshProject()
  } catch (error) {
    console.error('Pause workflow failed:', error)
    alert('暂停工作流失败，请稍后重试')
  } finally {
    workflowActionLoading.value = false
  }
}

async function resumeWorkflow() {
  if (workflowActionLoading.value) return

  workflowActionLoading.value = true
  try {
    await api.post(`/api/projects/${projectId}/workflow/resume`, {})
    await refreshProject()
  } catch (error) {
    console.error('Resume workflow failed:', error)
    alert('恢复工作流失败，请稍后重试')
  } finally {
    workflowActionLoading.value = false
  }
}

function scheduleChapterRefresh() {
  cancelScheduledChapterRefresh()
  chapterRefreshTimer = setTimeout(() => {
    chapterRefreshTimer = null
    void loadChapters(projectId)
  }, CHAPTER_REFRESH_DEBOUNCE_MS)
}

function cancelScheduledChapterRefresh() {
  if (!chapterRefreshTimer) {
    return
  }

  clearTimeout(chapterRefreshTimer)
  chapterRefreshTimer = null
}

let messageId = 0

function nextMessageId() {
  messageId += 1
  return messageId
}

function appendChatChunk(payload: ChatChunkPayload) {
  const nextState = appendChatChunkToState({
    projectId,
    activeChatStreamId: activeChatStreamId.value,
    activeChatMessageId: activeChatMessageId.value,
    chatMessages: chatMessages.value,
  }, payload, nextMessageId)

  activeChatStreamId.value = nextState.activeChatStreamId
  activeChatMessageId.value = nextState.activeChatMessageId
  chatMessages.value = nextState.chatMessages
}

function finalizeChatStream(payload: ChatCompletePayload) {
  const nextState = finalizeChatStreamState({
    projectId,
    activeChatStreamId: activeChatStreamId.value,
    activeChatMessageId: activeChatMessageId.value,
    chatMessages: chatMessages.value,
  }, payload, nextMessageId)

  activeChatStreamId.value = nextState.activeChatStreamId
  activeChatMessageId.value = nextState.activeChatMessageId
  chatMessages.value = nextState.chatMessages
}

function dismissRevisionPlan() {
  pendingRevisionPlan.value = null
}

async function applyRevisionPlan() {
  if (!pendingRevisionPlan.value || applyingRevisionPlan.value) {
    return
  }

  applyingRevisionPlan.value = true
  try {
    await api.post(`/api/projects/${projectId}/workflow/apply-revision-plan`, {
      plan: pendingRevisionPlan.value,
    })

    chatMessages.value.push({
      id: ++messageId,
      role: 'agent',
      content: `已应用修订计划：${pendingRevisionPlan.value.summary}`,
    })
    pendingRevisionPlan.value = null
    await refreshProject()
  } catch (error) {
    console.error('Apply revision plan failed:', error)
    alert('应用修订计划失败，请稍后重试')
  } finally {
    applyingRevisionPlan.value = false
  }
}

function appendChapterChunk(payload: ChapterChunkPayload) {
  const nextState = appendChapterChunkToState({
    projectId,
    selectedChapter: selectedChapter.value,
    showChapterDialog: showChapterDialog.value,
    loadingChapterContent: loadingChapterContent.value,
    chapterContentError: chapterContentError.value,
    isChapterStreaming: isChapterStreaming.value,
    selectedChapterContent: selectedChapterContent.value,
    chapterStreamingBuffer: chapterStreamingBuffer.value,
  }, payload, createInitialChapterContent, scheduleChapterStreamFlush)

  loadingChapterContent.value = nextState.loadingChapterContent
  chapterContentError.value = nextState.chapterContentError
  isChapterStreaming.value = nextState.isChapterStreaming
  selectedChapterContent.value = nextState.selectedChapterContent
  chapterStreamingBuffer.value = nextState.chapterStreamingBuffer
}

async function finalizeChapterStream(payload: ChapterCompletePayload) {
  cancelChapterStreamFlush()

  const nextState = finalizeChapterStreamState({
    projectId,
    selectedChapter: selectedChapter.value,
    isChapterStreaming: isChapterStreaming.value,
    chapterStreamingBuffer: chapterStreamingBuffer.value,
  }, payload)

  chapterStreamingBuffer.value = nextState.chapterStreamingBuffer
  isChapterStreaming.value = nextState.isChapterStreaming

  if (!selectedChapter.value || nextState === undefined) {
    return
  }

  const sameChapter = payload.chapterId
    ? selectedChapter.value.id === payload.chapterId
    : selectedChapter.value.volumeNumber === payload.volumeNumber && selectedChapter.value.chapterNumber === payload.chapterNumber

  if (!sameChapter || payload.projectId !== projectId) {
    return
  }

  await loadChapterContent(selectedChapter.value.id)
  await loadChapters(projectId)
}

function registerStreamingListeners(socket: { on: Function; off: Function } | null) {
  if (!socket || socket === registeredSocket) {
    return
  }

  unregisterStreamingListeners()
  registeredSocket = socket
  streamingDetach = createStreamingHandlerBinder(socket, {
    onChatChunk: appendChatChunk,
    onChatComplete: finalizeChatStream,
    onChapterChunk: appendChapterChunk,
    onChapterComplete: finalizeChapterStream,
  })
}

function unregisterStreamingListeners() {
  if (!registeredSocket) {
    return
  }

  streamingDetach?.()
  streamingDetach = null
  registeredSocket = null
}

async function handleSendChat(message: string) {
  const projectId = Number(route.params.id)
  const userMessage = {
    id: ++messageId,
    role: 'user',
    content: message
  }

  chatMessages.value.push(userMessage)
  activeChatStreamId.value = null
  activeChatMessageId.value = ++messageId
  chatMessages.value.push({
    id: activeChatMessageId.value,
    role: 'agent',
    content: '',
  })

  try {
    const data = await api.post(`/api/projects/${projectId}/chat`, {
      message: message,
      history: chatMessages.value.slice(-10).map(m => ({
        role: m.role === 'agent' ? 'assistant' : m.role,
        content: m.content
      }))
    })

    pendingRevisionPlan.value = data.revisionPlan ?? null

    finalizeChatStream({
      projectId,
      streamId: data.streamId || activeChatStreamId.value || `chat-fallback-${Date.now()}`,
      message: data.response,
      timestamp: data.timestamp || Date.now(),
    })
  } catch (error) {
    console.error('Chat error:', error)
    finalizeChatStream({
      projectId,
      streamId: activeChatStreamId.value || `chat-error-${Date.now()}`,
      message: '抱歉，发生了错误。请稍后重试。',
      timestamp: Date.now(),
      error: '抱歉，发生了错误。请稍后重试。',
    })
  }
}
</script>

<style scoped>
.page-shell {
  display: grid;
  gap: 1rem;
}

.project-detail {
  max-width: 100%;
}

.project-workbench {
  display: grid;
  grid-template-columns: minmax(0, 1.55fr) minmax(320px, 0.82fr);
  gap: 1rem;
  align-items: start;
}

.project-workbench--agents-expanded {
  grid-template-columns: minmax(0, 1.9fr) minmax(280px, 0.58fr);
}

.editor-main,
.editor-sidebar {
  min-width: 0;
}

.editor-sidebar {
  position: sticky;
  top: 1rem;
}

.editor-sidebar__stack {
  display: grid;
  gap: 0.9rem;
}

.editor-sidebar__panel {
  width: 100%;
  min-width: 0;
}

.editor-main__surface {
  min-height: 720px;
  padding: 1.25rem;
}

.manuscript-stage {
  display: flex;
  flex-direction: column;
  gap: 1.2rem;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.015), rgba(255, 255, 255, 0.01));
}

.manuscript-stage__header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 1rem;
  padding: 0.2rem 0.2rem 0.9rem;
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
}

.manuscript-stage__eyebrow {
  margin: 0 0 0.3rem;
  color: var(--text-tertiary);
  font-size: 0.76rem;
  letter-spacing: 0.1em;
  text-transform: uppercase;
}

.manuscript-stage__header h2 {
  margin: 0;
  font-size: var(--heading-page);
  font-weight: var(--font-weight-semibold);
  line-height: 1.28;
}

.manuscript-stage__description {
  margin: 0.5rem 0 0;
  max-width: 62ch;
  color: var(--text-secondary);
  font-size: var(--text-ui);
  line-height: 1.75;
}

.manuscript-stage__close {
  flex-shrink: 0;
  padding-top: 0.2rem;
}

.manuscript-stage__body {
  flex: 1;
  min-height: 0;
}

.manuscript-empty {
  max-width: 60ch;
  margin: 0 auto;
  padding: 5rem 0 3rem;
  color: var(--text-secondary);
}

.manuscript-empty__lead {
  margin-bottom: 0.8rem;
  color: var(--text-primary);
  font-family: var(--font-display);
  font-size: 1.2rem;
}

.character-main-panel {
  height: 100%;
}

.character-detail {
  display: grid;
  gap: 1.1rem;
  height: 100%;
  padding: 1.2rem;
}

.character-detail__header {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
  align-items: flex-start;
  padding-bottom: 0.9rem;
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
}

.character-detail__eyebrow {
  margin: 0 0 0.35rem;
  color: var(--text-tertiary);
  font-size: 0.8rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.character-detail__header h2 {
  margin: 0;
  font-family: var(--font-display);
  color: var(--text-primary);
}

.character-detail__type {
  margin: 0.45rem 0 0;
  color: var(--text-secondary);
}

.character-detail__quality {
  flex-shrink: 0;
  padding: 0.4rem 0.7rem;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.04);
  color: var(--text-primary);
  font-size: 0.82rem;
}

.character-detail__body {
  max-width: 70ch;
  line-height: 1.9;
  color: var(--text-secondary);
}

.character-detail__body p {
  margin: 0;
  white-space: pre-wrap;
}

.panel-surface {
  padding: 1rem;
  border-radius: var(--radius-xl);
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(255, 255, 255, 0.02);
}

.manuscript-surface {
  max-width: 74ch;
  margin: 0 auto;
  padding: 1.6rem 1.8rem;
}

.editor-copy {
  color: var(--text-secondary);
}

/* Outline */
.outline-content {
  min-width: 0;
  gap: 1rem;
}

.outline-content--main {
  padding-top: 0.5rem;
  width: 100%;
  max-width: min(74ch, 100%);
}

.outline-content h2 {
  margin: 0 0 0.75rem 0;
}

.outline-section {
  margin-bottom: 1.15rem;
}

.outline-section h3 {
  margin: 0 0 0.5rem 0;
  color: var(--text-primary);
}

.outline-text {
  color: var(--text-secondary);
  line-height: 1.8;
  font-family: var(--font-display);
  font-size: 1.06rem;
}

.outline-text--markdown {
  white-space: normal;
  min-width: 0;
  overflow-wrap: anywhere;
  word-break: break-word;
}

.outline-text--markdown :deep(pre) {
  max-width: 100%;
  overflow-x: auto;
  white-space: pre;
  box-sizing: border-box;
}

.outline-text--markdown :deep(code) {
  max-width: 100%;
  box-sizing: border-box;
  word-break: break-word;
}

.outline-text--markdown :deep(img),
.outline-text--markdown :deep(table) {
  max-width: 100%;
}

.outline-text--markdown :deep(table) {
  display: block;
  overflow-x: auto;
}

.outline-text--markdown :deep(h1),
.outline-text--markdown :deep(h2),
.outline-text--markdown :deep(h3) {
  color: var(--text-primary);
  margin: 1em 0 0.5em;
  font-weight: 600;
}

.outline-text--markdown :deep(h2) {
  font-size: 1.1em;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
  padding-bottom: 0.3em;
}

.outline-text--markdown :deep(h3) {
  font-size: 1em;
}

.outline-text--markdown :deep(ul),
.outline-text--markdown :deep(ol) {
  margin: 0.5em 0;
  padding-left: 1.5em;
}

.outline-text--markdown :deep(li) {
  margin: 0.3em 0;
  line-height: 1.7;
}

.outline-text--markdown :deep(strong) {
  color: var(--text-primary);
  font-weight: 600;
}

.outline-text--markdown :deep(p) {
  margin: 0.5em 0;
}

.outline-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
  color: var(--text-tertiary);
  font-size: 0.875rem;
}

.loading, .empty-state {
  text-align: center;
  padding: 2.2rem 1rem;
  color: var(--text-secondary);
}

@media (max-width: 980px) {
  .project-workbench {
    grid-template-columns: 1fr;
  }

  .editor-sidebar {
    position: static;
  }

  .editor-main__surface {
    min-height: 0;
  }
}
</style>
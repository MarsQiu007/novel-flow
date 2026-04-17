<template>
  <div class="chat-panel chat-dialog editor-sidebar__panel" @click.stop>
    <div class="chat-header">
      <h2>与 Agent 对话</h2>
      <button @click="$emit('close')" class="btn-close">×</button>
    </div>
    <div class="chat-messages">
      <div v-for="msg in chatMessages" :key="msg.id" :class="['message', msg.role]">
        <div class="message-content">{{ msg.content }}</div>
      </div>
    </div>
    <div class="chat-input">
      <textarea
        v-model="chatInput"
        placeholder="输入您的要求，例如：修改主角性格、调整剧情走向..."
        @keydown.enter.ctrl="sendChat"
      ></textarea>
      <button @click="sendChat" :disabled="!chatInput.trim()" class="btn-send">
        发送
      </button>
    </div>

    <div v-if="pendingRevisionPlan" class="chat-revision-plan">
      <div class="chat-revision-plan__header">
        <div>
          <strong>检测到修订请求</strong>
          <p>{{ pendingRevisionPlan.summary }}</p>
        </div>
        <span class="chat-revision-plan__scope">{{ revisionScopeLabelMap[pendingRevisionPlan.scope] }}</span>
      </div>

      <div class="chat-revision-plan__meta">
        <span>目标节点：{{ pendingRevisionPlan.targetNodeId }}</span>
        <span>改动类型：{{ revisionChangeTypeLabelMap[pendingRevisionPlan.changeType] }}</span>
        <span v-if="pendingRevisionPlan.startChapterNumber">起始章节：第{{ pendingRevisionPlan.startChapterNumber }}章</span>
      </div>

      <ul class="chat-revision-plan__steps">
        <li v-for="(step, index) in pendingRevisionPlan.execution.steps" :key="`revision-step-${index}`">
          {{ step }}
        </li>
      </ul>

      <div class="chat-revision-plan__actions">
        <button class="btn btn-secondary" :disabled="applyingRevisionPlan" @click="$emit('dismissRevisionPlan')">
          稍后处理
        </button>
        <button class="btn btn-primary" :disabled="applyingRevisionPlan" @click="$emit('applyRevisionPlan')">
          {{ applyingRevisionPlan ? '应用中...' : '应用修订计划' }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import type { RevisionPlan } from './types'

interface ChatMessage {
  id: number
  role: string
  content: string
}

interface Props {
  chatMessages: ChatMessage[]
  pendingRevisionPlan: RevisionPlan | null
  applyingRevisionPlan: boolean
}

const props = defineProps<Props>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'sendChat', message: string): void
  (e: 'dismissRevisionPlan'): void
  (e: 'applyRevisionPlan'): void
}>()

const chatInput = ref('')

const revisionChangeTypeLabelMap: Record<RevisionPlan['changeType'], string> = {
  outline: '大纲',
  character: '人物',
  world: '世界观',
  plot: '剧情走向',
  chapter: '章节',
}

const revisionScopeLabelMap: Record<RevisionPlan['scope'], string> = {
  project: '全局修订',
  volume: '卷级修订',
  chapter: '章节修订',
}

function sendChat() {
  if (!chatInput.value.trim()) return
  emit('sendChat', chatInput.value.trim())
  chatInput.value = ''
}
</script>

<style scoped>
.chat-dialog {
  width: min(680px, 92vw);
  height: 80vh;
  display: flex;
  flex-direction: column;
  background: rgba(24, 26, 31, 0.98);
}

.chat-panel {
  width: 100%;
  min-height: 420px;
  height: 520px;
}

.chat-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.85rem 1rem;
  border-bottom: 1px solid var(--border-light);
}

.chat-header h2 {
  margin: 0;
  font-size: var(--heading-section);
  font-weight: var(--font-weight-semibold);
}

.btn-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2rem;
  height: 2rem;
  border-radius: 999px;
  cursor: pointer;
  color: var(--text-secondary);
  transition: background var(--transition-base), color var(--transition-base);
}

.btn-close:hover {
  color: var(--text-primary);
  background: rgba(255, 255, 255, 0.04);
}

.chat-messages {
  flex: 1;
  overflow-y: auto;
  padding: 0.9rem 1rem;
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
}

.message {
  max-width: 72%;
  padding: 0.62rem 0.86rem;
  border-radius: 0.95rem;
  line-height: 1.72;
  font-size: var(--text-ui);
}

.message.user {
  align-self: flex-end;
  background: rgba(255, 255, 255, 0.05);
  color: var(--text-primary);
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.message.agent {
  align-self: flex-start;
  background: rgba(255, 255, 255, 0.03);
  color: var(--text-primary);
  border: 1px solid rgba(255, 255, 255, 0.04);
}

.chat-input {
  padding: 0.85rem 1rem;
  border-top: 1px solid var(--border-light);
  display: flex;
  gap: 0.55rem;
}

.chat-input textarea {
  flex: 1;
  resize: none;
  font-family: inherit;
  min-height: 88px;
}

.btn-send {
  padding: 0.72rem 1rem;
  background: var(--color-primary);
  color: #111418;
  border-radius: 0.85rem;
  cursor: pointer;
  font-weight: var(--font-weight-semibold);
  transition: opacity var(--transition-fast), transform var(--transition-fast), background var(--transition-base);
}

.btn-send:hover:not(:disabled) {
  transform: translateY(-1px);
  background: var(--primary-hover);
}

.btn-send:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.chat-revision-plan {
  display: grid;
  gap: 0.75rem;
  margin-top: 0.85rem;
  padding: 0.85rem 0.9rem;
  border-radius: 0.95rem;
  background: rgba(255, 255, 255, 0.025);
  border: 1px solid rgba(255, 255, 255, 0.06);
}

.chat-revision-plan__header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 0.75rem;
}

.chat-revision-plan__header p {
  margin: 0.24rem 0 0;
  color: var(--text-secondary);
  font-size: 0.9rem;
  line-height: 1.6;
}

.chat-revision-plan__scope {
  display: inline-flex;
  align-items: center;
  padding: 0.24rem 0.58rem;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.04);
  color: var(--text-secondary);
  font-size: 0.78rem;
}

.chat-revision-plan__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  color: var(--text-secondary);
  font-size: 0.82rem;
}

.chat-revision-plan__steps {
  margin: 0;
  padding-left: 1.1rem;
  color: var(--text-secondary);
  font-size: 0.88rem;
  line-height: 1.7;
}

.chat-revision-plan__actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.6rem;
}
</style>
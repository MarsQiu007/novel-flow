<template>
  <div class="directory-browser">
    <div class="browser-header">
      <div class="browser-header__actions">
        <button @click="goHome" class="btn btn-secondary btn-sm" :disabled="currentPath === homePath">主目录</button>
        <button @click="goUp" class="btn btn-secondary btn-sm" :disabled="!parentPath">上一级</button>
        <button @click="showCreateDialog" class="btn btn-primary btn-sm">新建文件夹</button>
      </div>
      <div class="current-path">{{ currentPath }}</div>
    </div>

    <div class="browser-content">
      <div v-if="isLoading" class="loading">目录加载中...</div>

      <div v-else-if="error" class="error">{{ error }}</div>

      <div v-else class="directories-list">
        <button
          v-for="dir in directories"
          :key="dir.path"
          type="button"
          class="directory-item"
          :class="{ disabled: !dir.isAccessible, selected: dir.path === selectedPath }"
          @click="selectDirectory(dir)"
        >
          <span class="icon">📁</span>
          <span class="name">{{ dir.name }}</span>
          <span v-if="!dir.isAccessible" class="lock">只读</span>
        </button>

        <div v-if="directories.length === 0" class="empty">当前目录下没有可访问的子目录。</div>
      </div>
    </div>

    <div class="browser-footer">
      <div class="selected-path">
        <label for="selectedPath">当前路径</label>
        <input
          id="selectedPath"
          v-model="selectedPath"
          type="text"
          placeholder="点击上方目录，或手动输入路径"
          class="path-input"
        />
      </div>
      <div class="actions">
        <button @click="validatePath" class="btn btn-secondary btn-sm">检查路径</button>
        <button @click="confirmSelection" class="btn btn-primary btn-sm" :disabled="!selectedPath">使用此目录</button>
      </div>
    </div>

    <div v-if="showCreate" class="dialog-overlay" @click.self="cancelCreate">
      <div class="create-dialog directory-create-dialog">
        <div class="directory-create-dialog__header">
          <div>
            <p class="directory-create-dialog__eyebrow">目录管理</p>
            <h3>新建文件夹</h3>
          </div>
        </div>
        <div class="create-form">
          <label for="newDirectoryName">文件夹名称</label>
          <input
            id="newDirectoryName"
            v-model="newDirName"
            type="text"
            placeholder="输入文件夹名称"
            @keyup.enter="createDirectory"
            ref="createInput"
          />
          <p class="create-hint">将在 {{ currentPath }} 中创建。</p>
        </div>
        <div class="create-actions">
          <button @click="cancelCreate" class="btn btn-secondary">取消</button>
          <button @click="createDirectory" class="btn btn-primary" :disabled="!newDirName || isCreating">
            {{ isCreating ? '创建中...' : '创建' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, nextTick } from 'vue'
import { useSettingsStore } from '@/stores/settings'
import { api } from '@/utils/api'

interface Directory {
  name: string
  path: string
  isAccessible: boolean
}

const emit = defineEmits<{
  (e: 'select', path: string): void
  (e: 'cancel'): void
}>()

const settingsStore = useSettingsStore()

const currentPath = ref('')
const parentPath = ref<string | null>(null)
const homePath = ref('')
const directories = ref<Directory[]>([])
const selectedPath = ref('')
const isLoading = ref(false)
const error = ref<string | null>(null)

const showCreate = ref(false)
const newDirName = ref('')
const isCreating = ref(false)
const createInput = ref<HTMLInputElement | null>(null)

onMounted(async () => {
  selectedPath.value = settingsStore.output.defaultDirectory || ''
  await browseDirectory(undefined)
})

async function browseDirectory(path?: string) {
  isLoading.value = true
  error.value = null

  try {
    const data = await api.post('/api/filesystem/browse', { path })

    currentPath.value = data.currentPath
    parentPath.value = data.parentPath
    homePath.value = data.homePath
    directories.value = data.directories

    if (!selectedPath.value) {
      selectedPath.value = currentPath.value
    }
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Unknown error'
    console.error('Error browsing directory:', err)
  } finally {
    isLoading.value = false
  }
}

async function goHome() {
  await browseDirectory(homePath.value)
}

async function goUp() {
  if (parentPath.value) {
    await browseDirectory(parentPath.value)
  }
}

function selectDirectory(dir: Directory) {
  if (!dir.isAccessible) {
    return
  }

  browseDirectory(dir.path)
  selectedPath.value = dir.path
}

async function validatePath() {
  if (!selectedPath.value) {
    return
  }

  isLoading.value = true

  try {
    const result = await api.post('/api/filesystem/validate', { path: selectedPath.value })

    if (result.valid && result.writable) {
      alert(`✅ 路径可用且可写${result.exists ? '' : '，首次使用时会自动创建目录。'}`)
    } else {
      alert(`❌ 路径校验失败：${result.error || '目录不可写'}`)
    }
  } catch (err) {
    alert(`❌ 校验失败：${err instanceof Error ? err.message : '未知错误'}`)
  } finally {
    isLoading.value = false
  }
}

function confirmSelection() {
  emit('select', selectedPath.value)
}

function showCreateDialog() {
  showCreate.value = true
  newDirName.value = ''
  nextTick(() => {
    createInput.value?.focus()
  })
}

function cancelCreate() {
  showCreate.value = false
  newDirName.value = ''
}

async function createDirectory() {
  if (!newDirName.value || isCreating.value) {
    return
  }

  isCreating.value = true

  try {
    const result = await api.post('/api/filesystem/create', {
      parentPath: currentPath.value,
      dirName: newDirName.value,
    })

    if (result.success) {
      await browseDirectory(currentPath.value)
      selectedPath.value = result.path
      showCreate.value = false
      newDirName.value = ''
    } else {
      alert(`创建失败：${result.error || '未知错误'}`)
    }
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : '未知错误'
    alert(`❌ 创建目录失败：${errorMsg}`)
  } finally {
    isCreating.value = false
  }
}
</script>

<style scoped>
.directory-browser {
  display: grid;
  gap: 0.95rem;
  background: transparent;
}

.browser-header {
  display: grid;
  gap: 0.75rem;
}

.browser-header__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.current-path {
  padding: 0.7rem 0.85rem;
  background: rgba(255, 255, 255, 0.02);
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 0.95rem;
  font-size: var(--text-ui);
  color: var(--text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  font-family: var(--font-mono);
}

.browser-content {
  min-height: 260px;
  max-height: 400px;
  overflow-y: auto;
  padding: 0.75rem;
  background: rgba(255, 255, 255, 0.015);
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 1rem;
}

.directories-list {
  display: grid;
  gap: 0.35rem;
}

.directory-item {
  display: flex;
  align-items: center;
  gap: 0.55rem;
  width: 100%;
  padding: 0.68rem 0.72rem;
  border-radius: 0.95rem;
  cursor: pointer;
  transition: border-color var(--transition-base), background var(--transition-base), transform var(--transition-fast);
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid transparent;
  color: inherit;
  text-align: left;
}

.directory-item:hover:not(.disabled) {
  transform: translateY(-1px);
  background: rgba(255, 255, 255, 0.05);
  border-color: rgba(216, 200, 178, 0.16);
}

.directory-item.selected {
  background: rgba(216, 200, 178, 0.08);
  border-color: rgba(216, 200, 178, 0.22);
}

.directory-item.disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.icon {
  font-size: 1rem;
}

.name {
  flex: 1;
  font-size: var(--text-ui);
}

.lock {
  color: var(--text-muted);
  font-size: var(--text-note);
}

.browser-footer {
  display: grid;
  gap: 0.8rem;
  padding-top: 0.95rem;
  border-top: 1px solid var(--border-light);
}

.selected-path {
  display: grid;
  gap: 0.45rem;
}

.selected-path label {
  color: var(--text-primary);
  font-size: var(--text-ui);
  font-weight: var(--font-weight-semibold);
}

.path-input {
  font-family: var(--font-mono);
}

.actions {
  display: flex;
  gap: 0.5rem;
  justify-content: flex-end;
}

.directory-create-dialog {
  width: min(440px, 92vw);
  padding: 1.1rem;
}

.directory-create-dialog__header {
  padding-bottom: 0.85rem;
  border-bottom: 1px solid var(--border-light);
}

.directory-create-dialog__eyebrow {
  color: var(--text-muted);
  font-size: 0.74rem;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.directory-create-dialog h3 {
  margin: 0.25rem 0 0;
  font-size: var(--heading-section);
  font-weight: var(--font-weight-semibold);
}

.create-form {
  display: grid;
  gap: 0.45rem;
  padding-top: 1rem;
}

.create-form label {
  color: var(--text-primary);
  font-size: var(--text-ui);
  font-weight: var(--font-weight-semibold);
}

.create-hint {
  color: var(--text-muted);
  font-size: var(--text-note);
  font-family: var(--font-mono);
}

.create-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.6rem;
  padding-top: 1rem;
}

@media (max-width: 720px) {
  .actions,
  .create-actions {
    flex-direction: column;
  }
}
</style>

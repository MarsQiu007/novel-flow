<template>
  <div class="directory-browser">
    <div class="browser-header">
      <button @click="goHome" class="btn-home" :disabled="currentPath === homePath">
        🏠 Home
      </button>
      <button @click="goUp" class="btn-up" :disabled="!parentPath">
        ⬆️ Up
      </button>
      <button @click="showCreateDialog" class="btn-create">
        📁 New Folder
      </button>
      <div class="current-path">{{ currentPath }}</div>
    </div>

    <div class="browser-content">
      <div v-if="isLoading" class="loading">Loading...</div>

      <div v-else-if="error" class="error">{{ error }}</div>

      <div v-else class="directories-list">
        <div
          v-for="dir in directories"
          :key="dir.path"
          class="directory-item"
          :class="{ disabled: !dir.isAccessible, selected: dir.path === selectedPath }"
          @click="selectDirectory(dir)"
        >
          <span class="icon">📁</span>
          <span class="name">{{ dir.name }}</span>
          <span v-if="!dir.isAccessible" class="lock">🔒</span>
        </div>

        <div v-if="directories.length === 0" class="empty">
          No accessible directories found
        </div>
      </div>
    </div>

    <div class="browser-footer">
      <div class="selected-path">
        <label>Selected: </label>
        <input
          v-model="selectedPath"
          type="text"
          placeholder="Click a directory above or type path manually"
          class="path-input"
        />
      </div>
      <div class="actions">
        <button @click="validatePath" class="btn-validate">Validate</button>
        <button @click="confirmSelection" class="btn-confirm" :disabled="!selectedPath">
          Select
        </button>
      </div>
    </div>

    <!-- Create Directory Dialog -->
    <div v-if="showCreate" class="create-dialog-overlay" @click.self="cancelCreate">
      <div class="create-dialog">
        <h3>Create New Folder</h3>
        <div class="create-form">
          <label>Folder Name:</label>
          <input
            v-model="newDirName"
            type="text"
            placeholder="Enter folder name..."
            @keyup.enter="createDirectory"
            ref="createInput"
          />
          <p class="create-hint">Will be created in: {{ currentPath }}</p>
        </div>
        <div class="create-actions">
          <button @click="cancelCreate" class="btn-cancel">Cancel</button>
          <button @click="createDirectory" class="btn-create-confirm" :disabled="!newDirName || isCreating">
            {{ isCreating ? 'Creating...' : 'Create' }}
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

// Create directory state
const showCreate = ref(false)
const newDirName = ref('')
const isCreating = ref(false)
const createInput = ref<HTMLInputElement | null>(null)

onMounted(async () => {
  // Initialize with current output directory or home
  selectedPath.value = settingsStore.output.defaultDirectory || ''
  // Pass undefined explicitly, browseDirectory will handle it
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

    // Auto-select current path if browsing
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

  // Navigate into directory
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
      alert(`✅ Path is valid and writable!${result.exists ? '' : '\nNote: Directory will be created on first use.'}`)
    } else {
      alert(`❌ Path validation failed:\n${result.error || 'Not writable'}`)
    }
  } catch (err) {
    alert(`❌ Validation error: ${err instanceof Error ? err.message : 'Unknown error'}`)
  } finally {
    isLoading.value = false
  }
}

function confirmSelection() {
  emit('select', selectedPath.value)
}

// Create directory functions
function showCreateDialog() {
  showCreate.value = true
  newDirName.value = ''
  // Focus input after dialog appears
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
      dirName: newDirName.value
    })

    if (result.success) {
      // Refresh directory list
      await browseDirectory(currentPath.value)
      // Auto-select the newly created directory
      selectedPath.value = result.path
      // Close dialog
      showCreate.value = false
      newDirName.value = ''
    } else {
      alert(`Failed to create folder: ${result.error || 'Unknown error'}`)
    }
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : 'Unknown error'
    alert(`❌ Error creating folder: ${errorMsg}`)
  } finally {
    isCreating.value = false
  }
}
</script>

<style scoped>
.directory-browser {
  background: transparent;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 1.3rem;
  padding: 1.2rem;
}

.browser-header {
  display: flex;
  gap: 0.5rem;
  align-items: center;
  margin-bottom: 0.85rem;
  padding-bottom: 0.6rem;
  border-bottom: 1px solid var(--border-light);
}

.btn-home,
.btn-up,
.btn-create {
  padding: 0.42rem 0.85rem;
  border: 1px solid var(--border-light);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.05);
  color: var(--text-primary);
  cursor: pointer;
  transition: all 0.2s;
  font-size: 0.86rem;
}

.btn-home:hover:not(:disabled),
.btn-up:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.12);
  border-color: var(--border-medium);
}

.btn-create {
  background: var(--accent-gold);
  color: #111418;
  border-color: transparent;
}

.btn-create:hover {
  background: #e5edf7;
}

.btn-home:disabled,
.btn-up:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.current-path {
  flex: 1;
  padding: 0.5rem 0.75rem;
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 1rem;
  font-size: 0.9rem;
  color: var(--text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  font-family: monospace;
}

.browser-content {
  min-height: 250px;
  max-height: 400px;
  overflow-y: auto;
  padding: 0.65rem;
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 1rem;
}

.loading,
.error,
.empty {
  text-align: center;
  padding: 2rem;
  color: var(--text-muted);
}

.error {
  color: var(--color-error);
  background: rgba(255, 126, 132, 0.1);
  border-radius: 1rem;
}

.directories-list {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.directory-item {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.52rem;
  border-radius: 1rem;
  cursor: pointer;
  transition: all 0.2s;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid transparent;
}

.directory-item:hover:not(.disabled) {
  background: rgba(255, 255, 255, 0.09);
  border-color: rgba(255, 255, 255, 0.14);
}

.directory-item.selected {
  background: rgba(255, 255, 255, 0.04);
  color: var(--text-primary);
  border-color: rgba(255, 255, 255, 0.12);
}

.directory-item.disabled {
  opacity: 0.5;
  cursor: not-allowed;
  background: rgba(255, 255, 255, 0.03);
}

.icon {
  font-size: 1.1rem;
}

.name {
  flex: 1;
  font-size: 0.95rem;
}

.lock {
  font-size: 0.85rem;
}

.browser-footer {
  margin-top: 1rem;
  padding-top: 1rem;
  border-top: 1px solid var(--border-light);
}

.selected-path {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 0.6rem;
}

.selected-path label {
  font-weight: 600;
  color: var(--text-primary);
  font-size: 0.95rem;
}

.path-input {
  flex: 1;
  padding: 0.52rem 0.7rem;
  border: 1px solid var(--border-light);
  border-radius: 1rem;
  font-size: 0.95rem;
  background: var(--bg-input);
  color: var(--text-primary);
  caret-color: var(--accent-gold);
  font-family: monospace;
}

.path-input:focus {
  outline: none;
  border-color: var(--border-focus);
  color: var(--text-primary);
  caret-color: var(--accent-gold);
}

.actions {
  display: flex;
  gap: 0.5rem;
  justify-content: flex-end;
}

.btn-validate,
.btn-confirm {
  padding: 0.52rem 1rem;
  border-radius: 999px;
  font-size: 0.88rem;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-validate {
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid var(--border-light);
  color: var(--text-primary);
}

.btn-validate:hover {
  border-color: var(--border-medium);
  color: var(--text-primary);
}

.btn-confirm {
  background: var(--accent-gold);
  border: none;
  color: #111418;
}

.btn-confirm:hover:not(:disabled) {
  background: #e5edf7;
}

.btn-confirm:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

/* Create Directory Dialog */
.create-dialog-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1001;
}

.create-dialog {
  background: rgba(20, 24, 29, 0.98);
  border-radius: 1.5rem;
  padding: 1.5rem;
  min-width: 400px;
  max-width: 90%;
  box-shadow: 0 10px 40px rgba(0, 0, 0, 0.2);
}

.create-dialog h3 {
  margin: 0 0 1.1rem 0;
  color: var(--text-primary);
  font-size: 1.1rem;
}

.create-form {
  margin-bottom: 1.1rem;
}

.create-form label {
  display: block;
  margin-bottom: 0.5rem;
  font-weight: 600;
  color: var(--text-primary);
}

.create-form input {
  width: 100%;
  padding: 0.62rem 0.75rem;
  border: 1px solid var(--border-light);
  border-radius: 1rem;
  font-size: 1rem;
  background: var(--bg-input);
  color: var(--text-primary);
  caret-color: var(--accent-gold);
}

.create-form input:focus {
  outline: none;
  border-color: var(--border-focus);
}

.create-hint {
  margin-top: 0.5rem;
  font-size: 0.85rem;
  color: var(--text-muted);
  font-family: monospace;
}

.create-actions {
  display: flex;
  gap: 0.6rem;
  justify-content: flex-end;
}

.btn-cancel,
.btn-create-confirm {
  padding: 0.52rem 1.15rem;
  border-radius: 999px;
  font-size: 0.88rem;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-cancel {
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid var(--border-light);
  color: var(--text-primary);
}

.btn-cancel:hover {
  border-color: var(--border-medium);
}

.btn-create-confirm {
  background: var(--accent-gold);
  border: none;
  color: #111418;
}

.btn-create-confirm:hover:not(:disabled) {
  background: #e5edf7;
}

.btn-create-confirm:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
</style>

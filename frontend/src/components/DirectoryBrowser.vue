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
  background: white;
  border: 1px solid #ddd;
  border-radius: 8px;
  padding: 1.5rem;
}

.browser-header {
  display: flex;
  gap: 0.5rem;
  align-items: center;
  margin-bottom: 1rem;
  padding-bottom: 0.75rem;
  border-bottom: 2px solid #f0f0f0;
}

.btn-home,
.btn-up,
.btn-create {
  padding: 0.5rem 1rem;
  border: 1px solid #ddd;
  border-radius: 6px;
  background: white;
  cursor: pointer;
  transition: all 0.2s;
  font-size: 0.9rem;
}

.btn-home:hover:not(:disabled),
.btn-up:hover:not(:disabled) {
  background: #42b883;
  color: white;
  border-color: #42b883;
}

.btn-create {
  background: #42b883;
  color: white;
  border-color: #42b883;
}

.btn-create:hover {
  background: #3aa876;
  border-color: #3aa876;
}

.btn-home:disabled,
.btn-up:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.current-path {
  flex: 1;
  padding: 0.5rem 0.75rem;
  background: #f9f9f9;
  border: 1px solid #e0e0e0;
  border-radius: 6px;
  font-size: 0.9rem;
  color: #35495e;
  overflow: hidden;
  text-overflow: ellipsis;
  font-family: monospace;
}

.browser-content {
  min-height: 250px;
  max-height: 400px;
  overflow-y: auto;
  padding: 0.75rem;
  background: #fafafa;
  border: 1px solid #e0e0e0;
  border-radius: 6px;
}

.loading,
.error,
.empty {
  text-align: center;
  padding: 2rem;
  color: #888;
}

.error {
  color: #e74c3c;
  background: #fdf2f2;
  border-radius: 6px;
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
  padding: 0.6rem;
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.2s;
  background: white;
  border: 1px solid transparent;
}

.directory-item:hover:not(.disabled) {
  background: #f0f9f6;
  border-color: #42b883;
}

.directory-item.selected {
  background: #42b883;
  color: white;
  border-color: #42b883;
}

.directory-item.disabled {
  opacity: 0.5;
  cursor: not-allowed;
  background: #f5f5f5;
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
  margin-top: 1.25rem;
  padding-top: 1.25rem;
  border-top: 2px solid #f0f0f0;
}

.selected-path {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 0.75rem;
}

.selected-path label {
  font-weight: 600;
  color: #35495e;
  font-size: 0.95rem;
}

.path-input {
  flex: 1;
  padding: 0.6rem 0.75rem;
  border: 1px solid #ddd;
  border-radius: 6px;
  font-size: 0.95rem;
  background: white;
  color: #2c3e50;
  caret-color: #42b883;
  font-family: monospace;
}

.path-input:focus {
  outline: none;
  border-color: #42b883;
  color: #2c3e50;
  caret-color: #42b883;
}

.actions {
  display: flex;
  gap: 0.5rem;
  justify-content: flex-end;
}

.btn-validate,
.btn-confirm {
  padding: 0.6rem 1.25rem;
  border-radius: 6px;
  font-size: 0.95rem;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-validate {
  background: white;
  border: 1px solid #ddd;
  color: #666;
}

.btn-validate:hover {
  border-color: #42b883;
  color: #42b883;
}

.btn-confirm {
  background: #42b883;
  border: none;
  color: white;
}

.btn-confirm:hover:not(:disabled) {
  background: #3aa876;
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
  background: white;
  border-radius: 12px;
  padding: 2rem;
  min-width: 400px;
  max-width: 90%;
  box-shadow: 0 10px 40px rgba(0, 0, 0, 0.2);
}

.create-dialog h3 {
  margin: 0 0 1.5rem 0;
  color: #35495e;
  font-size: 1.25rem;
}

.create-form {
  margin-bottom: 1.5rem;
}

.create-form label {
  display: block;
  margin-bottom: 0.5rem;
  font-weight: 600;
  color: #35495e;
}

.create-form input {
  width: 100%;
  padding: 0.75rem;
  border: 1px solid #ddd;
  border-radius: 6px;
  font-size: 1rem;
  background: white;
  color: #2c3e50;
  caret-color: #42b883;
}

.create-form input:focus {
  outline: none;
  border-color: #42b883;
}

.create-hint {
  margin-top: 0.5rem;
  font-size: 0.85rem;
  color: #888;
  font-family: monospace;
}

.create-actions {
  display: flex;
  gap: 0.75rem;
  justify-content: flex-end;
}

.btn-cancel,
.btn-create-confirm {
  padding: 0.6rem 1.5rem;
  border-radius: 6px;
  font-size: 0.95rem;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-cancel {
  background: white;
  border: 1px solid #ddd;
  color: #666;
}

.btn-cancel:hover {
  border-color: #999;
}

.btn-create-confirm {
  background: #42b883;
  border: none;
  color: white;
}

.btn-create-confirm:hover:not(:disabled) {
  background: #3aa876;
}

.btn-create-confirm:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
</style>
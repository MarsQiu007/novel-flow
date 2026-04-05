<template>
  <div class="settings">
    <div class="settings-header">
      <button @click="goBack" class="btn-back">← 返回</button>
      <h1>全局设置</h1>
    </div>

    <div class="settings-content">
      <section class="settings-section">
        <h2>模型配置</h2>
        <p class="section-desc">选择生成内容时使用的AI模型</p>

        <div class="form-group">
          <label for="outlineModel">大纲模型</label>
          <select id="outlineModel" v-model="settings.outlineModel">
            <option value="qwen-long">通义千问-长文本</option>
            <option value="qwen-max">通义千问-Max</option>
            <option value="glm-5">智谱GLM-5</option>
          </select>
          <span class="hint">用于生成小说大纲和世界观设定</span>
        </div>

        <div class="form-group">
          <label for="characterModel">人物模型</label>
          <select id="characterModel" v-model="settings.characterModel">
            <option value="qwen-long">通义千问-长文本</option>
            <option value="qwen-max">通义千问-Max</option>
            <option value="glm-5">智谱GLM-5</option>
          </select>
          <span class="hint">用于生成人物设定和关系网络</span>
        </div>

        <div class="form-group">
          <label for="chapterModel">章节模型</label>
          <select id="chapterModel" v-model="settings.chapterModel">
            <option value="qwen-long">通义千问-长文本</option>
            <option value="qwen-max">通义千问-Max</option>
            <option value="glm-5">智谱GLM-5</option>
          </select>
          <span class="hint">用于生成章节内容</span>
        </div>

        <div class="form-group">
          <label for="reviewModel">审核模型</label>
          <select id="reviewModel" v-model="settings.reviewModel">
            <option value="qwen-max">通义千问-Max</option>
            <option value="glm-5">智谱GLM-5</option>
          </select>
          <span class="hint">用于质量检查和内容审核</span>
        </div>
      </section>

      <section class="settings-section">
        <h2>导出设置</h2>
        <p class="section-desc">配置默认导出格式和目录</p>

        <div class="form-group">
          <label for="defaultExportFormat">默认导出格式</label>
          <select id="defaultExportFormat" v-model="settings.defaultExportFormat">
            <option value="markdown">Markdown (.md)</option>
            <option value="txt">纯文本 (.txt)</option>
          </select>
        </div>

        <div class="form-group">
          <label for="defaultOutputDir">默认输出目录</label>
          <input
            id="defaultOutputDir"
            v-model="settings.defaultOutputDir"
            type="text"
            placeholder="/path/to/novels"
          />
          <span class="hint">新建项目时的默认输出目录</span>
        </div>
      </section>

      <div class="form-actions">
        <button @click="resetSettings" class="btn-secondary">重置默认</button>
        <button @click="saveSettings" class="btn-primary">保存设置</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { reactive } from 'vue'
import { useRouter } from 'vue-router'

const router = useRouter()

const defaultSettings = {
  outlineModel: 'qwen-long',
  characterModel: 'qwen-long',
  chapterModel: 'qwen-long',
  reviewModel: 'qwen-max',
  defaultExportFormat: 'markdown',
  defaultOutputDir: ''
}

const settings = reactive({ ...defaultSettings })

// Load saved settings from localStorage
const savedSettings = localStorage.getItem('novel-flow-settings')
if (savedSettings) {
  try {
    const parsed = JSON.parse(savedSettings)
    Object.assign(settings, parsed)
  } catch (e) {
    console.error('Failed to load settings:', e)
  }
}

function saveSettings() {
  localStorage.setItem('novel-flow-settings', JSON.stringify(settings))
  alert('设置已保存')
}

function resetSettings() {
  Object.assign(settings, defaultSettings)
  localStorage.removeItem('novel-flow-settings')
  alert('设置已重置')
}

function goBack() {
  router.push('/')
}
</script>

<style scoped>
.settings {
  max-width: 800px;
  margin: 0 auto;
  padding: 2rem;
}

.settings-header {
  display: flex;
  align-items: center;
  gap: 1rem;
  margin-bottom: 2rem;
}

.btn-back {
  background: none;
  border: none;
  color: #42b883;
  font-size: 1rem;
  cursor: pointer;
  padding: 0.5rem;
  transition: color 0.2s;
}

.btn-back:hover {
  color: #35495e;
}

h1 {
  color: #35495e;
  margin: 0;
}

h2 {
  color: #35495e;
  margin-bottom: 0.5rem;
}

.settings-content {
  background: #f9f9f9;
  padding: 2rem;
  border-radius: 12px;
}

.settings-section {
  margin-bottom: 2.5rem;
}

.section-desc {
  color: #888;
  font-size: 0.9rem;
  margin-bottom: 1.5rem;
}

.form-group {
  margin-bottom: 1.5rem;
}

.form-group label {
  display: block;
  margin-bottom: 0.5rem;
  font-weight: 600;
  color: #35495e;
}

.form-group input,
.form-group select {
  width: 100%;
  padding: 0.75rem;
  border: 1px solid #ddd;
  border-radius: 6px;
  font-size: 1rem;
  transition: border-color 0.2s;
  background: white;
}

.form-group input:focus,
.form-group select:focus {
  outline: none;
  border-color: #42b883;
}

.hint {
  display: block;
  margin-top: 0.5rem;
  font-size: 0.85rem;
  color: #888;
}

.form-actions {
  display: flex;
  gap: 1rem;
  justify-content: flex-end;
  margin-top: 2rem;
  padding-top: 2rem;
  border-top: 1px solid #ddd;
}

.btn-secondary,
.btn-primary {
  padding: 0.75rem 2rem;
  border-radius: 6px;
  font-size: 1rem;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-secondary {
  background: white;
  border: 1px solid #ddd;
  color: #666;
}

.btn-secondary:hover {
  border-color: #999;
}

.btn-primary {
  background: #42b883;
  border: none;
  color: white;
}

.btn-primary:hover {
  background: #3aa876;
}
</style>
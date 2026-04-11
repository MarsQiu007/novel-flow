<template>
  <div class="outline-sidebar">
    <div class="outline-sidebar__header">
      <h2>大纲概览</h2>
    </div>

    <div class="outline-toc__stats">
      <div class="outline-stat">
        <span class="outline-stat__value">{{ outline.volumeCount }}</span>
        <span class="outline-stat__label">卷</span>
      </div>
      <div class="outline-stat">
        <span class="outline-stat__value">{{ outline.totalChapters }}</span>
        <span class="outline-stat__label">章节</span>
      </div>
      <div class="outline-stat">
        <span class="outline-stat__value">{{ outline.qualityScore }}</span>
        <span class="outline-stat__label">质量分</span>
      </div>
    </div>

    <div class="outline-toc__nav">
      <h3>内容导航</h3>
      <button type="button" class="outline-toc__item" @click="emit('jump', 'mainPlot')">
        <span class="outline-toc__icon">📝</span>
        <div class="outline-toc__preview">
          <strong>主线剧情</strong>
          <p>{{ mainPlotPreview }}</p>
        </div>
        <span class="outline-toc__arrow">→</span>
      </button>
      <button type="button" class="outline-toc__item" @click="emit('jump', 'worldSetting')">
        <span class="outline-toc__icon">🌍</span>
        <div class="outline-toc__preview">
          <strong>世界观设定</strong>
          <p>{{ worldSettingPreview }}</p>
        </div>
        <span class="outline-toc__arrow">→</span>
      </button>
    </div>

    <p class="outline-toc__hint">点击导航项跳转至左侧详细内容</p>
  </div>
</template>

<script setup lang="ts">
import type { Outline } from '@/types'

interface Props {
  outline: Outline
  mainPlotPreview: string
  worldSettingPreview: string
}

const props = defineProps<Props>()

const emit = defineEmits<{
  (e: 'jump', section: 'mainPlot' | 'worldSetting'): void
}>()
</script>

<style scoped>
.outline-sidebar {
  display: grid;
  gap: 1rem;
  min-width: 0;
  overflow: hidden;
}

.outline-sidebar__header h2 {
  margin: 0;
  font-size: var(--heading-section);
  font-weight: var(--font-weight-semibold);
}

.outline-toc__stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.75rem;
  min-width: 0;
}

.outline-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 0.85rem 0.5rem;
  background: rgba(255, 255, 255, 0.03);
  border-radius: 0.85rem;
  border: 1px solid rgba(255, 255, 255, 0.06);
}

.outline-stat__value {
  font-size: 1.4rem;
  font-weight: 700;
  color: var(--text-primary);
  line-height: 1.2;
}

.outline-stat__label {
  font-size: 0.75rem;
  color: var(--text-tertiary);
  margin-top: 0.25rem;
}

.outline-toc__nav {
  display: grid;
  gap: 0.65rem;
}

.outline-toc__nav h3 {
  margin: 0 0 0.5rem;
  font-size: 0.85rem;
  color: var(--text-secondary);
}

.outline-toc__item {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-width: 0;
  width: 100%;
  padding: 0.75rem 0.85rem;
  background: rgba(255, 255, 255, 0.02);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 0.9rem;
  cursor: pointer;
  transition: all 0.2s;
  color: inherit;
  text-align: left;
}

.outline-toc__item:hover {
  background: rgba(255, 255, 255, 0.05);
  border-color: var(--color-primary);
}

.outline-toc__icon {
  font-size: 1.1rem;
  flex-shrink: 0;
}

.outline-toc__preview {
  flex: 1;
  min-width: 0;
}

.outline-toc__preview strong {
  display: block;
  font-size: 0.92rem;
  margin-bottom: 0.25rem;
}

.outline-toc__preview p {
  margin: 0;
  font-size: 0.8rem;
  color: var(--text-tertiary);
  line-height: 1.5;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.outline-toc__arrow {
  color: var(--text-muted);
  font-size: 0.85rem;
  transition: transform 0.2s;
}

.outline-toc__item:hover .outline-toc__arrow {
  transform: translateX(3px);
  color: var(--color-primary);
}

.outline-toc__hint {
  margin: 0;
  font-size: 0.78rem;
  color: var(--text-muted);
  text-align: center;
}

@media (max-width: 640px) {
  .outline-toc__stats {
    grid-template-columns: 1fr;
  }
}
</style>

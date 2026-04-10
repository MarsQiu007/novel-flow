<template>
  <div class="home page-shell">
    <section class="hero card">
      <div class="hero-copy">
        <p class="hero-copy__eyebrow">Editor overview</p>
        <h2>让创作像整理文稿一样自然展开。</h2>
        <p class="hero-copy__summary">
          Novel Flow 把项目启动、状态追踪与产物回看放进一套更安静的写作环境里，减少控制台感，保留真正有用的信息。
        </p>

        <div class="actions">
          <button @click="goToNewProject" class="btn btn-primary btn-lg">
            ✨ 开始创作
          </button>
          <button @click="goToBookshelf" class="btn btn-secondary btn-lg">
            📚 我的书架
          </button>
          <button @click="goToSettings" class="btn btn-secondary btn-lg">
            ⚙️ 设置
          </button>
        </div>
      </div>

      <div class="hero-panel">
        <div class="hero-panel__note">
          <span>写作模式</span>
          <strong>Draft ready</strong>
          <p>从这里开始新项目，或回到书架继续上一份文稿。</p>
        </div>
      </div>
    </section>

    <section class="features">
      <article class="feature card editor-surface">
        <h3>项目启动</h3>
        <p>快速定义题材、规模和创意，直接进入工作流。</p>
      </article>
      <article class="feature card editor-surface">
        <h3>状态追踪</h3>
        <p>在一个页面里查看进度、阶段和异常原因。</p>
      </article>
      <article class="feature card editor-surface">
        <h3>产物回看</h3>
        <p>大纲、人物和章节内容都按统一层级呈现。</p>
      </article>
    </section>
  </div>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router'

const router = useRouter()

function goToNewProject() {
  router.push('/project/new')
}

function goToBookshelf() {
  router.push('/bookshelf')
}

function goToSettings() {
  router.push('/settings')
}
</script>

<style scoped>
.page-shell {
  display: grid;
  gap: 1.2rem;
}

.hero {
  display: grid;
  grid-template-columns: minmax(0, 1.25fr) minmax(220px, 0.55fr);
  gap: 1.2rem;
  padding: 1.5rem 1.55rem;
}

.hero-copy {
  display: grid;
  gap: 0.95rem;
  align-content: start;
}

.hero-copy__eyebrow {
  color: var(--text-muted);
  letter-spacing: 0.1em;
  text-transform: uppercase;
  font-size: 0.74rem;
}

.hero-copy h2 {
  margin: 0;
  font-family: var(--font-display);
  font-size: clamp(2rem, 4vw, 3.15rem);
  line-height: 1.08;
  max-width: 12ch;
}

.hero-copy__summary {
  max-width: 60ch;
  color: var(--text-secondary);
  font-size: 1rem;
  line-height: 1.75;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.7rem;
  margin-top: 0.2rem;
}

.hero-panel {
  display: flex;
  align-items: stretch;
  justify-content: flex-end;
}

.hero-panel__note {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 0.35rem;
  min-width: 220px;
  padding: 1.15rem 1.2rem;
  border-radius: 1rem;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(255, 255, 255, 0.02);
  color: var(--text-muted);
}

.hero-panel__note strong {
  color: var(--text-primary);
  font-family: var(--font-display);
  font-size: 1.22rem;
}

.hero-panel__note p {
  color: var(--text-secondary);
  line-height: 1.65;
}

.features {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.7rem;
}

.feature {
  min-height: 0;
  display: grid;
  align-content: start;
  gap: 0.55rem;
}

.feature h3 {
  margin: 0;
  font-family: var(--font-display);
  font-size: 1.18rem;
}

.feature p {
  color: var(--text-secondary);
  font-size: 0.94rem;
  line-height: 1.65;
}

@media (max-width: 980px) {
  .hero,
  .features {
    grid-template-columns: 1fr;
  }

  .hero-copy h2 {
    max-width: none;
  }
}
</style>

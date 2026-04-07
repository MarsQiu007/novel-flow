<template>
  <div class="home">
    <div class="hero">
      <h1>🚀 Novel Flow</h1>
      <p class="subtitle">AI驱动的网络小说创作系统</p>
      <p class="description">
        输入您的创意，AI将自动生成完整小说大纲、人物设定和章节内容
      </p>
    </div>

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

    <div class="features">
      <div class="feature">
        <h3>📝 智能大纲</h3>
        <p>AI自动生成完整故事框架和世界观设定</p>
      </div>
      <div class="feature">
        <h3>👥 人物设计</h3>
        <p>创建立体角色档案和关系网络</p>
      </div>
      <div class="feature">
        <h3>📖 内容生成</h3>
        <p>自动撰写章节内容，质量监督把关</p>
      </div>
    </div>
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
.home {
  max-width: 1200px;
  margin: 0 auto;
  padding: 2rem;
}

.hero {
  text-align: center;
  padding: 4rem 0;
}

.hero h1 {
  font-size: 3rem;
  margin-bottom: 1rem;
  color: var(--primary-color);
}

.subtitle {
  font-size: 1.5rem;
  color: var(--text-secondary);
  margin-bottom: 0.5rem;
}

.description {
  font-size: 1.1rem;
  color: var(--text-muted);
  max-width: 600px;
  margin: 0 auto;
}

.actions {
  text-align: center;
  margin: 3rem 0;
  display: flex;
  gap: 1rem;
  justify-content: center;
}

.features {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
  gap: 2rem;
  margin-top: 4rem;
}

.feature {
  background: var(--bg-secondary);
  padding: 2rem;
  border-radius: var(--radius-lg);
  border: 1px solid var(--border-light);
  text-align: center;
  transition: box-shadow var(--transition-base);
}

.feature:hover {
  box-shadow: var(--shadow-md);
}

.feature h3 {
  margin-bottom: 1rem;
  color: var(--text-primary);
}

.feature p {
  color: var(--text-secondary);
}
</style>
<template>
  <div class="home">
    <header class="hero">
      <h1>🚀 Novel Flow</h1>
      <p class="subtitle">AI驱动的网络小说创作系统</p>
      <p class="description">
        输入您的创意，AI将自动生成完整小说大纲、人物设定和章节内容
      </p>
    </header>

    <div class="actions">
      <button @click="goToNewProject" class="btn-primary">
        ✨ 开始创作
      </button>
      <button @click="goToSettings" class="btn-secondary">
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
  color: #42b883;
}

.subtitle {
  font-size: 1.5rem;
  color: #666;
  margin-bottom: 0.5rem;
}

.description {
  font-size: 1.1rem;
  color: #888;
  max-width: 600px;
  margin: 0 auto;
}

.actions {
  text-align: center;
  margin: 3rem 0;
}

.btn-primary {
  background: linear-gradient(135deg, #42b883 0%, #35495e 100%);
  color: white;
  border: none;
  padding: 1rem 3rem;
  font-size: 1.2rem;
  border-radius: 8px;
  cursor: pointer;
  transition: transform 0.2s, box-shadow 0.2s;
}

.btn-primary:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(66, 184, 131, 0.4);
}

.btn-secondary {
  background: white;
  color: #35495e;
  border: 2px solid #35495e;
  padding: 1rem 3rem;
  font-size: 1.2rem;
  border-radius: 8px;
  cursor: pointer;
  transition: transform 0.2s, box-shadow 0.2s;
}

.btn-secondary:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(53, 73, 94, 0.2);
}

.features {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
  gap: 2rem;
  margin-top: 4rem;
}

.feature {
  background: #f9f9f9;
  padding: 2rem;
  border-radius: 12px;
  text-align: center;
}

.feature h3 {
  margin-bottom: 1rem;
  color: #35495e;
}

.feature p {
  color: #666;
}
</style>
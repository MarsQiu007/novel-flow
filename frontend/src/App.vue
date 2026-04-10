<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, RouterView, useRoute } from 'vue-router'
import ToastContainer from '@/components/ToastContainer.vue'

const route = useRoute()

const navItems = [
  { to: '/', label: '总览' },
  { to: '/bookshelf', label: '书架' },
  { to: '/project/new', label: '新建项目' },
  { to: '/settings', label: '设置' },
]

const pageMeta = computed(() => {
  if (route.path.startsWith('/project/')) {
    return {
      eyebrow: 'Writing room',
      title: '项目编辑室',
      subtitle: '把状态、素材和正文阅读集中在一处，像使用真正的写作工具一样工作。',
    }
  }

  if (route.path === '/bookshelf') {
    return {
      eyebrow: 'Library',
      title: '书架',
      subtitle: '像管理文稿一样浏览和整理你的所有项目。',
    }
  }

  if (route.path === '/project/new') {
    return {
      eyebrow: 'Draft setup',
      title: '新建项目',
      subtitle: '先整理创作前提，再进入稳定的写作流程。',
    }
  }

  if (route.path === '/settings') {
    return {
      eyebrow: 'Preferences',
      title: '偏好设置',
      subtitle: '统一模型、导出和工作习惯，让每次创作都更顺手。',
    }
  }

  return {
    eyebrow: 'Editor workspace',
    title: 'Novel Flow',
    subtitle: '为长篇创作准备的安静写作环境。',
  }
})
</script>

<template>
  <div class="app-shell">
    <div class="app-shell__ambient"></div>

    <header class="app-shell__header">
      <RouterLink to="/" class="app-shell__brand">
        <span class="app-shell__brand-mark">NF</span>
        <span class="app-shell__brand-copy">
          <strong>Novel Flow</strong>
          <small>editor workspace</small>
        </span>
      </RouterLink>

      <nav class="app-shell__nav" aria-label="主导航">
        <RouterLink
          v-for="item in navItems"
          :key="item.to"
          :to="item.to"
          class="app-shell__nav-link"
          :class="{ 'is-active': route.path === item.to }"
        >
          {{ item.label }}
        </RouterLink>
      </nav>
    </header>

    <section class="app-shell__hero">
      <p class="app-shell__eyebrow">{{ pageMeta.eyebrow }}</p>
      <div>
        <h1 class="app-shell__title">{{ pageMeta.title }}</h1>
        <p class="app-shell__subtitle">{{ pageMeta.subtitle }}</p>
      </div>
    </section>

    <main class="app-shell__main">
      <RouterView />
    </main>

    <ToastContainer />
  </div>
</template>

<style scoped>
.app-shell {
  position: relative;
  min-height: 100vh;
}

.app-shell__ambient {
  pointer-events: none;
  position: fixed;
  inset: 0;
}

.app-shell__ambient {
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.015), transparent 22%);
}

.app-shell__header,
.app-shell__hero,
.app-shell__main {
  position: relative;
  z-index: 1;
  width: min(1180px, calc(100vw - 40px));
  margin: 0 auto;
}

.app-shell__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.9rem 0 0.8rem;
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
}

.app-shell__brand {
  display: inline-flex;
  align-items: center;
  gap: 0.75rem;
  color: inherit;
  text-decoration: none;
}

.app-shell__brand-mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2.4rem;
  height: 2.4rem;
  border-radius: 0.75rem;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: rgba(255, 255, 255, 0.04);
  color: var(--text-primary);
  font-family: var(--font-display);
  font-size: 0.92rem;
  letter-spacing: 0.08em;
}

.app-shell__brand-copy {
  display: flex;
  flex-direction: column;
  gap: 0.1rem;
}

.app-shell__brand-copy strong {
  font-family: var(--font-display);
  font-size: 1.02rem;
  letter-spacing: 0.02em;
}

.app-shell__brand-copy small {
  color: var(--text-muted);
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.app-shell__nav {
  display: flex;
  flex-wrap: wrap;
  gap: 0.55rem;
  justify-content: flex-end;
}

.app-shell__nav-link {
  padding: 0.52rem 0.78rem;
  border-radius: 0.7rem;
  color: var(--text-secondary);
  text-decoration: none;
  border: 1px solid transparent;
  background: transparent;
  transition: all 180ms ease;
}

.app-shell__nav-link:hover,
.app-shell__nav-link.is-active {
  color: var(--text-primary);
  border-color: rgba(255, 255, 255, 0.08);
  background: rgba(255, 255, 255, 0.03);
}

.app-shell__hero {
  display: grid;
  gap: 0.55rem;
  padding: 1.1rem 0 1rem;
}

.app-shell__eyebrow {
  color: var(--text-muted);
  font-size: 0.72rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.app-shell__title {
  margin: 0;
  font-family: var(--font-display);
  font-size: clamp(1.7rem, 3vw, 2.5rem);
  line-height: 1.02;
}

.app-shell__subtitle {
  margin: 0.35rem 0 0;
  max-width: 760px;
  color: var(--text-secondary);
  font-size: 0.94rem;
}

.app-shell__main {
  padding-bottom: 3rem;
}

@media (max-width: 900px) {
  .app-shell__header {
    flex-direction: column;
    align-items: flex-start;
  }

  .app-shell__nav {
    justify-content: flex-start;
  }
}

@media (max-width: 640px) {
  .app-shell__header,
  .app-shell__hero,
  .app-shell__main {
    width: min(100vw - 20px, 1320px);
  }

  .app-shell__nav-link {
    padding: 0.68rem 0.9rem;
    font-size: 0.92rem;
  }
}
</style>

<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, RouterView, useRoute } from 'vue-router'
import ToastContainer from '@/components/ToastContainer.vue'

const route = useRoute()

const navItems = [
  { to: '/', label: '工作台' },
  { to: '/bookshelf', label: '书架' },
  { to: '/project/new', label: '新建' },
  { to: '/settings', label: '设置' },
]

const currentSection = computed(() => {
  if (route.path.startsWith('/project/')) {
    return '项目工作台'
  }

  if (route.path === '/bookshelf') {
    return '书架'
  }

  if (route.path === '/project/new') {
    return '新建项目'
  }

  if (route.path === '/settings') {
    return '全局设置'
  }

  return '首页'
})
</script>

<template>
  <div class="app-shell">
    <div class="app-shell__ambient"></div>

    <header class="app-shell__header">
      <div class="app-shell__header-inner">
        <RouterLink to="/" class="app-shell__brand">
          <span class="app-shell__brand-mark">NF</span>
          <span class="app-shell__brand-copy">
            <strong>Novel Flow</strong>
            <small>中文创作台</small>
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

        <div class="app-shell__context">
          <span class="app-shell__context-label">当前</span>
          <strong>{{ currentSection }}</strong>
        </div>
      </div>
    </header>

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
  background:
    radial-gradient(circle at top left, rgba(221, 210, 194, 0.08), transparent 26%),
    linear-gradient(180deg, rgba(255, 255, 255, 0.02), transparent 18%);
}

.app-shell__header,
.app-shell__main {
  position: relative;
  z-index: 1;
  width: min(1280px, calc(100vw - 36px));
  margin: 0 auto;
}

.app-shell__header {
  position: sticky;
  top: 0;
  padding: 0.8rem 0 0.6rem;
  backdrop-filter: blur(18px);
}

.app-shell__header-inner {
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  gap: 1rem;
  min-height: 3.5rem;
  padding: 0 0.9rem;
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 1.1rem;
  background: rgba(18, 20, 24, 0.82);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.03);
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
  width: 2.2rem;
  height: 2.2rem;
  border-radius: 0.85rem;
  background: rgba(221, 210, 194, 0.12);
  border: 1px solid rgba(221, 210, 194, 0.16);
  color: var(--text-primary);
  font-family: var(--font-display);
  font-size: 0.92rem;
  letter-spacing: 0.08em;
}

.app-shell__brand-copy {
  display: flex;
  flex-direction: column;
  gap: 0.08rem;
}

.app-shell__brand-copy strong {
  font-size: 0.98rem;
  font-weight: var(--font-weight-semibold);
}

.app-shell__brand-copy small {
  color: var(--text-muted);
  font-size: 0.74rem;
  letter-spacing: 0.12em;
}

.app-shell__nav {
  display: flex;
  justify-content: center;
  gap: 0.2rem;
}

.app-shell__nav-link {
  position: relative;
  padding: 0.58rem 0.82rem;
  color: var(--text-secondary);
  text-decoration: none;
  font-size: 0.88rem;
  border-radius: 0.8rem;
  transition: color var(--transition-base), background var(--transition-base);
}

.app-shell__nav-link::after {
  content: '';
  position: absolute;
  left: 0.82rem;
  right: 0.82rem;
  bottom: 0.22rem;
  height: 2px;
  border-radius: 999px;
  background: transparent;
  transition: background var(--transition-base);
}

.app-shell__nav-link:hover,
.app-shell__nav-link.is-active {
  color: var(--text-primary);
  background: rgba(255, 255, 255, 0.03);
}

.app-shell__nav-link.is-active::after {
  background: var(--color-primary);
}

.app-shell__context {
  display: grid;
  justify-items: end;
  gap: 0.05rem;
  min-width: 88px;
}

.app-shell__context-label {
  color: var(--text-muted);
  font-size: 0.72rem;
  letter-spacing: 0.1em;
}

.app-shell__context strong {
  font-size: 0.9rem;
  font-weight: var(--font-weight-medium);
}

.app-shell__main {
  padding: 0.15rem 0 2.5rem;
}

@media (max-width: 920px) {
  .app-shell__header-inner {
    grid-template-columns: 1fr;
    justify-items: start;
    padding: 0.75rem 0.85rem;
  }

  .app-shell__nav {
    justify-content: flex-start;
    flex-wrap: wrap;
  }

  .app-shell__context {
    justify-items: start;
  }
}
</style>

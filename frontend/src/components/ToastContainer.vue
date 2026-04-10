<script setup lang="ts">
import { useNotificationStore } from '@/stores/notification'

const store = useNotificationStore()

function getIcon(type: string): string {
  switch (type) {
    case 'success': return '✓'
    case 'error': return '✗'
    case 'warning': return '!'
    case 'info': return 'i'
    default: return 'i'
  }
}
</script>

<template>
  <Teleport to="body">
    <div class="toast-container" aria-live="polite">
      <TransitionGroup name="toast">
        <div
          v-for="toast in store.toasts"
          :key="toast.id"
          :class="['toast', `toast--${toast.type}`]"
          role="alert"
        >
          <span class="toast__icon">{{ getIcon(toast.type) }}</span>
          <div class="toast__content">
            <div v-if="toast.title" class="toast__title">{{ toast.title }}</div>
            <div class="toast__message">{{ toast.message }}</div>
          </div>
          <button
            class="toast__close"
            @click="store.remove(toast.id)"
            aria-label="关闭"
          >&times;</button>
        </div>
      </TransitionGroup>
    </div>
  </Teleport>
</template>

<style scoped>
.toast-container {
  position: fixed;
  top: 1rem;
  right: 1rem;
  z-index: 1200;
  display: flex;
  flex-direction: column;
  gap: var(--spacing-sm);
  max-width: 400px;
  pointer-events: none;
}

.toast {
  display: flex;
  align-items: flex-start;
  gap: var(--spacing-sm);
  padding: 0.55rem 0.85rem;
  background: rgba(20, 24, 29, 0.96);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 1rem;
  box-shadow: var(--shadow-sm);
  pointer-events: auto;
  border-left: 3px solid var(--border-medium);
  backdrop-filter: blur(8px);
}

.toast--success { border-left-color: var(--color-success); }
.toast--error { border-left-color: var(--color-error); }
.toast--warning { border-left-color: var(--color-warning); }
.toast--info { border-left-color: var(--color-info); }

.toast__icon {
  flex-shrink: 0;
  width: 20px;
  height: 20px;
  border-radius: var(--radius-full);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-bold);
  color: var(--bg-primary);
  margin-top: 2px;
}

.toast--success .toast__icon { background: var(--color-success); }
.toast--error .toast__icon { background: var(--color-error); }
.toast--warning .toast__icon { background: var(--color-warning); }
.toast--info .toast__icon { background: var(--color-info); }

.toast__content { flex: 1; min-width: 0; }

.toast__title {
  font-weight: var(--font-weight-semibold);
  font-size: 0.84rem;
  color: var(--text-primary);
  margin-bottom: 2px;
}

.toast__message {
  font-size: 0.84rem;
  color: var(--text-secondary);
  line-height: var(--line-height-normal);
}

.toast__close {
  flex-shrink: 0;
  background: none;
  border: none;
  color: var(--text-muted);
  font-size: var(--font-size-lg);
  cursor: pointer;
  padding: 0;
  line-height: 1;
}

.toast__close:hover { color: var(--text-primary); }

/* Transitions */
.toast-enter-active { transition: all var(--transition-base); }
.toast-leave-active { transition: all var(--transition-fast); }
.toast-enter-from { opacity: 0; transform: translateX(100%); }
.toast-leave-to { opacity: 0; transform: translateX(100%); }
.toast-move { transition: transform var(--transition-base); }
</style>

import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import './design-system.css'  // 统一设计系统（唯一CSS源）

const app = createApp(App)

app.use(createPinia())
app.use(router)

app.mount('#app')

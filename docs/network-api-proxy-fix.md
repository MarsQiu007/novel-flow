# 局域网访问API代理问题修复

## 问题描述

在局域网访问时，前端请求 `/api/filesystem/browse` 返回 404 错误：
```
POST http://192.168.179.193:5173/api/filesystem/browse 404 (Not Found)
```

## 问题原因

1. **代理配置问题** - Vite的代理配置在局域网访问时可能不生效
2. **URL构建问题** - 前端使用相对路径`/api`，但代理没有正确转发到后端
3. **开发环境限制** - Vite代理主要针对localhost访问优化

## 解决方案

### 方案一：动态API URL（推荐）

创建了 `frontend/src/utils/api.ts` 工具，根据访问地址自动构建API URL：

**特性：**
- ✅ 自动检测当前访问的host
- ✅ localhost访问 → `http://localhost:3000`
- ✅ 局域网IP访问 → `http://<IP>:3000`
- ✅ 生产环境 → 同域名

**使用示例：**
```typescript
import { api } from '@/utils/api'

// GET请求
const data = await api.get('/api/models')

// POST请求
const result = await api.post('/api/filesystem/browse', { path: '~' })

// PUT请求
await api.put('/api/settings', { models: {...} })

// DELETE请求
await api.delete('/api/models/1')
```

### 方案二：重启开发服务器

Vite代理配置更新后需要重启：

```bash
# 停止前端服务 (Ctrl+C)
cd frontend
bun run dev
```

### 方案三：使用环境变量

创建 `.env.local` 文件：

```bash
# 前端API URL（后端地址）
VITE_API_URL=http://192.168.179.193:3000

# 或者自动检测（留空）
# VITE_API_URL=
```

## 测试验证

### 1. 测试后端API

```bash
# 测试filesystem API
curl -X POST http://localhost:3000/api/filesystem/browse \
  -H "Content-Type: application/json" \
  -d '{"path":""}'

# 测试models API
curl http://localhost:3000/api/models
```

### 2. 重启前端服务

```bash
cd frontend
bun run dev
```

### 3. 清除浏览器缓存

- 按 `Ctrl+Shift+R` (Linux/Windows) 或 `Cmd+Shift+R` (Mac)
- 或打开浏览器开发者工具，禁用缓存

### 4. 测试前端访问

**本机访问：**
```
http://localhost:5173
```

**局域网访问：**
```
http://192.168.179.193:5173
```

### 5. 验证API请求

打开浏览器开发者工具（F12）→ Network标签：
- 应该看到请求发送到 `http://192.168.179.193:3000/api/filesystem/browse`
- 状态码应该是 200 OK

## 修改的文件

1. ✅ `frontend/src/utils/api.ts` - **新增**API工具
2. ✅ `frontend/src/components/DirectoryBrowser.vue` - 使用新API工具
3. ✅ `frontend/vite.config.ts` - 改进代理配置

## 快速修复步骤

**步骤1：重启前端**
```bash
cd frontend
bun run dev
```

**步骤2：清除缓存**
- 浏览器按 `Ctrl+Shift+R` 强制刷新

**步骤3：测试目录浏览**
- 进入设置页面
- 点击"浏览..."按钮
- 应该能正常显示目录列表

## 故障排查

### 问题1：仍然404

**检查：**
```bash
# 后端是否运行？
curl http://localhost:3000/health

# 是否监听在0.0.0.0？
netstat -tuln | grep :3000
```

**解决：**
- 确保后端运行在 `0.0.0.0:3000`
- 重启后端服务

### 问题2：CORS错误

**检查：**
- 后端 `.env` 文件：`CORS_ORIGIN=*`

**解决：**
```bash
# 重启后端
cd backend
bun run src/index.ts
```

### 问题3：连接超时

**检查：**
- 防火墙是否开放3000端口
- 两台设备是否在同一局域网

**解决：**
```bash
# 开放防火墙
sudo ufw allow 3000/tcp
```

### 问题4：前端控制台错误

**检查：**
打开浏览器控制台，查看错误信息。

**常见错误：**
- `Failed to fetch` → 后端未运行
- `CORS error` → 后端CORS配置问题
- `404 Not Found` → API路径错误或后端路由未注册

## 网络架构图

```
┌─────────────────┐
│  浏览器客户端    │
│ 192.168.179.xxx │
└────────┬────────┘
         │
         │ http://192.168.179.193:5173
         ▼
┌─────────────────┐
│  前端 Vite      │
│  5173端口       │
│  (开发服务器)    │
└────────┬────────┘
         │
         │ API请求: /api/*
         │ 自动转发到: http://192.168.179.193:3000
         ▼
┌─────────────────┐
│  后端 Express   │
│  3000端口       │
│  监听 0.0.0.0   │
└─────────────────┘
```

## 生产环境配置

生产环境中，建议：

1. **使用Nginx反向代理**
2. **前后端同域名** - 无需CORS
3. **HTTPS加密**

示例Nginx配置：
```nginx
server {
    listen 80;
    server_name your-domain.com;

    location / {
        root /var/www/frontend;
        try_files $uri $uri/ /index.html;
    }

    location /api {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}
```

---

**修复完成！重启前端服务后应该能正常工作了。** ✅

如有问题，请按上述步骤逐一排查。
# 连接超时问题诊断与修复

## 问题现象

前端访问后端API时出现：
```
ERR_CONNECTION_TIMED_OUT
TypeError: Failed to fetch
```

## 诊断结果

### ✅ 后端状态正常
- 后端进程运行中 (PID: 3812975)
- 监听在 0.0.0.0:3000
- localhost:3000 可访问
- 192.168.179.193:3000 可访问

### ✅ 前端状态正常
- 前端进程运行中 (PID: 3813018)
- 监听在 0.0.0.0:5173

### ❌ 问题原因

**不需要sudo权限！** 问题在于：

1. **浏览器缓存** - 旧配置被缓存
2. **CORS配置** - 可能需要调整
3. **超时时间过短** - 网络延迟导致超时

## 立即修复步骤

### 步骤1：测试后端是否可访问

在浏览器中打开以下地址，确认可以访问：

**测试1：健康检查**
```
http://localhost:3000/health
http://192.168.179.193:3000/health
```

预期结果：
```json
{"status":"ok"}
```

**测试2：API测试**
```
http://localhost:3000/api/models
http://192.168.179.193:3000/api/models
```

预期结果：返回模型列表JSON

### 步骤2：清除浏览器缓存

**方式1：强制刷新**
- Windows/Linux: `Ctrl + Shift + R`
- Mac: `Cmd + Shift + R`

**方式2：清除缓存**
1. 打开浏览器开发者工具 (F12)
2. 右键点击刷新按钮
3. 选择"清空缓存并硬性重新加载"

**方式3：无痕模式**
- 使用浏览器无痕/隐私模式访问

### 步骤3：检查浏览器控制台

打开开发者工具 (F12) → Console 标签，查看错误信息。

### 步骤4：检查网络请求

开发者工具 (F12) → Network 标签：
1. 刷新页面
2. 找到失败的请求
3. 查看请求URL和状态码
4. 确认请求发送到哪个地址

## 关于sudo权限

### ❌ 不需要sudo

**原因：**
- 后端端口 3000 > 1024，无需特权
- 前端端口 5173 > 1024，无需特权
- 访问用户主目录不需要root权限

**何时需要sudo：**
- 访问 `/root` 目录（但不推荐）
- 绑定到80/443端口
- 修改系统配置文件

### ⚠️ 使用sudo的风险

如果使用sudo启动：
```bash
sudo bun run src/index.ts  # ❌ 不推荐
```

**问题：**
- 创建的文件属于root用户
- 其他用户无法访问
- 安全风险高
- 需要sudo才能停止服务

## 修复方案

### 方案1：添加超时和错误处理

编辑 `frontend/src/utils/api.ts`：

```typescript
export async function apiRequest(
  endpoint: string,
  options: RequestInit = {}
): Promise<Response> {
  const baseUrl = getApiBaseUrl()
  const url = `${baseUrl}${endpoint}`

  // 创建AbortController用于超时控制
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), 30000) // 30秒超时

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
    })

    clearTimeout(timeoutId)
    return response
  } catch (error) {
    clearTimeout(timeoutId)
    if (error.name === 'AbortError') {
      throw new Error('请求超时，请检查网络连接')
    }
    throw error
  }
}
```

### 方案2：添加连接测试

```typescript
export async function testConnection(): Promise<boolean> {
  try {
    const response = await fetch(`${getApiBaseUrl()}/health`, {
      method: 'GET',
    })
    return response.ok
  } catch {
    return false
  }
}
```

### 方案3：环境变量配置

创建 `frontend/.env.local`：

```bash
# 明确指定后端地址
VITE_API_URL=http://192.168.179.193:3000
```

## 完整诊断流程

### 1. 检查服务状态

```bash
# 检查后端
curl http://localhost:3000/health

# 检查局域网访问
curl http://192.168.179.193:3000/health
```

### 2. 检查端口监听

```bash
# 检查3000端口
netstat -tlnp | grep :3000

# 应该看到：
# tcp  0  0  0.0.0.0:3000  0.0.0.0:*  LISTEN
```

### 3. 检查防火墙

```bash
# 检查ufw状态
sudo ufw status

# 如果开启，确保允许3000端口
sudo ufw allow 3000/tcp
```

### 4. 检查进程

```bash
# 检查后端进程
ps aux | grep bun | grep 3000

# 检查前端进程
ps aux | grep vite
```

## 浏览器调试

### Console 命令

在浏览器控制台运行：

```javascript
// 测试API连接
fetch('http://localhost:3000/health')
  .then(r => r.json())
  .then(d => console.log('✅ 后端连接成功:', d))
  .catch(e => console.error('❌ 后端连接失败:', e))

// 测试局域网访问
fetch('http://192.168.179.193:3000/health')
  .then(r => r.json())
  .then(d => console.log('✅ 局域网连接成功:', d))
  .catch(e => console.error('❌ 局域网连接失败:', e))
```

### Network 标签检查

1. 打开开发者工具 (F12)
2. 切换到 Network 标签
3. 刷新页面
4. 查看请求：
   - URL是什么？
   - 状态码是什么？
   - 响应时间多长？
   - 是否有CORS错误？

## 常见问题

### Q1: localhost可以，IP不行

**原因：** CORS配置或防火墙

**解决：**
```bash
# 检查CORS配置
cat backend/.env | grep CORS

# 应该是：
# CORS_ORIGIN=*

# 或指定IP：
# CORS_ORIGIN=http://192.168.179.193:5173
```

### Q2: 浏览器显示CORS错误

**解决：**
```bash
# 后端.env文件
CORS_ORIGIN=*
```

重启后端服务。

### Q3: 连接被拒绝

**检查：**
```bash
# 后端是否监听0.0.0.0
netstat -tlnp | grep :3000

# 如果是127.0.0.1:3000，说明只监听localhost
# 需要修改backend/src/index.ts中的HOST
```

## 验证修复

### 测试清单

- [ ] `curl http://localhost:3000/health` 返回 `{"status":"ok"}`
- [ ] `curl http://192.168.179.193:3000/health` 返回 `{"status":"ok"}`
- [ ] 浏览器访问 `http://localhost:5173` 正常
- [ ] 浏览器访问 `http://192.168.179.193:5173` 正常
- [ ] 点击"浏览..."按钮能显示目录
- [ ] Network标签显示请求成功

## 快速修复命令

```bash
# 1. 重启后端
cd backend
# Ctrl+C 停止
bun run src/index.ts

# 2. 重启前端
cd frontend
# Ctrl+C 停止
bun run dev

# 3. 清除浏览器缓存
# Ctrl+Shift+R

# 4. 测试
curl http://localhost:3000/health
curl http://192.168.179.193:3000/health
```

---

**总结：**
1. ❌ 不需要sudo权限
2. ✅ 后端运行正常
3. ✅ 前端运行正常
4. 🔧 清除浏览器缓存并重试
5. 🔧 检查浏览器控制台错误
6. 🔧 确认访问的URL地址正确
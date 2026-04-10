# Novel Flow 服务管理命令

## 📋 可用命令

### 1. `npm run services:start` - 启动服务

启动前后端服务，支持局域网访问。

```bash
npm run services:start
```

**功能：**
- ✅ 自动创建 `.env` 配置文件（如果不存在）
- ✅ 启动后端服务（端口 3000）
- ✅ 启动前端服务（端口 5173）
- ✅ 显示本机和局域网访问地址
- ✅ 后台运行，不阻塞终端

**输出示例：**
```
═══════════════════════════════════════
   Novel Flow 服务启动命令
═══════════════════════════════════════

📍 本机IP: 192.168.179.193

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
🔧 启动后端服务
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
→ 启动后端 (端口 3000)...
✅ 后端服务 已启动 (端口 3000)
   PID: 3825232
   日志: /home/mars/codes/projects/novel-flow/logs/backend.log

🌐 访问地址：
   本机访问：
     前端:  http://localhost:5173
     后端:  http://localhost:3000

   局域网访问：
     前端:  http://192.168.179.193:5173
     后端:  http://192.168.179.193:3000
```

---

### 2. `npm run services:stop` - 停止服务

停止前后端服务。

```bash
npm run services:stop
```

**功能：**
- ✅ 优雅停止后端服务（SIGTERM）
- ✅ 优雅停止前端服务
- ✅ 强制终止未响应的进程
- ✅ 清理僵尸进程
- ✅ 清理PID文件

**输出示例：**
```
═══════════════════════════════════════
   Novel Flow 服务停止脚本
═══════════════════════════════════════

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
🛑 停止 后端服务
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
→ 正在停止 后端服务 (PID: 3825232)...
✅ 后端服务 已停止

✅ 所有服务已停止
```

---

### 3. `npm run services:restart` - 重启服务

重启前后端服务（先停止再启动）。

```bash
npm run services:restart
```

**功能：**
- ✅ 停止所有服务
- ✅ 等待1秒
- ✅ 重新启动所有服务

**使用场景：**
- 修改配置后重启
- 服务异常需要重启
- 更新代码后重启

---

### 4. `npm run services:status` - 查看状态

查看服务运行状态。

```bash
npm run services:status
```

**显示信息：**
- ✅ 后端服务状态（PID、端口、CPU/内存）
- ✅ 前端服务状态
- ✅ 运行时间
- ✅ 访问地址
- ✅ 日志最后10行
- ✅ 连接测试结果

**输出示例：**
```
═══════════════════════════════════════
   Novel Flow 服务状态
═══════════════════════════════════════

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
后端服务
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
✅ 状态: 运行中
   PID: 3825232
   端口: 3000 (监听: 0.0.0.0)
   本机: http://localhost:3000
   局域网: http://192.168.179.193:3000
   CPU/内存:  0.3  0.4
   运行时间: 5:23

连接测试
后端健康检查:
  ✅ localhost:3000 可访问
  ✅ 192.168.179.193:3000 可访问
```

---

### 5. `npm run services:logs` - 查看日志

查看服务日志（可选参数）。

```bash
# 查看后端日志（最后50行）
npm run services:logs -- backend

# 查看前端日志
npm run services:logs -- frontend

# 查看所有日志
npm run services:logs -- all

# 实时跟踪后端日志
npm run services:logs -- backend -f

# 查看后端最后100行
npm run services:logs -- backend -n 100
```

**选项：**
- `backend` - 后端日志
- `frontend` - 前端日志
- `all` - 所有日志
- `-f` - 实时跟踪（tail -f）
- `-n N` - 显示最后N行（默认50）

---

## 🚀 快速使用

### 启动项目

```bash
# 首次启动或重启
npm run services:start
```

### 检查服务

```bash
# 查看状态
npm run services:status

# 查看日志
npm run services:logs -- backend -f
```

### 停止服务

```bash
# 停止所有服务
npm run services:stop
```

### 重启服务

```bash
# 修改配置后重启
npm run services:restart
```

---

## 📁 文件说明

### PID文件

位置：`.pids/` 目录

- `backend.pid` - 后端服务进程ID
- `frontend.pid` - 前端服务进程ID

### 日志文件

位置：`logs/` 目录

- `backend.log` - 后端服务日志
- `frontend.log` - 前端服务日志

---

## ⚙️ 配置文件

### 后端配置

文件：`backend/.env`

```bash
# 服务配置
HOST=0.0.0.0  # 0.0.0.0 允许局域网访问
PORT=3000

# CORS配置
CORS_ORIGIN=*  # 允许所有来源
```

---

## 🔧 故障排查

### 问题1：端口被占用

**错误：** 端口 3000 或 5173 已被占用

**解决：**
```bash
# 查找占用进程
lsof -i :3000
lsof -i :5173

# 停止服务
npm run services:stop
```

### 问题2：服务无法访问

**检查：**
```bash
# 查看服务状态
npm run services:status

# 查看日志
npm run services:logs -- backend

# 测试连接
curl http://localhost:3000/health
```

### 问题3：局域网无法访问

**检查：**
1. 防火墙是否开放端口
   ```bash
   sudo ufw status
   sudo ufw allow 3000/tcp
   sudo ufw allow 5173/tcp
   ```

2. 配置文件是否正确
   ```bash
   cat backend/.env | grep HOST
   # 应该显示: HOST=0.0.0.0
   ```

### 问题4：服务异常退出

**查看日志：**
```bash
# 查看详细错误
npm run services:logs -- backend -n 200

# 实时监控
npm run services:logs -- backend -f
```

---

## 💡 使用提示

### 不需要sudo

**这些命令不需要 sudo 权限：**
- ✅ 所有端口都 > 1024
- ✅ 所有文件都在用户目录
- ✅ 使用普通用户即可

### 后台运行

启动后的服务在后台运行：
- ✅ 可以关闭终端
- ✅ 日志输出到文件
- ✅ 使用 `npm run services:stop` 停止

### 日志管理

```bash
# 清理日志
rm logs/*.log

# 日志会自动创建
npm run services:restart
```

---

## 📊 完整工作流

### 开发流程

```bash
# 1. 启动服务
npm run services:start

# 2. 开发代码
# ... 修改代码 ...

# 3. 如果修改了后端配置，重启
npm run services:restart

# 4. 查看状态
npm run services:status

# 5. 查看日志（如果有问题）
npm run services:logs -- backend -f
```

### 部署流程

```bash
# 1. 拉取代码
git pull

# 2. 安装依赖
cd backend && bun install
cd ../frontend && bun install
cd ..

# 3. 重启服务
npm run services:restart

# 4. 验证状态
npm run services:status
```

---

## 🎯 快捷命令别名

可以添加到 `~/.bashrc` 或 `~/.zshrc`：

```bash
# Novel Flow 快捷命令
alias nf-start='cd /path/to/novel-flow && npm run services:start'
alias nf-stop='cd /path/to/novel-flow && npm run services:stop'
alias nf-restart='cd /path/to/novel-flow && npm run services:restart'
alias nf-status='cd /path/to/novel-flow && npm run services:status'
alias nf-logs='cd /path/to/novel-flow && npm run services:logs --'
```

然后可以直接使用：
```bash
nf-start    # 启动
nf-stop     # 停止
nf-status   # 状态
nf-logs backend -f  # 查看日志
```

---

**服务管理命令已准备完成！使用 `npm run services:start` 启动服务吧！** 🚀

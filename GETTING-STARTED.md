# Novel Flow - 快速开始指南

## 📖 目录

- [环境要求](#环境要求)
- [快速开始](#快速开始)
- [配置说明](#配置说明)
- [启动服务](#启动服务)
- [局域网访问](#局域网访问)
- [常见问题](#常见问题)

---

## 环境要求

- **Node.js**: >= 18.0.0
- **Bun**: >= 1.0.0 (推荐) 或 npm/yarn/pnpm
- **Python**: >= 3.8 (用于AI agents)

---

## 快速开始

### 1. 克隆项目

```bash
git clone <your-repo-url>
cd novel-flow
```

### 2. 安装依赖

```bash
# 安装前端依赖
cd frontend
bun install

# 安装后端依赖
cd ../backend
bun install

# 安装Python依赖
cd ..
pip install -r requirements.txt
```

### 3. 配置环境变量

**重要：配置文件需要手动创建！**

```bash
# 复制配置模板
cp backend/.env.example backend/.env

# 编辑配置文件
nano backend/.env  # 或使用您喜欢的编辑器
```

**必须配置的项目：**

```bash
# API密钥（必填）
ALIBABA_BAILIAN_API_KEY=your-actual-api-key-here

# 其他配置可以使用默认值
```

### 4. 启动服务

```bash
# 安装根依赖
npm install

# 使用统一开发命令启动（推荐）
npm run dev

# 或使用后台服务管理命令
npm run services:start
```

### 5. 访问应用

- **本机访问**: http://localhost:5173
- **局域网访问**: http://<您的IP>:5173

---

## 配置说明

### 后端配置 (`backend/.env`)

配置模板位于 `backend/.env.example`，使用时需要复制为 `backend/.env`。

#### 必填配置

| 配置项 | 说明 | 示例 |
|--------|------|------|
| `ALIBABA_BAILIAN_API_KEY` | 阿里百炼API密钥 | `sk-xxxxx` |

#### 服务器配置

| 配置项 | 说明 | 默认值 | 可选值 |
|--------|------|--------|--------|
| `HOST` | 服务器监听地址 | `0.0.0.0` | `0.0.0.0`(局域网) / `localhost`(仅本机) |
| `PORT` | 后端服务端口 | `3000` | 任意可用端口 |

#### 跨域配置

| 配置项 | 说明 | 开发环境 | 生产环境 |
|--------|------|----------|----------|
| `CORS_ORIGIN` | 允许的来源 | `*` (所有来源) | 具体域名，如 `https://yourdomain.com` |

#### 数据库配置

| 配置项 | 说明 | 默认值 |
|--------|------|--------|
| `DATABASE_PATH` | 数据库文件路径 | `./data/novel-flow.db` |

#### 成本控制

| 配置项 | 说明 | 默认值 |
|--------|------|--------|
| `COST_ALERT_THRESHOLD` | 成本警告阈值（元） | `50.0` |
| `COST_HARD_LIMIT` | 成本硬限制（元） | `100.0` |

### 前端配置（可选）

前端默认不需要配置文件。如需自定义，可在项目根目录创建 `.env`：

```bash
# 可选：自定义前端配置
VITE_HOST=0.0.0.0
VITE_PORT=5173
VITE_API_URL=http://localhost:3000
```

---

## 启动服务

### 使用服务管理命令

项目提供了完整的命令行服务管理入口：

```bash
# 启动服务
npm run services:start

# 停止服务
npm run services:stop

# 重启服务
npm run services:restart

# 查看状态
npm run services:status

# 查看日志
npm run services:logs -- backend -f    # 实时查看后端日志
npm run services:logs -- frontend      # 查看前端日志

# 网络诊断
npm run network:check

# 本地接口与代理校验
npm run verify:local
```

### 手动启动

<details>
<summary>点击展开手动启动步骤</summary>

```bash
# 1. 启动后端
cd backend
bun run src/index.ts

# 2. 新终端窗口，启动前端
cd frontend
bun run dev
```

</details>

---

## 局域网访问

### 自动支持

默认配置已支持局域网访问，无需额外配置。

### 查看访问地址

```bash
npm run services:status
```

输出示例：
```
本机访问：
  前端:  http://localhost:5173
  后端:  http://localhost:3000

局域网访问：
  前端:  http://192.168.1.100:5173
  后端:  http://192.168.1.100:3000
```

### 防火墙配置

如果局域网无法访问，可能需要开放端口：

```bash
# Ubuntu/Debian
sudo ufw allow 3000/tcp
sudo ufw allow 5173/tcp

# CentOS/RHEL
sudo firewall-cmd --add-port=3000/tcp --permanent
sudo firewall-cmd --add-port=5173/tcp --permanent
sudo firewall-cmd --reload
```

---

## 常见问题

### 1. 配置文件找不到

**问题**: 启动报错 `Cannot find module '.env'`

**解决**:
```bash
cp backend/.env.example backend/.env
# 编辑 .env 填入您的API密钥
```

### 2. 端口被占用

**问题**: 启动失败，提示端口被占用

**解决**:
```bash
# 查找占用进程
lsof -i :3000
lsof -i :5173

# 停止服务
npm run services:stop
```

### 3. 局域网无法访问

**问题**: 其他设备无法访问服务

**解决步骤**:
1. 检查防火墙是否开放端口
2. 确认 `backend/.env` 中 `HOST=0.0.0.0`
3. 确认 `CORS_ORIGIN=*` (开发环境)
4. 运行 `npm run services:status` 检查服务状态

### 4. 数据库初始化失败

**问题**: 首次启动时数据库错误

**解决**:
```bash
# 创建数据目录
mkdir -p data

# 重启服务
npm run services:restart
```

### 5. API请求超时

**问题**: 前端提示网络错误或超时

**解决**:
1. 检查后端是否运行: `npm run services:status`
2. 检查CORS配置: `backend/.env` 中 `CORS_ORIGIN=*`
3. 查看后端日志: `npm run services:logs -- backend -f`

---

## 生产环境部署

<details>
<summary>点击展开生产环境配置建议</summary>

### 安全配置

1. **修改CORS配置**:
```bash
# backend/.env
CORS_ORIGIN=https://yourdomain.com
```

2. **使用环境变量管理API密钥**:
```bash
# 不要在 .env 文件中硬编码密钥
export ALIBABA_BAILIAN_API_KEY="your-production-key"
```

3. **启用HTTPS**:
   - 使用反向代理（Nginx/Caddy）
   - 配置SSL证书

### 性能优化

1. 使用生产构建：
```bash
cd frontend
bun run build
```

2. 使用PM2管理进程：
```bash
npm install -g pm2
pm2 start backend/src/index.ts --name "novel-flow-backend"
```

</details>

---

## 开发指南

### 项目结构

```
novel-flow/
├── backend/           # 后端服务 (Express + TypeScript)
│   ├── src/
│   │   ├── routes/   # API路由
│   │   ├── workflow/ # 工作流引擎
│   │   └── index.ts  # 入口文件
│   └── .env.example  # 配置模板
├── frontend/          # 前端应用 (Vue 3 + TypeScript)
│   ├── src/
│   │   ├── components/ # Vue组件
│   │   ├── views/     # 页面视图
│   │   └── stores/    # 状态管理
│   └── vite.config.ts
├── agents/            # Python AI agents
├── data/              # 数据库文件 (不提交)
├── logs/              # 日志文件 (不提交)
├── .pids/             # 进程ID文件 (不提交)
└── scripts/           # Node 命令行工具
```

### 开发命令

```bash
# 后端开发
cd backend
bun run dev          # 开发模式
bun run build        # 构建生产版本

# 前端开发
cd frontend
bun run dev          # 开发服务器
bun run build        # 生产构建
bun run preview      # 预览生产构建

# 测试
bun test             # 运行测试
```

---

## 获取帮助

- **文档**: 查看 `docs/` 目录下的详细文档
- **问题反馈**: 提交 Issue 到项目仓库
- **服务状态**: 运行 `npm run services:status` 检查服务状态

---

## 许可证

[在此添加许可证信息]

---

**祝您使用愉快！** 🚀

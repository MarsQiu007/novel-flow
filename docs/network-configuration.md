# 网络访问配置指南

本文档说明如何配置novel-flow系统支持局域网访问。

## 快速开始

系统默认已配置为支持局域网访问，无需额外配置。

### 后端配置

后端默认绑定到 `0.0.0.0`，允许局域网内所有设备访问。

**环境变量配置（.env文件）：**

```bash
# Server Configuration
HOST=0.0.0.0  # 0.0.0.0 允许局域网访问，localhost 仅本机访问
PORT=3000     # 后端服务端口

# CORS Configuration
CORS_ORIGIN=*  # 开发环境使用 * 允许所有来源
```

**启动后端服务：**

```bash
cd backend
bun run src/index.ts
```

服务器将在 `http://0.0.0.0:3000` 启动，可以通过以下方式访问：
- 本机访问: `http://localhost:3000`
- 局域网访问: `http://<你的IP地址>:3000`

### 前端配置

前端开发服务器默认绑定到 `0.0.0.0`，支持局域网访问。

**环境变量配置（.env文件）：**

```bash
# Frontend Configuration (可选)
VITE_HOST=0.0.0.0              # 前端开发服务器host
VITE_PORT=5173                  # 前端开发服务器端口
VITE_API_URL=http://localhost:3000  # 后端API地址（仅开发代理使用）
```

**启动前端服务：**

```bash
cd frontend
bun run dev
```

前端将在 `http://0.0.0.0:5173` 启动，可以通过以下方式访问：
- 本机访问: `http://localhost:5173`
- 局域网访问: `http://<你的IP地址>:5173`

## 配置选项详解

### HOST 配置

| 值 | 说明 | 适用场景 |
|---|---|---|
| `0.0.0.0` | 监听所有网络接口，允许局域网访问 | 开发环境、局域网部署 |
| `localhost` 或 `127.0.0.1` | 仅本机访问 | 生产环境、安全要求高 |

### CORS_ORIGIN 配置

| 值 | 说明 | 安全性 |
|---|---|---|
| `*` | 允许所有来源 | 低（仅适合开发环境） |
| `http://localhost:5173` | 仅允许特定来源 | 中 |
| `http://192.168.1.100:5173,http://localhost:5173` | 允许多个指定来源（逗号分隔） | 高 |

## 查看本机IP地址

### Linux/macOS
```bash
# 查看所有网络接口
ifconfig

# 或使用ip命令
ip addr show

# 简洁方式
hostname -I
```

### Windows
```bash
# 查看IP配置
ipconfig
```

找到你的局域网IP地址（通常是 `192.168.x.x` 或 `10.x.x.x` 格式）。

## 生产环境配置建议

在生产环境中，建议：

1. **修改HOST为localhost**，仅允许本机访问（通过反向代理对外服务）
2. **配置具体的CORS_ORIGIN**，限制允许的前端域名
3. **使用HTTPS**加密通信
4. **配置防火墙**限制访问端口

示例生产环境配置：

```bash
# .env.production
HOST=localhost
PORT=3000
CORS_ORIGIN=https://your-domain.com

# 使用Nginx反向代理
# Nginx监听公网IP，转发到localhost:3000
```

## WebSocket配置

WebSocket连接需要正确配置以支持局域网访问。

**前端连接配置示例（开发环境）：**

```typescript
// 自动检测当前访问的主机
const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
const host = window.location.hostname;
const port = process.env.VITE_WS_PORT || '3000';

const socketUrl = `${protocol}//${host}:${port}`;

// 使用Socket.io客户端
import { io } from 'socket.io-client';
const socket = io(socketUrl, {
  transports: ['websocket']
});
```

## 故障排查

### 无法从其他设备访问

**检查防火墙：**

```bash
# Linux (ufw)
sudo ufw allow 3000/tcp
sudo ufw allow 5173/tcp

# Linux (firewalld)
sudo firewall-cmd --add-port=3000/tcp --permanent
sudo firewall-cmd --add-port=5173/tcp --permanent
sudo firewall-cmd --reload

# Windows
# 控制面板 -> Windows Defender 防火墙 -> 高级设置
# 添加入站规则允许端口3000和5173
```

**验证服务监听：**

```bash
# 检查端口是否在监听
netstat -tlnp | grep :3000
netstat -tlnp | grep :5173

# 应该看到 0.0.0.0:3000 而不是 127.0.0.1:3000
```

### WebSocket连接失败

**检查CORS配置：**

- 确保 `CORS_ORIGIN` 包含前端访问的域名
- 检查浏览器控制台的CORS错误信息

**检查代理配置：**

- 如果使用Nginx等反向代理，确保WebSocket升级头正确配置
- Nginx示例配置：

```nginx
location /socket.io/ {
    proxy_pass http://localhost:3000;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
}
```

## 安全建议

1. **仅开发环境使用 `CORS_ORIGIN=*`**
2. **生产环境必须配置具体域名**
3. **使用环境变量分离开发和生产配置**
4. **定期审查CORS策略**
5. **启用速率限制防止滥用**

## 示例：多环境配置

```bash
# .env.development
HOST=0.0.0.0
PORT=3000
CORS_ORIGIN=*

# .env.production
HOST=localhost
PORT=3000
CORS_ORIGIN=https://novel.yourdomain.com
```

启动时指定环境：

```bash
# 开发环境
cp .env.development .env
bun run src/index.ts

# 生产环境
cp .env.production .env
bun run src/index.ts
```

## 相关文档

- [Vite Server Options](https://vitejs.dev/config/server-options.html)
- [Socket.IO CORS](https://socket.io/docs/v4/handling-cors/)
- [Express CORS](https://expressjs.com/en/resources/middleware/cors.html)
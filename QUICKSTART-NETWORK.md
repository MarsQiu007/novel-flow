# 局域网访问配置完成 ✅

## 修改内容

### 1. 后端配置 (backend/src/index.ts)
- ✅ 添加 `HOST` 环境变量，默认 `0.0.0.0` 支持局域网访问
- ✅ 修改 `listen()` 绑定到指定HOST
- ✅ 修改 `CORS_ORIGIN` 默认为 `*` 允许所有来源（开发环境）
- ✅ 添加网络访问状态提示

### 2. 前端配置 (frontend/vite.config.ts)
- ✅ 添加 `server.host` 配置，默认 `0.0.0.0`
- ✅ 添加 `server.port` 支持环境变量配置
- ✅ 添加API代理配置
- ✅ 启用CORS

### 3. WebSocket配置 (backend/src/websocket/handler.ts)
- ✅ 支持动态CORS配置
- ✅ 支持多origin配置（逗号分隔）
- ✅ 默认允许所有来源（开发环境）

### 4. 环境变量文档 (.env.example)
- ✅ 添加HOST、PORT、CORS_ORIGIN配置说明
- ✅ 添加前端配置选项

### 5. 辅助脚本
- ✅ `start.sh` - 一键启动前后端服务
- ✅ `check-network.sh` - 网络诊断工具

### 6. 文档
- ✅ `docs/network-configuration.md` - 详细网络配置指南
- ✅ `README.md` - 项目主文档
- ✅ `QUICKSTART-NETWORK.md` - 本文档

## 快速开始

### 方式一：自动启动（推荐）

```bash
./start.sh
```

### 方式二：手动启动

**终端1 - 启动后端：**
```bash
cd backend
bun run src/index.ts
```

**终端2 - 启动前端：**
```bash
cd frontend
bun run dev
```

### 方式三：使用包管理器

```bash
# 从项目根目录
bun run dev
```

## 访问地址

服务启动后，可以通过以下地址访问：

### 本机访问
- 前端: http://localhost:5173
- 后端: http://localhost:3000

### 局域网访问

1. **查看本机IP：**
   ```bash
   # Linux/macOS
   hostname -I

   # 或运行诊断脚本
   ./check-network.sh
   ```

2. **从其他设备访问：**
   - 前端: `http://<你的IP>:5173`
   - 后端: `http://<你的IP>:3000`

   例如：`http://192.168.1.100:5173`

## 网络诊断

运行诊断工具检查配置：

```bash
./check-network.sh
```

诊断工具会检查：
- ✅ 服务运行状态
- ✅ 监听地址（0.0.0.0 或 localhost）
- ✅ 本机IP地址
- ✅ 防火墙状态
- ✅ 访问URL

## 防火墙配置

如果局域网无法访问，可能需要开放端口：

### Linux (ufw)
```bash
sudo ufw allow 3000/tcp
sudo ufw allow 5173/tcp
```

### Linux (firewalld)
```bash
sudo firewall-cmd --add-port=3000/tcp --permanent
sudo firewall-cmd --add-port=5173/tcp --permanent
sudo firewall-cmd --reload
```

### Windows
1. 控制面板 → Windows Defender 防火墙
2. 高级设置 → 入站规则
3. 新建规则 → 端口 → TCP 3000, 5173
4. 允许连接

## 环境变量配置

创建 `.env` 文件（从 `.env.example` 复制）：

```bash
# .env
HOST=0.0.0.0              # 允许局域网访问
PORT=3000                 # 后端端口
CORS_ORIGIN=*             # 允许所有来源（仅开发环境）

# 大模型配置
ALIBABA_BAILIAN_API_KEY=your-api-key
ALIBABA_BAILIAN_OPENAI_ENDPOINT=https://coding.dashscope.aliyuncs.com/v1
```

## 生产环境建议

在生产环境中，建议修改配置：

```bash
# .env.production
HOST=localhost            # 仅本机访问
PORT=3000
CORS_ORIGIN=https://your-domain.com  # 指定前端域名
```

然后使用Nginx等反向代理对外服务。

## 验证配置

### 检查服务监听地址

```bash
netstat -tuln | grep -E ':(3000|5173)'

# 应该看到：
# tcp  0  0  0.0.0.0:3000  0.0.0.0:*  LISTEN  ✅
# tcp  0  0  0.0.0.0:5173  0.0.0.0:*  LISTEN  ✅

# 而不是：
# tcp  0  0  127.0.0.1:3000  0.0.0.0:*  LISTEN  ❌
```

### 测试API访问

```bash
# 本机测试
curl http://localhost:3000/health

# 局域网测试（从其他设备）
curl http://<你的IP>:3000/health
```

### 浏览器访问

在局域网内的其他设备上打开浏览器：
- `http://<你的IP>:5173`

应该能看到novel-flow的Web界面。

## 故障排查

### 问题1：无法从其他设备访问

**检查清单：**
1. ✅ 服务是否启动？
   ```bash
   ./check-network.sh
   ```

2. ✅ 是否监听在 0.0.0.0？
   ```bash
   netstat -tuln | grep -E ':(3000|5173)'
   ```

3. ✅ 防火墙是否开放端口？
   ```bash
   # 测试防火墙
   telnet <你的IP> 3000
   telnet <你的IP> 5173
   ```

4. ✅ 是否在同一局域网？
   - 检查IP地址段是否相同
   - ping测试连通性

### 问题2：前端无法连接后端API

**检查CORS配置：**

后端 `.env` 文件：
```bash
CORS_ORIGIN=*  # 开发环境
```

或指定前端地址：
```bash
CORS_ORIGIN=http://192.168.1.100:5173,http://localhost:5173
```

### 问题3：WebSocket连接失败

**检查WebSocket配置：**

前端连接代码需要使用当前访问的主机名：

```typescript
// 自动检测主机
const host = window.location.hostname
const socket = io(`http://${host}:3000`)
```

## 更多信息

- 详细网络配置: [docs/network-configuration.md](docs/network-configuration.md)
- API文档: [docs/api.md](docs/api.md)
- 主文档: [README.md](README.md)

---

**配置完成！享受局域网访问的便利吧！** 🎉
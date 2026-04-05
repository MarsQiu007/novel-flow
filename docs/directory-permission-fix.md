# 目录浏览权限配置修复

## 问题描述

用户在配置项目目录时，无法读取系统目录（如 `/opt`, `/var`, `/usr` 等）。

## 问题原因

之前的实现使用了过于严格的安全黑名单：

```typescript
const sensitivePaths = [
  '/root', '/etc', '/var', '/usr',
  '/bin', '/sbin', '/proc', '/sys', '/dev'
];
```

这阻止了用户访问一些合法的目录，例如：
- `/opt` - 常用于安装第三方软件
- `/var` - 日志和数据目录
- `/usr/local` - 本地安装的程序
- `/mnt` - 挂载点
- `/media` - 可移动介质

## 解决方案

### 1. 放宽安全限制

新的安全策略：

**黑名单（完全禁止）：**
- `/root` - root用户主目录
- `/proc` - 进程信息
- `/sys` - 系统信息
- `/dev` - 设备文件

**白名单（允许访问）：**
- `/home` - 用户主目录
- `/opt` - 可选软件包
- `/mnt` - 挂载点
- `/media` - 可移动介质
- `/tmp` - 临时文件
- `/srv` - 服务数据
- `/var` - 日志和数据
- `/usr/local` - 本地程序

**原则：**
- 允许访问所有有读权限的目录
- 仅阻止真正危险的系统目录
- 通过文件系统权限自然控制访问

### 2. 改进用户体验

**之前：**
- 看不到被禁止的目录
- 不知道为什么无法访问
- 错误提示不清晰

**现在：**
- 显示所有目录
- 标记不可访问的目录（灰色显示🔒）
- 清晰的错误提示
- 提示如何解决权限问题

### 3. 配置灵活性

支持自定义配置：

```typescript
interface FilesystemConfig {
  // 允许访问所有可读目录
  allowAllAccessible: boolean;
  // 黑名单
  restrictedPaths: string[];
  // 白名单
  allowedSystemPaths: string[];
}
```

## 应用更改

### 步骤1：重启后端服务

```bash
# 停止后端服务 (Ctrl+C)
cd backend
bun run src/index.ts
```

### 步骤2：清除浏览器缓存

按 `Ctrl+Shift+R` 强制刷新

### 步骤3：测试验证

**测试根目录：**
```bash
curl -X POST http://localhost:3000/api/filesystem/browse \
  -H "Content-Type: application/json" \
  -d '{"path":"/"}'
```

**测试 /opt：**
```bash
curl -X POST http://localhost:3000/api/filesystem/browse \
  -H "Content-Type: application/json" \
  -d '{"path":"/opt"}'
```

**测试 /var：**
```bash
curl -X POST http://localhost:3000/api/filesystem/browse \
  -H "Content-Type: application/json" \
  -d '{"path":"/var"}'
```

## 访问权限说明

### 可以访问的目录

| 目录 | 用途 | 示例场景 |
|------|------|----------|
| `/home` | 用户主目录 | 默认推荐 |
| `/opt` | 可选软件 | `/opt/novels` |
| `/mnt` | 挂载点 | 外部硬盘 |
| `/media` | 可移动介质 | USB驱动器 |
| `/tmp` | 临时文件 | 测试用 |
| `/srv` | 服务数据 | `/srv/novels` |
| `/var` | 日志和数据 | `/var/novels` |
| `/usr/local` | 本地程序 | `/usr/local/novels` |

### 禁止访问的目录

| 目录 | 原因 |
|------|------|
| `/root` | root用户私有 |
| `/proc` | 内核接口，不安全 |
| `/sys` | 系统接口，不安全 |
| `/dev` | 设备文件，不安全 |

## 权限检查流程

```
1. 路径解析为绝对路径
   ↓
2. 检查是否在黑名单中
   ├─ 是 → 拒绝访问 (403)
   └─ 否 → 继续
   ↓
3. 检查路径是否存在
   ├─ 否 → 404错误
   └─ 是 → 继续
   ↓
4. 检查是否为目录
   ├─ 否 → 400错误
   └─ 是 → 继续
   ↓
5. 检查读权限
   ├─ 无权限 → 403错误
   └─ 有权限 → 返回目录列表
```

## 前端显示改进

### 目录列表展示

```vue
<div v-for="dir in directories"
     :class="{ disabled: !dir.isAccessible }">
  📁 {{ dir.name }}
  <span v-if="!dir.isAccessible">🔒</span>
</div>
```

**视觉效果：**
- 可访问目录：正常显示
- 不可访问目录：灰色 + 🔒图标

### 错误提示

```json
{
  "error": "No read permission for directory",
  "path": "/root",
  "hint": "Check directory permissions or run with appropriate privileges"
}
```

## 安全考虑

### 为什么不阻止所有系统目录？

1. **权限系统已足够**
   - Linux文件权限自然控制访问
   - 无读权限的目录会自动标记为不可访问
   - 不需要应用层额外限制

2. **合法使用场景**
   - `/opt` - 组织可能在/opt存储项目
   - `/var` - 日志和数据目录
   - `/mnt` - 挂载的网络存储

3. **最小权限原则**
   - 只阻止真正危险的目录（/proc, /sys, /dev）
   - 其他由文件系统权限控制

### 安全建议

**生产环境：**
1. 使用专用用户运行应用
2. 设置合理的文件权限
3. 使用AppArmor或SELinux
4. 定期审计访问日志

**开发环境：**
1. 默认配置已足够安全
2. 如需特殊权限，使用sudo谨慎操作

## 故障排查

### 问题1：仍然无法访问某目录

**检查权限：**
```bash
ls -la /path/to/directory
```

**解决：**
```bash
# 添加读权限
sudo chmod +rx /path/to/directory

# 或切换到有权限的用户
```

### 问题2：某些目录显示灰色🔒

这是正常的！表示该目录存在但无读权限。

**解决：**
```bash
# 检查权限
ls -la /path/to/directory

# 修改权限（谨慎）
sudo chmod +rx /path/to/directory
```

### 问题3：想访问被禁止的目录

**检查是否在黑名单：**
```bash
# 测试
curl -X POST http://localhost:3000/api/filesystem/browse \
  -H "Content-Type: application/json" \
  -d '{"path":"/proc"}'
```

**如果是合法需求，修改配置：**
```typescript
// backend/src/routes/filesystem.ts
const DEFAULT_CONFIG = {
  restrictedPaths: [
    '/root',
    '/proc',  // 如果需要访问，移除这一行
    '/sys',
    '/dev'
  ]
}
```

## 测试清单

- [ ] 能浏览根目录 `/`
- [ ] 能浏览 `/home`
- [ ] 能浏览 `/opt`
- [ ] 能浏览 `/mnt`（如果存在）
- [ ] 能浏览 `/var`
- [ ] 不能浏览 `/root`
- [ ] 不能浏览 `/proc`
- [ ] 不可访问目录显示灰色🔒
- [ ] 错误提示清晰

## 相关文档

- 网络配置: [docs/network-configuration.md](network-configuration.md)
- API代理修复: [docs/network-api-proxy-fix.md](network-api-proxy-fix.md)

---

**修复完成！重启后端后即可访问更多系统目录。** ✅
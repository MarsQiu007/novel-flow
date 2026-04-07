#!/bin/bash

echo "=== WebSocket URL构建测试 ==="
echo ""

echo "1. 模拟localhost访问（期望 ws://localhost:3000）"
node -e "
const getWebSocketUrl = () => {
  const protocol = 'http:';
  const hostname = 'localhost';
  const wsProtocol = protocol === 'https:' ? 'wss:' : 'ws:';
  return \`\${wsProtocol}//\${hostname}:3000\`;
};
console.log('  结果:', getWebSocketUrl());
"

echo ""
echo "2. 模拟局域网访问（期望 ws://192.168.179.193:3000）"
node -e "
const getWebSocketUrl = () => {
  const protocol = 'http:';
  const hostname = '192.168.179.193';
  const wsProtocol = protocol === 'https:' ? 'wss:' : 'ws:';
  return \`\${wsProtocol}//\${hostname}:3000\`;
};
console.log('  结果:', getWebSocketUrl());
"

echo ""
echo "3. 测试后端WebSocket端口"
echo "  检查端口3000监听状态:"
ss -tulnp | grep 3000 | awk '{print "  "$0}'

echo ""
echo "4. 测试后端WebSocket服务响应"
echo "  尝试WebSocket握手:"
curl -i -N -H "Connection: Upgrade" -H "Upgrade: websocket" -H "Sec-WebSocket-Key: test" -H "Sec-WebSocket-Version: 13" http://localhost:3000/socket.io/ 2>&1 | head -10

echo ""
echo "=== 浏览器测试步骤 ==="
echo ""
echo "1. 清空浏览器缓存并强制刷新（Ctrl+Shift+R）"
echo "2. 打开开发者工具（F12）→ Console"
echo "3. 观察日志输出："
echo "   应该看到："
echo "   [WebSocket] Connecting to: ws://192.168.179.193:3000"
echo "   [WebSocket] Current page: http://192.168.179.193:5173/..."
echo "   [WebSocket] Connected successfully"
echo ""
echo "4. 切换到Network标签 → WS子标签"
echo "   应该看到："
echo "   - 名为 socket.io 的连接"
echo "   - Status: 101 Switching Protocols"
echo "   - Type: websocket"
echo ""
#!/bin/bash

# WebSocket连接测试脚本

echo "=== WebSocket连接测试 ==="
echo ""

# 测试1: 检查后端HTTP服务
echo "1. 测试后端HTTP服务:"
curl -s http://localhost:3000/health | jq . && echo "✅ HTTP服务正常" || echo "❌ HTTP服务异常"

echo ""
echo "2. 测试局域网HTTP服务:"
curl -s http://192.168.179.193:3000/health | jq . && echo "✅ 局域网HTTP正常" || echo "❌ 局域网HTTP异常"

echo ""
echo "3. 检查WebSocket端口:"
ss -tulnp | grep 3000 && echo "✅ 端口3000正常监听" || echo "❌ 端口3000未监听"

echo ""
echo "4. 检查后端WebSocket初始化日志:"
tail -20 logs/backend.log | grep -i "websocket\|socket.io" | tail -5

echo ""
echo "5. 检查前端连接代码:"
echo "前端WebSocket URL构建逻辑:"
grep -A3 "getApiBaseUrl" frontend/src/stores/agent.ts | head -5

echo ""
echo "=== 测试完成 ==="
echo ""
echo "📋 浏览器测试步骤:"
echo "1. 刷新浏览器（Ctrl+F5）"
echo "2. 打开开发者工具 → Network → WS标签"
echo "3. 创建新项目"
echo "4. 观察WebSocket连接状态"
echo ""
echo "预期结果："
echo "✅ WebSocket连接成功（状态码101）"
echo "✅ 控制台显示 '[WebSocket] Connected successfully'"
echo "✅ Network标签显示WebSocket连接保持打开"
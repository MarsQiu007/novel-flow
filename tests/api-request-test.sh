#!/bin/bash

# API请求测试 - 验证参数序列化和路由

echo "=== API请求测试套件 ==="
echo ""

echo "测试1: 空请求体（应该返回200，默认home目录）"
echo "模拟：api.post('/api/filesystem/browse', undefined) → body: undefined"
curl -s -X POST http://localhost:3000/api/filesystem/browse \
  -H "Content-Type: application/json" | jq -r '.currentPath' && echo "✅ PASS" || echo "❌ FAIL"

echo ""
echo "测试2: 空对象（应该返回200，默认home目录）"
echo "模拟：api.post('/api/filesystem/browse', {path: undefined}) → body: '{}'"
curl -s -X POST http://localhost:3000/api/filesystem/browse \
  -H "Content-Type: application/json" \
  -d '{}' | jq -r '.currentPath' && echo "✅ PASS" || echo "❌ FAIL"

echo ""
echo "测试3: 空字符串path（应该返回200）"
echo "模拟：api.post('/api/filesystem/browse', {path: ''}) → body: '{\"path\":\"\"}'"
curl -s -X POST http://localhost:3000/api/filesystem/browse \
  -H "Content-Type: application/json" \
  -d '{"path":""}' | jq -r '.currentPath' && echo "✅ PASS" || echo "❌ FAIL"

echo ""
echo "测试4: 字符串'undefined'（应该返回404）"
echo "这是BUG情况：某个地方把undefined转成了字符串"
curl -s -X POST http://localhost:3000/api/filesystem/browse \
  -H "Content-Type: application/json" \
  -d '{"path":"undefined"}' | jq -r '.error' && echo "✅ PASS (expected 404)" || echo "❌ FAIL"

echo ""
echo "测试5: 有效路径（应该返回200）"
curl -s -X POST http://localhost:3000/api/filesystem/browse \
  -H "Content-Type: application/json" \
  -d '{"path":"/home"}' | jq -r '.currentPath' && echo "✅ PASS" || echo "❌ FAIL"

echo ""
echo "测试6: 通过Vite代理访问（前端实际使用方式）"
curl -s -X POST http://localhost:5173/api/filesystem/browse \
  -H "Content-Type: application/json" \
  -d '{}' | jq -r '.currentPath' && echo "✅ PASS" || echo "❌ FAIL"

echo ""
echo "测试7: 局域网通过Vite代理访问"
curl -s -X POST http://192.168.179.193:5173/api/filesystem/browse \
  -H "Content-Type: application/json" \
  -d '{}' | jq -r '.currentPath' && echo "✅ PASS" || echo "❌ FAIL"

echo ""
echo "=== 测试完成 ==="
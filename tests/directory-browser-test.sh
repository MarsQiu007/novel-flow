#!/bin/bash

# DirectoryBrowser功能完整测试

echo "=== DirectoryBrowser功能测试套件 ==="
echo ""

BASE_URL="http://localhost:3000"

echo "测试1: 浏览目录（默认home）"
result=$(curl -s -X POST $BASE_URL/api/filesystem/browse \
  -H "Content-Type: application/json" \
  -d '{}')
echo "$result" | jq -r '.currentPath' && echo "✅ PASS" || echo "❌ FAIL"

echo ""
echo "测试2: 浏览指定路径"
result=$(curl -s -X POST $BASE_URL/api/filesystem/browse \
  -H "Content-Type: application/json" \
  -d '{"path":"/home"}')
if echo "$result" | jq -e '.directories | length > 0' > /dev/null; then
  echo "✅ PASS - 找到 $(echo "$result" | jq '.directories | length') 个目录"
else
  echo "❌ FAIL"
fi

echo ""
echo "测试3: 创建新目录"
result=$(curl -s -X POST $BASE_URL/api/filesystem/create \
  -H "Content-Type: application/json" \
  -d "{\"parentPath\":\"/home/mars\",\"dirName\":\"test-api-dir-$RANDOM\"}")
if echo "$result" | jq -e '.success == true' > /dev/null; then
  created_path=$(echo "$result" | jq -r '.path')
  echo "✅ PASS - 创建: $created_path"
  # 清理
  rmdir "$created_path" 2>/dev/null
else
  echo "❌ FAIL"
fi

echo ""
echo "测试4: 创建已存在的目录（应该失败）"
# 先创建一个目录
curl -s -X POST $BASE_URL/api/filesystem/create \
  -H "Content-Type: application/json" \
  -d '{"parentPath":"/home/mars","dirName":"test-existing"}' > /dev/null

result=$(curl -s -X POST $BASE_URL/api/filesystem/create \
  -H "Content-Type: application/json" \
  -d '{"parentPath":"/home/mars","dirName":"test-existing"}')
if echo "$result" | jq -e '.success == false and .error == "Directory already exists"' > /dev/null; then
  echo "✅ PASS - 正确拒绝创建已存在的目录"
else
  echo "❌ FAIL"
fi
rmdir /home/mars/test-existing 2>/dev/null

echo ""
echo "测试5: 无效目录名（路径遍历攻击）"
result=$(curl -s -X POST $BASE_URL/api/filesystem/create \
  -H "Content-Type: application/json" \
  -d '{"parentPath":"/home/mars","dirName":"../etc"}')
if echo "$result" | jq -e '.success == false and .error == "Invalid directory name"' > /dev/null; then
  echo "✅ PASS - 正确拒绝无效目录名"
else
  echo "❌ FAIL"
fi

echo ""
echo "测试6: 验证路径（存在的可写目录）"
result=$(curl -s -X POST $BASE_URL/api/filesystem/validate \
  -H "Content-Type: application/json" \
  -d '{"path":"/home/mars"}')
if echo "$result" | jq -e '.valid == true and .writable == true' > /dev/null; then
  echo "✅ PASS - 路径验证成功"
else
  echo "❌ FAIL"
fi

echo ""
echo "测试7: 验证路径（不存在的目录，但父目录可写）"
result=$(curl -s -X POST $BASE_URL/api/filesystem/validate \
  -H "Content-Type: application/json" \
  -d '{"path":"/home/mars/new-output-dir"}')
if echo "$result" | jq -e '.valid == true and .writable == true and .exists == false' > /dev/null; then
  echo "✅ PASS - 正确识别不存在的目录，但可创建"
else
  echo "❌ FAIL"
fi

echo ""
echo "测试8: 受限目录访问（/root）"
result=$(curl -s -X POST $BASE_URL/api/filesystem/browse \
  -H "Content-Type: application/json" \
  -d '{"path":"/root"}')
if echo "$result" | jq -e '.error | contains("Access denied") or contains("restricted")' > /dev/null; then
  echo "✅ PASS - 正确拒绝访问受限目录"
else
  echo "❌ FAIL - 可能未正确实施安全限制"
fi

echo ""
echo "测试9: 通过Vite代理访问"
result=$(curl -s -X POST http://localhost:5173/api/filesystem/browse \
  -H "Content-Type: application/json" \
  -d '{}')
if echo "$result" | jq -e '.currentPath' > /dev/null; then
  echo "✅ PASS - Vite代理工作正常"
else
  echo "❌ FAIL"
fi

echo ""
echo "测试10: 局域网访问（模拟）"
result=$(curl -s -X POST http://192.168.179.193:5173/api/filesystem/browse \
  -H "Content-Type: application/json" \
  -d '{}')
if echo "$result" | jq -e '.currentPath' > /dev/null; then
  echo "✅ PASS - 局域网访问正常"
else
  echo "❌ FAIL"
fi

echo ""
echo "=== 测试完成 ==="
echo ""
echo "📋 测试总结："
echo "  - 目录浏览功能"
echo "  - 目录创建功能"
echo "  - 安全验证（路径遍历、受限目录）"
echo "  - 路径验证功能"
echo "  - Vite代理访问"
echo "  - 局域网访问"
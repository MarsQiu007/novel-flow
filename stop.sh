#!/bin/bash

# Novel Flow 服务停止脚本
# 停止前后端服务

# 颜色定义
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# 项目根目录
PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PID_DIR="$PROJECT_ROOT/.pids"

echo -e "${GREEN}═══════════════════════════════════════${NC}"
echo -e "${GREEN}   Novel Flow 服务停止脚本${NC}"
echo -e "${GREEN}═══════════════════════════════════════${NC}"
echo ""

# 停止服务函数
stop_service() {
    local name=$1
    local pid_file=$2
    local port=$3

    echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
    echo -e "${BLUE}🛑 停止 $name${NC}"
    echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"

    if [ ! -f "$pid_file" ]; then
        echo -e "${YELLOW}⚠️  PID文件不存在，$name 可能未运行${NC}"

        # 检查端口是否有进程
        if netstat -tuln 2>/dev/null | grep -q ":$port " || ss -tuln 2>/dev/null | grep -q ":$port "; then
            echo -e "${YELLOW}   检测到端口 $port 被占用，尝试终止...${NC}"

            # 查找占用端口的进程
            local pid=$(lsof -ti:$port 2>/dev/null || netstat -tulnp 2>/dev/null | grep ":$port " | awk '{print $7}' | cut -d'/' -f1)

            if [ -n "$pid" ]; then
                kill $pid 2>/dev/null && echo -e "${GREEN}✅ 已终止进程 $pid${NC}" || echo -e "${RED}❌ 无法终止进程 $pid${NC}"
            fi
        fi
        return
    fi

    local pid=$(cat "$pid_file")

    if ! ps -p $pid > /dev/null 2>&1; then
        echo -e "${YELLOW}⚠️  $name 未运行 (PID: $pid)${NC}"
        rm -f "$pid_file"
        return
    fi

    echo -e "${BLUE}→ 正在停止 $name (PID: $pid)...${NC}"

    # 发送SIGTERM信号
    kill $pid 2>/dev/null

    # 等待进程退出
    local attempts=0
    while ps -p $pid > /dev/null 2>&1 && [ $attempts -lt 10 ]; do
        sleep 0.5
        attempts=$((attempts + 1))
    done

    # 如果进程还在运行，强制终止
    if ps -p $pid > /dev/null 2>&1; then
        echo -e "${YELLOW}   进程未响应，强制终止...${NC}"
        kill -9 $pid 2>/dev/null
    fi

    # 清理PID文件
    rm -f "$pid_file"

    echo -e "${GREEN}✅ $name 已停止${NC}"
    echo ""
}

# 停止后端服务
stop_service "后端服务" "$PID_DIR/backend.pid" 3000

# 停止前端服务
stop_service "前端服务" "$PID_DIR/frontend.pid" 5173

# 清理僵尸进程
echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${BLUE}🧹 清理僵尸进程${NC}"
echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"

# 查找并清理可能的残留进程
for port in 3000 5173; do
    pid=$(lsof -ti:$port 2>/dev/null)
    if [ -n "$pid" ]; then
        echo -e "${YELLOW}⚠️  发现端口 $port 被进程 $pid 占用${NC}"
        kill $pid 2>/dev/null && echo -e "${GREEN}✅ 已终止进程 $pid${NC}" || echo -e "${RED}❌ 无法终止进程 $pid (可能需要权限)${NC}"
    fi
done

echo ""
echo -e "${GREEN}═══════════════════════════════════════${NC}"
echo -e "${GREEN}   ✅ 所有服务已停止${NC}"
echo -e "${GREEN}═══════════════════════════════════════${NC}"
echo ""
echo -e "${BLUE}💡 提示：使用 ./start.sh 重新启动服务${NC}"
echo ""
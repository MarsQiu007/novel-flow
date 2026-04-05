#!/bin/bash

# Novel Flow 服务启动脚本
# 启动前后端服务，支持局域网访问

set -e

# 颜色定义
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# 项目根目录
PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$PROJECT_ROOT/backend"
FRONTEND_DIR="$PROJECT_ROOT/frontend"

# PID文件目录
PID_DIR="$PROJECT_ROOT/.pids"
mkdir -p "$PID_DIR"

# 日志目录
LOG_DIR="$PROJECT_ROOT/logs"
mkdir -p "$LOG_DIR"

# 获取本机IP
get_local_ip() {
    hostname -I | awk '{print $1}'
}

# 检查服务是否运行
is_running() {
    local pid_file=$1
    if [ -f "$pid_file" ]; then
        local pid=$(cat "$pid_file")
        if ps -p $pid > /dev/null 2>&1; then
            return 0
        fi
    fi
    return 1
}

# 等待服务启动
wait_for_service() {
    local port=$1
    local name=$2
    local max_attempts=30
    local attempt=0

    echo -e "${BLUE}⏳ 等待 $name 启动...${NC}"

    while [ $attempt -lt $max_attempts ]; do
        if netstat -tuln 2>/dev/null | grep -q ":$port " || ss -tuln 2>/dev/null | grep -q ":$port "; then
            echo -e "${GREEN}✅ $name 已启动 (端口 $port)${NC}"
            return 0
        fi
        sleep 0.5
        attempt=$((attempt + 1))
    done

    echo -e "${RED}❌ $name 启动超时${NC}"
    return 1
}

echo -e "${GREEN}═══════════════════════════════════════${NC}"
echo -e "${GREEN}   Novel Flow 服务启动脚本${NC}"
echo -e "${GREEN}═══════════════════════════════════════${NC}"
echo ""

# 检查.env文件
if [ ! -f "$BACKEND_DIR/.env" ]; then
    echo -e "${YELLOW}⚠️  后端.env文件不存在，正在创建...${NC}"
    if [ -f "$PROJECT_ROOT/.env.example" ]; then
        cp "$PROJECT_ROOT/.env.example" "$BACKEND_DIR/.env"
        echo -e "${GREEN}✅ 已从.env.example创建.env文件${NC}"
        echo -e "${YELLOW}   请编辑 backend/.env 配置您的API密钥${NC}"
    else
        echo -e "${RED}❌ .env.example 文件不存在${NC}"
        exit 1
    fi
fi

# 获取本机IP
LOCAL_IP=$(get_local_ip)
echo -e "${BLUE}📍 本机IP: $LOCAL_IP${NC}"
echo ""

# 启动后端服务
echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${BLUE}🔧 启动后端服务${NC}"
echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"

BACKEND_PID_FILE="$PID_DIR/backend.pid"

if is_running "$BACKEND_PID_FILE"; then
    echo -e "${YELLOW}⚠️  后端服务已在运行中${NC}"
else
    echo -e "${BLUE}→ 启动后端 (端口 3000)...${NC}"
    cd "$BACKEND_DIR"

    # 启动后端服务，保存PID
    nohup bun run src/index.ts > "$LOG_DIR/backend.log" 2>&1 &
    echo $! > "$BACKEND_PID_FILE"

    cd "$PROJECT_ROOT"

    # 等待后端启动
    if wait_for_service 3000 "后端服务"; then
        BACKEND_PID=$(cat "$BACKEND_PID_FILE")
        echo -e "${GREEN}   PID: $BACKEND_PID${NC}"
        echo -e "${GREEN}   日志: $LOG_DIR/backend.log${NC}"
    else
        echo -e "${RED}❌ 后端服务启动失败，请查看日志: $LOG_DIR/backend.log${NC}"
        exit 1
    fi
fi

echo ""

# 启动前端服务
echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${BLUE}🎨 启动前端服务${NC}"
echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"

FRONTEND_PID_FILE="$PID_DIR/frontend.pid"

if is_running "$FRONTEND_PID_FILE"; then
    echo -e "${YELLOW}⚠️  前端服务已在运行中${NC}"
else
    echo -e "${BLUE}→ 启动前端 (端口 5173)...${NC}"
    cd "$FRONTEND_DIR"

    # 启动前端服务，保存PID
    nohup bun run dev > "$LOG_DIR/frontend.log" 2>&1 &
    echo $! > "$FRONTEND_PID_FILE"

    cd "$PROJECT_ROOT"

    # 等待前端启动
    if wait_for_service 5173 "前端服务"; then
        FRONTEND_PID=$(cat "$FRONTEND_PID_FILE")
        echo -e "${GREEN}   PID: $FRONTEND_PID${NC}"
        echo -e "${GREEN}   日志: $LOG_DIR/frontend.log${NC}"
    else
        echo -e "${RED}❌ 前端服务启动失败，请查看日志: $LOG_DIR/frontend.log${NC}"
        exit 1
    fi
fi

echo ""
echo -e "${GREEN}═══════════════════════════════════════${NC}"
echo -e "${GREEN}   ✅ 所有服务启动成功！${NC}"
echo -e "${GREEN}═══════════════════════════════════════${NC}"
echo ""
echo -e "${BLUE}🌐 访问地址：${NC}"
echo ""
echo -e "   ${GREEN}本机访问：${NC}"
echo -e "     前端:  http://localhost:5173"
echo -e "     后端:  http://localhost:3000"
echo -e "     API:   http://localhost:3000/health"
echo ""
if [ -n "$LOCAL_IP" ]; then
    echo -e "   ${GREEN}局域网访问：${NC}"
    echo -e "     前端:  http://$LOCAL_IP:5173"
    echo -e "     后端:  http://$LOCAL_IP:3000"
    echo -e "     API:   http://$LOCAL_IP:3000/health"
    echo ""
fi
echo -e "${BLUE}📝 管理命令：${NC}"
echo -e "   停止服务:   ./stop.sh"
echo -e "   重启服务:   ./restart.sh"
echo -e "   查看状态:   ./status.sh"
echo ""
echo -e "${BLUE}📋 日志文件：${NC}"
echo -e "   后端日志: $LOG_DIR/backend.log"
echo -e "   前端日志: $LOG_DIR/frontend.log"
echo ""
echo -e "${YELLOW}💡 提示：按 Ctrl+C 不会停止后台服务，请使用 ./stop.sh 停止${NC}"
echo ""
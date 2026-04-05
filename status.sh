#!/bin/bash

# Novel Flow 服务状态查看脚本

# 颜色定义
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# 项目根目录
PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PID_DIR="$PROJECT_ROOT/.pids"
LOG_DIR="$PROJECT_ROOT/logs"

echo -e "${GREEN}═══════════════════════════════════════${NC}"
echo -e "${GREEN}   Novel Flow 服务状态${NC}"
echo -e "${GREEN}═══════════════════════════════════════${NC}"
echo ""

# 获取本机IP
LOCAL_IP=$(hostname -I | awk '{print $1}')

# 检查服务状态
check_service() {
    local name=$1
    local pid_file=$2
    local port=$3

    echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
    echo -e "${BLUE}$name${NC}"
    echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"

    # 检查PID文件
    if [ -f "$pid_file" ]; then
        local pid=$(cat "$pid_file")
        if ps -p $pid > /dev/null 2>&1; then
            echo -e "${GREEN}✅ 状态: 运行中${NC}"
            echo -e "   PID: $pid"

            # 检查端口
            if netstat -tuln 2>/dev/null | grep -q ":$port " || ss -tuln 2>/dev/null | grep -q ":$port "; then
                local listen_addr=$(netstat -tuln 2>/dev/null | grep ":$port " | awk '{print $4}' | cut -d: -f1 | head -1)
                if [ -z "$listen_addr" ]; then
                    listen_addr=$(ss -tuln 2>/dev/null | grep ":$port " | awk '{print $4}' | cut -d: -f1 | head -1)
                fi
                echo -e "   端口: $port (监听: ${listen_addr:-0.0.0.0})"
                echo -e "   本机: http://localhost:$port"
                if [ -n "$LOCAL_IP" ]; then
                    echo -e "   局域网: http://$LOCAL_IP:$port"
                fi
            else
                echo -e "${YELLOW}   ⚠️  端口 $port 未监听${NC}"
            fi

            # CPU和内存使用
            local cpu_mem=$(ps -p $pid -o %cpu,%mem --no-headers 2>/dev/null)
            if [ -n "$cpu_mem" ]; then
                echo -e "   CPU/内存: $cpu_mem"
            fi

            # 运行时间
            local uptime=$(ps -p $pid -o etime --no-headers 2>/dev/null | xargs)
            if [ -n "$uptime" ]; then
                echo -e "   运行时间: $uptime"
            fi

        else
            echo -e "${RED}❌ 状态: 已停止 (PID文件存在但进程不存在)${NC}"
            echo -e "   PID: $pid (无效)"
        fi
    else
        echo -e "${YELLOW}⚠️  状态: 未运行 (无PID文件)${NC}"

        # 检查端口是否被其他进程占用
        if netstat -tuln 2>/dev/null | grep -q ":$port " || ss -tuln 2>/dev/null | grep -q ":$port "; then
            echo -e "${YELLOW}   端口 $port 被其他进程占用${NC}"
        fi
    fi

    echo ""
}

# 检查后端服务
check_service "后端服务" "$PID_DIR/backend.pid" 3000

# 检查前端服务
check_service "前端服务" "$PID_DIR/frontend.pid" 5173

# 显示日志文件
echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${BLUE}日志文件${NC}"
echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"

if [ -f "$LOG_DIR/backend.log" ]; then
    echo -e "后端日志: $LOG_DIR/backend.log"
    echo -e "  最后10行:"
    tail -10 "$LOG_DIR/backend.log" | sed 's/^/  /'
fi

echo ""

if [ -f "$LOG_DIR/frontend.log" ]; then
    echo -e "前端日志: $LOG_DIR/frontend.log"
    echo -e "  最后10行:"
    tail -10 "$LOG_DIR/frontend.log" | sed 's/^/  /'
fi

echo ""

# 快速测试
echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${BLUE}连接测试${NC}"
echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"

# 测试后端健康检查
echo -e "后端健康检查:"
if curl -s http://localhost:3000/health > /dev/null 2>&1; then
    echo -e "${GREEN}  ✅ localhost:3000 可访问${NC}"
else
    echo -e "${RED}  ❌ localhost:3000 不可访问${NC}"
fi

if [ -n "$LOCAL_IP" ]; then
    if curl -s http://$LOCAL_IP:3000/health > /dev/null 2>&1; then
        echo -e "${GREEN}  ✅ $LOCAL_IP:3000 可访问${NC}"
    else
        echo -e "${RED}  ❌ $LOCAL_IP:3000 不可访问${NC}"
    fi
fi

echo ""
echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${BLUE}管理命令${NC}"
echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "  启动: ./start.sh"
echo -e "  停止: ./stop.sh"
echo -e "  重启: ./restart.sh"
echo -e "  状态: ./status.sh"
echo ""
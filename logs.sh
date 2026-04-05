#!/bin/bash

# Novel Flow 日志查看脚本

# 颜色定义
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# 项目根目录
PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LOG_DIR="$PROJECT_ROOT/logs"

# 显示用法
usage() {
    echo -e "${GREEN}用法：${NC}"
    echo -e "  $0 [选项]"
    echo ""
    echo -e "${BLUE}选项：${NC}"
    echo -e "  backend    查看后端日志"
    echo -e "  frontend   查看前端日志"
    echo -e "  all        查看所有日志"
    echo -e "  -f         实时跟踪日志 (tail -f)"
    echo -e "  -n N       显示最后N行 (默认50)"
    echo ""
    echo -e "${BLUE}示例：${NC}"
    echo -e "  $0 backend           # 查看后端最后50行"
    echo -e "  $0 frontend -f       # 实时跟踪前端日志"
    echo -e "  $0 backend -n 100    # 查看后端最后100行"
    echo ""
}

# 默认参数
SERVICE=""
FOLLOW=false
LINES=50

# 解析参数
while [[ $# -gt 0 ]]; do
    case $1 in
        backend|frontend|all)
            SERVICE=$1
            shift
            ;;
        -f|--follow)
            FOLLOW=true
            shift
            ;;
        -n|--lines)
            LINES=$2
            shift 2
            ;;
        -h|--help)
            usage
            exit 0
            ;;
        *)
            echo -e "${RED}未知参数: $1${NC}"
            usage
            exit 1
            ;;
    esac
done

# 如果没有指定服务，显示用法
if [ -z "$SERVICE" ]; then
    usage
    exit 0
fi

# 查看日志函数
view_log() {
    local name=$1
    local log_file=$2

    if [ ! -f "$log_file" ]; then
        echo -e "${YELLOW}⚠️  日志文件不存在: $log_file${NC}"
        return
    fi

    echo -e "${GREEN}═══════════════════════════════════════${NC}"
    echo -e "${GREEN}   $name 日志${NC}"
    echo -e "${GREEN}═══════════════════════════════════════${NC}"
    echo ""

    if [ "$FOLLOW" = true ]; then
        echo -e "${BLUE}实时跟踪 $name 日志 (Ctrl+C 退出)...${NC}"
        echo ""
        tail -f "$log_file"
    else
        echo -e "${BLUE}最后 $LINES 行:${NC}"
        echo ""
        tail -n "$LINES" "$log_file"
    fi

    echo ""
}

# 显示日志
case $SERVICE in
    backend)
        view_log "后端服务" "$LOG_DIR/backend.log"
        ;;
    frontend)
        view_log "前端服务" "$LOG_DIR/frontend.log"
        ;;
    all)
        view_log "后端服务" "$LOG_DIR/backend.log"
        view_log "前端服务" "$LOG_DIR/frontend.log"
        ;;
esac
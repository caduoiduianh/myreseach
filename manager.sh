#!/bin/bash

# Configuration
ROOT_DIR=~/Host_Competition
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color

# 1. CHỈ BẬT HẠ TẦNG (Web + DB + Challenges)
function start_infra() {
    echo -e "${GREEN} [STEP 1] Starting Infrastructure ONLY...${NC}"
    cd "$ROOT_DIR" || exit

    # Lệnh này sẽ bỏ qua Bot vì Bot thuộc profile 'game_logic'
    docker compose up -d --build --remove-orphans

    echo -e "${GREEN} INFRASTRUCTURE IS READY!${NC}"
    echo -e "   - Web: http://192.168.56.102:3000"
    echo -e "   - Action: Please go to Web and Initialize Competition NOW."
}

# 2. CHỈ BẬT BOT (Game Logic)
function start_bot() {
    echo -e "${CYAN} [STEP 2] Starting Bot (Flag Rotator & Checker)...${NC}"
    cd "$ROOT_DIR" || exit

    # Xóa bot cũ để tránh lỗi mạng
    docker rm -f ctf_bot > /dev/null 2>&1

    # Gọi profile 'game_logic' để bật riêng con Bot
    docker compose --profile game_logic up -d --build game_bot
    
    echo -e "${GREEN} ✅ BOT STARTED!${NC}"
    echo -e "   - View logs: ./manager.sh monitor"
}

# 3. TẮT BOT (Giữ nguyên Web)
function stop_bot() {
    echo -e "${YELLOW} Stopping Bot...${NC}"
    docker compose stop game_bot
    echo -e "Bot stopped. Scoreboard is frozen."
}

# 4. LOG BOT
function monitor() {
    docker logs -f ctf_bot
}

# 5. shutting down
function destroy_all() {
    echo -e "${RED} [!!!] DANGER: YOU ARE ABOUT TO DELETE ALL DATA [!!!] ${NC}"
    read -p "Are you sure? (y/N): " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        echo "Cancelled."
        return 1
    fi
    
    echo -e "${RED} Wiping everything...${NC}"
    docker compose --profile game_logic down -v
    echo "System Offline & Data Cleared."
}

# Menu
case "$1" in
    start)      start_infra ;;
    game-start) start_bot ;;
    game-stop)  stop_bot ;;
    monitor)    monitor ;;
    stop)       destroy_all ;;
    status)     docker ps --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}" ;;
    *)          echo "Usage: $0 {start|game-start|game-stop|monitor|stop|status}" ;;
esac
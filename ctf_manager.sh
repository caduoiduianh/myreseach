#!/bin/bash

# Configuration
ROOT_DIR="/home/ctf/Host_Competition"
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color

# 1. START INFRASTRUCTURE ONLY (Web + DB + Challenges + Auto-configure VPN)
function start_infra() {
    cd "$ROOT_DIR" || exit

    echo -e "${GREEN} [STEP 0] Generating Infrastructure Blueprints...${NC}"
    python3 scripts/build_infra.py
    
    if [ $? -ne 0 ]; then
        echo -e "${RED} [!] Failed to generate infrastructure. Please check the errors above.${NC}"
        exit 1
    fi

    echo -e "${GREEN} [STEP 1] Starting Core Infrastructure...${NC}"
    docker compose up -d --build --remove-orphans
    
    if [ $? -ne 0 ]; then
        echo -e "${RED} [!] FATAL ERROR: Core Infrastructure failed to start! Please check the Docker logs above.${NC}"
        exit 1
    fi

    echo -e "${CYAN} [STEP 1.5] Generating & Starting Wireguard VPN...${NC}"
    # --- BẢN FIX ÁN MẠNG: CHỈ GIẾT MÌNH VPN, KHÔNG DOWN TOÀN DỰ ÁN ---
    docker rm -f ctf_vpn > /dev/null 2>&1
    sudo rm -rf vpn_data/
    
    python3 scripts/build_vpn.py
    
    if [ $? -ne 0 ]; then
        echo -e "${RED} [!] Failed to generate VPN configs. Please check the errors above.${NC}"
        exit 1
    fi

    # Chỉ up thêm VPN vào chung mạng, không đụng chạm dàn Core
    docker compose -f docker-compose-wg.yml up -d

    echo -e "${GREEN} ✅ INFRASTRUCTURE & VPN ARE READY!${NC}"
    echo -e "   - Admin Platform : http://192.168.56.102:3000/admin"
    echo -e "   - Main Platform  : http://192.168.56.102:3000"
    echo -e "   - VPN Management : http://192.168.56.102:51821 (WG-Easy UI)"
    echo -e "   - Action: Please go to Admin Platform and Initialize Competition NOW."
}

# 2. START BOT ONLY (Game Logic)
function start_bot() {
    echo -e "${CYAN} [STEP 2] Starting Bot (Flag Rotator & Checker)...${NC}"
    cd "$ROOT_DIR" || exit

    docker rm -f ctf_bot > /dev/null 2>&1
    docker compose --profile game_logic up -d --build game_bot
    
    echo -e "${GREEN} ✅ BOT STARTED!${NC}"
    echo -e "   - View logs: ./ctf_manager.sh monitor"
}

# 3. STOP BOT (Keep Web running)
function stop_bot() {
    echo -e "${YELLOW} Stopping Bot...${NC}"
    cd "$ROOT_DIR" || exit
    docker compose stop game_bot
    echo -e "Bot stopped. Scoreboard is frozen."
}

# 4. BOT LOGS
function monitor() {
    docker logs -f ctf_bot
}

# 5. SHUTDOWN (Wipe all Infrastructure + VPN)
function destroy_all() {
    echo -e "${RED} [!!!] DANGER: YOU ARE ABOUT TO COMPLETELY WIPE OUT THE ENTIRE CTF ENVIRONMENT [!!!] ${NC}"
    read -p "Are you sure? (y/N): " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        echo "Cancelled."
        return 1
    fi

    cd "$ROOT_DIR" || exit
    
    echo -e "${YELLOW} Destroying all Containers, Networks, and Volumes...${NC}"
    docker compose --profile game_logic down -v --remove-orphans > /dev/null 2>&1
    docker compose -f docker-compose-wg.yml down -v --remove-orphans > /dev/null 2>&1
    
    echo -e "${YELLOW} Deleting generated data and leftover configurations...${NC}"
    sudo rm -rf team_data/
    sudo rm -rf vpn_data/
    rm -f docker-compose.yml
    rm -f docker-compose-wg.yml

    echo -e "${GREEN} ✅ SYSTEM COMPLETELY WIPED! The environment is 100% clean.${NC}"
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
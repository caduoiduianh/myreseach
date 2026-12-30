#!/bin/bash

# Configuration
ROOT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)" || exit 1
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color

build_flags=(--build)
vpn_flags=()
if [[ ${CTF_OFFLINE:-0} == 1 ]]; then
    build_flags=(--no-build --pull never)
    vpn_flags=(--no-build --pull never)
fi

# 1. START INFRASTRUCTURE ONLY (Web + DB + Challenges + Auto-configure VPN)
function start_infra() {
    cd "$ROOT_DIR" || exit

    echo -e "${GREEN} [STEP 0] Generating Infrastructure Blueprints...${NC}"
    if [[ ! -f .env ]]; then
        echo "Missing .env. See README.md for installation or migration."
        return 1
    fi
    python3 scripts/build_infra.py
    
    if [ $? -ne 0 ]; then
        echo -e "${RED} [!] Failed to generate infrastructure. Please check the errors above.${NC}"
        exit 1
    fi

    python3 scripts/build_vpn.py || return 1
    docker compose --profile game_logic config --quiet || return 1
    docker compose -f docker-compose-wg.yml config --quiet || return 1
    echo -e "${GREEN} [STEP 1] Starting Core Infrastructure...${NC}"
    docker compose up -d "${build_flags[@]}"
    
    if [ $? -ne 0 ]; then
        echo -e "${RED} [!] FATAL ERROR: Core Infrastructure failed to start! Please check the Docker logs above.${NC}"
        exit 1
    fi

    echo -e "${CYAN} [STEP 1.5] Generating & Starting Wireguard VPN...${NC}"
    docker compose -f docker-compose-wg.yml up -d "${vpn_flags[@]}" --wait --wait-timeout 90 || return 1

    echo -e "${GREEN} ✅ INFRASTRUCTURE & VPN ARE READY!${NC}"
    echo "Admin 127.0.0.1:3000. VPN management 127.0.0.1:51821. Players 10.8.0.1:3000 over VPN."
    echo "Initialize only for a new competition. Reinitialization clears scores."
}

# 2. START BOT ONLY (Game Logic)
function start_bot() {
    echo -e "${CYAN} [STEP 2] Starting Bot (Flag Rotator & Checker)...${NC}"
    cd "$ROOT_DIR" || exit

    docker compose --profile game_logic up -d "${build_flags[@]}" --wait --wait-timeout 90 game_bot || {
        echo "Bot not ready. Check docker compose logs game_bot"
        return 1
    }
    
    echo -e "${GREEN} ✅ BOT READY! Use Admin Dashboard to control match time.${NC}"
    echo -e "   - View logs: ./ctf_manager.sh monitor"
}

# 3. STOP BOT (Keep Web running)
function stop_bot() {
    echo -e "${YELLOW} Stopping Bot. This does not pause scoring. Use Pause or End on Admin Dashboard first.${NC}"
    cd "$ROOT_DIR" || exit
    docker compose stop game_bot || return 1
    echo -e "Bot stopped. Other scoring routes remain active."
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
    docker compose -f docker-compose-wg.yml down -v || return 1
    docker compose --profile game_logic down -v --remove-orphans || return 1
    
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
    stop)       cd "$ROOT_DIR" || exit 1
                docker compose --profile game_logic stop &&
                docker compose -f docker-compose-wg.yml stop ;;
    destroy)    destroy_all ;;
    status)     docker ps --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}" ;;
    *)          echo "Usage: $0 {start|game-start|game-stop|monitor|stop|destroy|status}" ;;
esac
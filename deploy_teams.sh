#!/bin/bash

# Configuration
START_TEAM=1
END_TEAM=2  # We tried 2 teams first, if okay we can increase this
BASE_IP="192.168.56.102"

echo "Start deploying environment for $END_TEAM ..."

# Create a shared network ( if not exist )
docker network create ctf_network 2>/dev/null

for (( i=$START_TEAM; i<=END_TEAM; i++))
do 
    echo "--------------------------------"
    echo " Setting up for team $i... "

    # 1. Caculating port
    # Team 1: Web=8101, Reverse=8102, Crypto=8103, SSH=2201
    WEB_PORT=$((8000 + i*100 + 1 ))
    REV_PORT=$((8000 + i*100 + 2 ))
    CRYPTO_PORT=$((8000 + i*100 + 3 ))
    SSH_PORT=$(( 2200 + i ))

    # 2. Create another data folder ( This need to copy code into another way)
    # For team 1 can patched and not change anything in team 2
    TEAM_DIR="./team_data/team_$i"
    mkdir -p "$TEAM_DIR/web" "$TEAM_DIR/reverse" "$TEAM_DIR/crypto"
    echo " -> Copying challenges"
    cp -r ./challenges/web/* "$TEAM_DIR/web/"
    cp -r ./challenges/reverse/* "$TEAM_DIR/reverse/"
    cp -r ./challenges/crypto/* "$TEAM_DIR/crypto/"

    # 3. make another docker-compose file
    cat > docker-compose-team$i.yml <<EOF
version: '3'
services:
  team${i}_web:
    build: $TEAM_DIR/web
    container_name: team${i}_web
    ports:
      - "${WEB_PORT}:80"
    volumes:
      - ${TEAM_DIR}/web/flag.txt:/var/www/html/flag.txt
      - ${TEAM_DIR}/web/index.php:/var/www/html/index.php
    networks:
      - ctf_network
    restart: always

  team${i}_reverse:
    build: $TEAM_DIR/reverse
    container_name: team${i}_reverse
    ports:
      - "${REV_PORT}:1337"
    volumes:
      - ${TEAM_DIR}/reverse/flag.txt:/app/flag.txt
    networks:
      - ctf_network
    restart: always

  team${i}_crypto:
    build: $TEAM_DIR/crypto
    container_name: team${i}_crypto
    ports:
      - "${CRYPTO_PORT}:9003"
    volumes:
      - ${TEAM_DIR}/crypto/flag.txt:/app/flag.txt
    networks:
      - ctf_network
    restart: always

  team${i}_ssh:
    image: linuxserver/openssh-server
    container_name: team${i}_box
    ports:
      - "${SSH_PORT}:2222"
    environment:
      - PUID=1000
      - PGID=1000
      - USER_NAME=team${i}
      - USER_PASSWORD=password${i}
      - PASSWORD_ACCESS=true
    volumes:
      - ${TEAM_DIR}/web:/challenges/web
      - ${TEAM_DIR}/reverse:/challenges/reverse
      - ${TEAM_DIR}/crypto:/challenges/crypto
    networks:
      - ctf_network
    restart: unless-stopped

networks:
  ctf_network:
    external: true
EOF
    # 4. Run container
    echo " -> Deploying Team $i... "
    docker compose -f docker-compose-team$i.yml up -d --build --quiet-pull

    echo " Team $i done! SSH: $SSH_PORT | Web: $WEB_PORT "
done

echo " Your system is ready to shine up"
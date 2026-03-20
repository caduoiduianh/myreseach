import os
import shutil

# Fetch from .env or use default
HOST_IP = os.getenv("HOST_IP", "192.168.2.100") 
NUM_TEAMS = int(os.getenv("NUM_TEAMS", 4)) # Pick a numbers of team to generate team container

def setup_team_data(team_id):
    base_dir = f"./team_data/team_{team_id}"
    
    # Base template paths
    tpl_web = "./challenge_templates/web"
    tpl_rev = "./challenge_templates/reverse"
    tpl_cry = "./challenge_templates/crypto"
    
    # Remove old directory if it exists to start fresh
    if os.path.exists(base_dir):
        shutil.rmtree(base_dir)

    # Copy all files from Template to Team directory
    shutil.copytree(tpl_web, f"{base_dir}/web")
    shutil.copytree(tpl_rev, f"{base_dir}/reverse")
    shutil.copytree(tpl_cry, f"{base_dir}/crypto")
    
    # Create empty flag files
    open(f"{base_dir}/web_flag.txt", 'w').close()
    open(f"{base_dir}/rev_flag.txt", 'w').close()
    open(f"{base_dir}/cry_flag.txt", 'w').close()
    
    print(f"[*] Cloned Challenge Templates for Team {team_id}")

def generate_yaml():
    # RUN DATA SETUP FIRST FOR ALL TEAMS
    for i in range(1, NUM_TEAMS + 1):
        setup_team_data(i)

    # INITIALIZE YAML
    yaml_content = f"""version: '3.8'

networks:
  island_net:
    driver: bridge
    ipam:
      config:
        - subnet: 172.25.0.0/16
          gateway: 172.25.0.1

volumes:
  mongo_data: null

services:
  ctf_mongo:
    image: mongo:7.0
    container_name: ctf_mongo
    restart: unless-stopped
    environment:
      MONGO_INITDB_ROOT_USERNAME: admin
      MONGO_INITDB_ROOT_PASSWORD: REDACTED
    volumes:
      - mongo_data:/data/db
      - ./core_services/ctf-platform/setup-database.js:/docker-entrypoint-initdb.d/setup-database.js:ro
    networks:
      island_net:
        ipv4_address: 172.25.0.6

  ctf_core:
    build: ./core_services/ctf-platform
    container_name: ctf_core
    user: root
    ports:
      - "3000:3000"
    environment:
      - MONGODB_URI=mongodb://admin:REDACTED@172.25.0.6:27017/ctf-platform?authSource=admin
    volumes:
      - ./team_data:/app/team_data_mount:ro 
      - /var/run/docker.sock:/var/run/docker.sock
    networks:
      island_net:
        ipv4_address: 172.25.0.5
    depends_on:
      - ctf_mongo

  game_bot:
    profiles: ["game_logic"] 
    build: ./core_services/game_controller
    container_name: ctf_bot
    environment:
      - API_URL=http://ctf_core:3000
      - ADMIN_TOKEN=REDACTED
      - HOST_IP={HOST_IP}
      - NUM_TEAMS={NUM_TEAMS}
    volumes:
      - ./core_services/game_controller:/app
      - ./team_data:/challenges
    networks:
      island_net:
        ipv4_address: 172.25.0.7
    depends_on:
      - ctf_core
"""

    # LOOP TO GENERATE SERVICES FOR EACH TEAM
    for i in range(1, NUM_TEAMS + 1):
        ssh_port = 2200 + i
        web_port = 8100 + i
        rev_port = 8200 + i
        cry_port = 8300 + i
        
        yaml_content += f"""
  team{i}_box:
    image: linuxserver/openssh-server
    container_name: team{i}_box
    ports:
      - "{ssh_port}:2222"
    environment:
      - USER_NAME=team{i}
      - USER_PASSWORD=REDACTED
      - PASSWORD_ACCESS=true
    volumes:
      - ./team_data/team_{i}:/config/work  # FIX: Mount to root to view all 3 challenges
    networks:
      island_net:
        ipv4_address: 172.25.{i}.10

  team{i}_web:
    build: ./challenge_templates/web
    container_name: team{i}_web
    ports:
      - "{web_port}:8000"
    volumes:
      - ./team_data/team_{i}/web:/app
      - ./team_data/team_{i}/web_flag.txt:/app/flag.txt:ro
    networks:
      island_net:
        ipv4_address: 172.25.{i}.11

  team{i}_reverse:
    build: ./challenge_templates/reverse
    container_name: team{i}_reverse
    ports:
      - "{rev_port}:1337" 
    volumes:
      - ./team_data/team_{i}/reverse:/app
      - ./team_data/team_{i}/rev_flag.txt:/app/flag.txt:ro
    networks:
      island_net:
        ipv4_address: 172.25.{i}.12

  team{i}_crypto:
    build: ./challenge_templates/crypto
    container_name: team{i}_crypto
    ports:
      - "{cry_port}:9003"
    volumes:
      - ./team_data/team_{i}/crypto:/app
      - ./team_data/team_{i}/cry_flag.txt:/app/flag.txt:ro
    networks:
      island_net:
        ipv4_address: 172.25.{i}.13
"""
    
    with open("docker-compose.yml", "w") as f:
        f.write(yaml_content)
    print(f"[+] Successfully generated config file for {NUM_TEAMS} teams with IP {HOST_IP}")

if __name__ == "__main__":
    generate_yaml()

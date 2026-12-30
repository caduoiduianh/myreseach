import os
import shutil

from lab_config import topology

NUM_TEAMS, HOST_IP = topology()

def setup_team_data(team_id):
    base_dir = f"./team_data/team_{team_id}"
    
    # Base template paths
    tpl_web = "./challenge_templates/web"
    tpl_rev = "./challenge_templates/reverse"
    tpl_cry = "./challenge_templates/crypto"
    
    if os.path.lexists(base_dir):
        if os.path.islink(base_dir) or not os.path.isdir(base_dir):
            raise ValueError(f"Invalid team directory for team {team_id}")
        for item in ("web", "reverse", "crypto", "web_flag.txt", "rev_flag.txt", "cry_flag.txt"):
            path = os.path.join(base_dir, item)
            check = os.path.isfile if item.endswith(".txt") else os.path.isdir
            if os.path.islink(path) or not check(path):
                raise ValueError(f"Missing or invalid team data: {path}. Restore from backup.")
        print(f"[*] Keeping existing data for Team {team_id}")
        return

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
    if os.path.islink("team_data"):
        raise ValueError("team_data must be a local directory")
    # RUN DATA SETUP FIRST FOR ALL TEAMS
    for i in range(1, NUM_TEAMS + 1):
        setup_team_data(i)

    flag_mounts = "\n".join(
        f"      - ./team_data/team_{i}/{kind}_flag.txt:/challenges/team_{i}/{kind}_flag.txt"
        for i in range(1, NUM_TEAMS + 1) for kind in ("web", "rev", "cry")
    )
    # A crashed service drops out of Docker DNS while it restarts. Its fixed
    # arena address must remain checkable throughout the entire SLA tick.
    checker_hosts = "\n".join(
        f'      - "team{i}_{service}=172.25.{i}.{suffix}"'
        for i in range(1, NUM_TEAMS + 1)
        for service, suffix in (("web", 11), ("reverse", 12), ("crypto", 13))
    )
    ssh_networks = "\n".join(
        f"  ssh{i}:\n    name: ctf_ssh{i}\n    internal: true\n    ipam:\n      config:\n        - subnet: 172.27.{i}.0/29"
        for i in range(1, NUM_TEAMS + 1)
    )
    yaml_content = f"""version: '3.8'

networks:
  database:
    internal: true
  control:
    driver: bridge
  players:
    name: ctf_players
    internal: true
    ipam:
      config:
        - subnet: 172.26.0.0/24
{ssh_networks}
  arena:
    name: ctf_arena
    internal: true
    driver: bridge
    ipam:
      config:
        - subnet: 172.25.0.0/16

volumes:
  mongo_data: null
  restart_signals: null

services:
  ctf_mongo:
    image: mongo:7.0
    container_name: ctf_mongo
    restart: unless-stopped
    environment:
      MONGO_INITDB_ROOT_USERNAME: admin
      MONGO_INITDB_ROOT_PASSWORD: ${{MONGO_ROOT_PASSWORD:?Run init_secrets.py}}
      MONGO_APP_PASSWORD: ${{MONGO_APP_PASSWORD:?Missing DB password}}
      ADMIN_PASSWORD_HASH: ${{ADMIN_PASSWORD_HASH:?Missing admin hash}}
    volumes:
      - mongo_data:/data/db
      - ./core_services/ctf-platform/setup-database.js:/docker-entrypoint-initdb.d/setup-database.js:ro
    networks: [database]

  ctf_core:
    build: ./core_services/ctf-platform
    container_name: ctf_core
    user: "1001:1001"
    ports:
      - "127.0.0.1:3000:3000"
    environment:
      - NUM_TEAMS={NUM_TEAMS}
      - COOKIE_SECURE=${{COOKIE_SECURE:-false}}
      - APP_ORIGIN=${{APP_ORIGIN:-}}
      - MONGODB_URI=mongodb://ctf_app:${{MONGO_APP_PASSWORD:?Missing DB password}}@ctf_mongo:27017/ctf-platform?authSource=ctf-platform
      - ADMIN_SECRET_KEY=${{ADMIN_SECRET_KEY:?Missing controller key}}
    volumes:
      - restart_signals:/app/signals
      - ./challenge_templates/web/app.py:/app/templates/app.py:ro
      - ./challenge_templates/crypto/server.py:/app/templates/server.py:ro
      - ./challenge_templates/reverse/vuln.c:/app/templates/vuln.c:ro
    networks: [database, control]
    depends_on:
      - ctf_mongo

  player_proxy:
    image: nginx:alpine
    volumes:
      - ./scripts/player.nginx:/etc/nginx/conf.d/default.conf:ro
    networks:
      players:
        ipv4_address: 172.26.0.10
      control: {{}}
    depends_on: [ctf_core]
    restart: unless-stopped

  game_bot:
    profiles: ["game_logic"] 
    build: ./core_services/game_controller
    container_name: ctf_bot
    healthcheck:
      test: ["CMD", "test", "-f", "/tmp/ctf-ready"]
      interval: 2s
      timeout: 2s
      retries: 40
    environment:
      - API_URL=http://ctf_core:3000
      - ADMIN_SECRET_KEY=${{ADMIN_SECRET_KEY:?Missing controller key}}
      - HOST_IP={HOST_IP}
      - NUM_TEAMS={NUM_TEAMS}
    volumes:
{flag_mounts}
    extra_hosts:
{checker_hosts}
    networks: [control, arena]
    depends_on:
      - ctf_core
"""

    # LOOP TO GENERATE SERVICES FOR EACH TEAM
    for i in range(1, NUM_TEAMS + 1):
        yaml_content += f"""
  team{i}_box:
    image: linuxserver/openssh-server
    container_name: team{i}_box
    environment:
      - USER_NAME=team{i}
      - USER_PASSWORD=${{TEAM_{i}_SSH_PASSWORD:?Missing team SSH password}}
      - PASSWORD_ACCESS=true
    volumes:
      - ./team_data/team_{i}/web:/config/work/web
      - ./team_data/team_{i}/crypto:/config/work/crypto
      - ./team_data/team_{i}/reverse:/config/work/reverse
    networks:
      ssh{i}:
        ipv4_address: 172.27.{i}.2
    mem_limit: 256m
    cpus: "0.50"
    pids_limit: 128

  team{i}_web:
    build: ./challenge_templates/web
    container_name: team{i}_web
    restart: unless-stopped
    depends_on: [ctf_core]
    environment:
      SIGNAL_NAME: team{i}_web
    mem_limit: 256m
    cpus: "0.50"
    pids_limit: 128
    security_opt: ["no-new-privileges:true"]
    volumes:
      - ./scripts/service_entry.sh:/opt/ctf-entry.sh:ro
      - restart_signals:/run/ctf-signals:ro
      - ./team_data/team_{i}/web:/app
      - ./team_data/team_{i}/web_flag.txt:/app/flag.txt:ro
    networks:
      arena:
        ipv4_address: 172.25.{i}.11

  team{i}_reverse:
    build: ./challenge_templates/reverse
    container_name: team{i}_reverse
    restart: unless-stopped
    depends_on: [ctf_core]
    environment:
      SIGNAL_NAME: team{i}_reverse
    mem_limit: 256m
    cpus: "0.50"
    pids_limit: 128
    security_opt: ["no-new-privileges:true"]
    volumes:
      - ./scripts/service_entry.sh:/opt/ctf-entry.sh:ro
      - restart_signals:/run/ctf-signals:ro
      - ./team_data/team_{i}/reverse:/app
      - ./team_data/team_{i}/rev_flag.txt:/app/flag.txt:ro
    networks:
      arena:
        ipv4_address: 172.25.{i}.12

  team{i}_crypto:
    build: ./challenge_templates/crypto
    container_name: team{i}_crypto
    restart: unless-stopped
    depends_on: [ctf_core]
    environment:
      SIGNAL_NAME: team{i}_crypto
    mem_limit: 256m
    cpus: "0.50"
    pids_limit: 128
    security_opt: ["no-new-privileges:true"]
    volumes:
      - ./scripts/service_entry.sh:/opt/ctf-entry.sh:ro
      - restart_signals:/run/ctf-signals:ro
      - ./team_data/team_{i}/crypto:/app
      - ./team_data/team_{i}/cry_flag.txt:/app/flag.txt:ro
    networks:
      arena:
        ipv4_address: 172.25.{i}.13
"""
    
    with open("docker-compose.yml", "w") as f:
        f.write(yaml_content)
    print(f"[+] Successfully generated config file for {NUM_TEAMS} teams with IP {HOST_IP}")

if __name__ == "__main__":
    generate_yaml()

import yaml
import os
import shutil

# --- CẤU HÌNH ---
NUM_TEAMS = 2
SUBNET_PREFIX = "172.25"
HOST_DATA_PATH = "./team_data"   # Thư mục chứa dữ liệu riêng của từng đội
CHALLENGE_SRC = "./challenges"   # Thư mục chứa đề gốc (Master)

def setup_team_data(team_id):
    """
    Hàm này copy đề thi từ 'challenges' sang 'team_data/team_X'
    để đảm bảo mỗi đội có một bản file riêng biệt (Sandbox).
    """
    team_dir = f"{HOST_DATA_PATH}/team_{team_id}"
    
    # 1. Tạo thư mục gốc cho team
    os.makedirs(team_dir, exist_ok=True)
    
    # 2. Xử lý bài WEB
    # Copy source code web
    target_web = f"{team_dir}/web"
    if os.path.exists(target_web): shutil.rmtree(target_web)
    shutil.copytree(f"{CHALLENGE_SRC}/web/src", target_web)
    # Copy Flag Web (đặt tên riêng để Bot dễ phân biệt)
    shutil.copy(f"{CHALLENGE_SRC}/web/flag.txt", f"{team_dir}/web_flag.txt")

    # 3. Xử lý bài REVERSE
    target_rev = f"{team_dir}/reverse"
    os.makedirs(target_rev, exist_ok=True)
    # Copy binary (vuln)
    if os.path.exists(f"{CHALLENGE_SRC}/reverse/vuln"):
        shutil.copy(f"{CHALLENGE_SRC}/reverse/vuln", f"{target_rev}/vuln")
    # Copy source C (nếu có, để thí sinh đọc)
    if os.path.exists(f"{CHALLENGE_SRC}/reverse/vuln.c"):
        shutil.copy(f"{CHALLENGE_SRC}/reverse/vuln.c", f"{target_rev}/vuln.c")
    # Copy Flag Reverse
    shutil.copy(f"{CHALLENGE_SRC}/reverse/flag.txt", f"{team_dir}/rev_flag.txt")

    # 4. Xử lý bài CRYPTO
    target_crypto = f"{team_dir}/crypto"
    if os.path.exists(target_crypto): shutil.rmtree(target_crypto)
    shutil.copytree(f"{CHALLENGE_SRC}/crypto", target_crypto, dirs_exist_ok=True)
    # Copy Flag Crypto
    shutil.copy(f"{CHALLENGE_SRC}/crypto/flag.txt", f"{team_dir}/cry_flag.txt")

    print(f"[+] Initialized data sandbox for Team {team_id}")

def generate_header():
    return {
        'version': '3.8',
        'networks': {
            'island_net': {
                'driver': 'bridge',
                'ipam': {'config': [{'subnet': f'{SUBNET_PREFIX}.0.0/16', 'gateway': f'{SUBNET_PREFIX}.0.1'}]}
            }
        },
        'volumes': {'mongo_data': None},
        'services': {}
    }

def get_core_services():
    return {
        'ctf-platform': {
            'build': {'context': './ctf-platform', 'dockerfile': 'Dockerfile'},
            'container_name': 'ctf_core',
            'restart': 'unless-stopped',
            'ports': ['3000:3000'],
            'environment': [
                'NODE_ENV=development',
                f'MONGODB_URI=mongodb://admin:admin@{SUBNET_PREFIX}.0.6:27017/ctf-platform?authSource=admin',
                'JWT_SECRET=secret_key', 'ADMIN_SECRET_KEY=secret_key', 'NEXT_TELEMETRY_DISABLED=1',
                'SELF_FLAG_POINTS=10', 'ATTACK_POINTS=200', 'DEFENSE_PENALTY=50',
                'PASSIVE_POINTS_VALUE=1', 'PASSIVE_POINTS_INTERVAL=60000',
                'MAX_SUBMISSIONS_PER_MINUTE=10', 'RATE_LIMIT_WINDOW=60000',
                'NEXT_PUBLIC_SELF_FLAG_POINTS=10', 'NEXT_PUBLIC_ATTACK_POINTS=200',
                'NEXT_PUBLIC_DEFENSE_PENALTY=50', 'NEXT_PUBLIC_PASSIVE_POINTS_VALUE=1',
                'NEXT_PUBLIC_PASSIVE_POINTS_INTERVAL=300000'
            ],
            'networks': {'island_net': {'ipv4_address': f'{SUBNET_PREFIX}.0.5'}},
            'depends_on': ['mongo'],
            'volumes': ['./ctf-platform/public/sounds:/app/public/sounds:ro']
        },
        'mongo': {
            'image': 'mongo:7.0',
            'container_name': 'ctf_mongo',
            'restart': 'unless-stopped',
            'environment': {
                'MONGO_INITDB_ROOT_USERNAME': 'admin',
                'MONGO_INITDB_ROOT_PASSWORD': 'admin',
                'MONGO_INITDB_DATABASE': 'ctf-platform'
            },
            'volumes': [
                'mongo_data:/data/db',
                './ctf-platform/setup-database.js:/docker-entrypoint-initdb.d/setup-database.js:ro'
            ],
            'networks': {'island_net': {'ipv4_address': f'{SUBNET_PREFIX}.0.6'}}
        },
        'game_bot': {
            'build': './game_controller',
            'container_name': 'ctf_bot',
            'profiles': ['game_logic'],
            'volumes': [
                './game_controller:/app',
                # [UPDATED] Bot mount toàn bộ thư mục team_data để có thể ghi cờ vào từng team
                f'{HOST_DATA_PATH}:/challenges' 
            ],
            'networks': {'island_net': {'ipv4_address': f'{SUBNET_PREFIX}.0.7'}},
            'depends_on': ['ctf-platform']
        },
        'wireguard': {
             'image': 'linuxserver/wireguard:latest',
             'container_name': 'ctf_gateway',
             'cap_add': ['NET_ADMIN', 'SYS_MODULE'],
             'environment': [
                 'PUID=1000', 'PGID=1000', 'TZ=Asia/Ho_Chi_Minh',
                 'SERVERURL=auto', 'SERVERPORT=51820', 'PEERS=team5', 'INTERNAL_SUBNET=10.13.13.0'
             ],
             'volumes': ['./wireguard:/config', '/lib/modules:/lib/modules'],
             'ports': ['51820:51820/udp'],
             'networks': {'island_net': {'ipv4_address': f'{SUBNET_PREFIX}.0.10'}},
             'sysctls': ['net.ipv4.conf.all.src_valid_mark=1']
        },
        'wg-ui': {
            'image': 'ngoduykhanh/wireguard-ui:latest',
            'container_name': 'ctf_registrar',
            'cap_add': ['NET_ADMIN'],
            'environment': [
                'WGUI_USERNAME=admin', 'WGUI_PASSWORD=admin',
                'WGUI_MANAGE_START=true', 'WGUI_MANAGE_RESTART=true'
            ],
            'volumes': ['./wireguard:/etc/wireguard'],
            'ports': ['5000:5000'],
            'networks': ['island_net'],
            'depends_on': ['wireguard']
        },
        'download_center': {
            'image': 'nginx:alpine',
            'container_name': 'ctf_downloader',
            'ports': ['8888:80'],
            'volumes': [
                f'{HOST_DATA_PATH}:/usr/share/nginx/html/teams:ro'
            ],
            'networks': {'island_net': {'ipv4_address': f'{SUBNET_PREFIX}.0.20'}}
        }
    }

def generate_team_services(team_id):
    base_ip = f"{SUBNET_PREFIX}.{team_id}"
    web_port = 8000 + team_id * 100 + 1
    rev_port = 8000 + team_id * 100 + 2
    cry_port = 8000 + team_id * 100 + 3
    ssh_port = 2200 + team_id
    
    # Path to each team's folder
    team_data_path = f"{HOST_DATA_PATH}/team_{team_id}"

    services = {}
    
    # 1. SSH Box
    services[f'team{team_id}_box'] = {
        'image': 'linuxserver/openssh-server',
        'container_name': f'team{team_id}_box',
        'ports': [f'{ssh_port}:2222'],
        'environment': [
            'PUID=1000', 'PGID=1000',
            f'USER_NAME=team{team_id}', f'USER_PASSWORD=password{team_id}',
            'SUDO_ACCESS=false', 'PASSWORD_ACCESS=true'
        ],
        'volumes': [
            # Mount Code Web RIÊNG
            f'{team_data_path}/web:/var/www/html',
            
            # Mount Binary Reverse RIÊNG (để sửa)
            f'{team_data_path}/reverse:/challenges/reverse', 
            
            # Mount Crypto RIÊNG
            f'{team_data_path}/crypto:/challenges/crypto',
            
            # Mount Flags (Để bot SSH vào check/ghi đè nếu cần)
            f'{team_data_path}/web_flag.txt:/challenges/web/flag.txt',
            f'{team_data_path}/rev_flag.txt:/challenges/reverse/flag.txt',
            f'{team_data_path}/cry_flag.txt:/challenges/crypto/flag.txt'
        ],
        'networks': {'island_net': {'ipv4_address': f'{base_ip}.10'}}
    }

    # 2. Web Challenge
    services[f'team{team_id}_web'] = {
        'build': './challenges/web', # Vẫn build từ Dockerfile gốc
        'container_name': f'team{team_id}_web',
        'restart': 'always',
        'ports': [f'{web_port}:80'],
        'volumes': [
            # Mount Flag RIÊNG (Read-Only)
            f'{team_data_path}/web_flag.txt:/var/www/html/flag.txt:ro',
            # Mount Code RIÊNG (Sync với SSH Box)
            f'{team_data_path}/web:/var/www/html' 
        ],
        'deploy': {'resources': {'limits': {'cpus': '0.50', 'memory': '256M'}}},
        'networks': {'island_net': {'ipv4_address': f'{base_ip}.11'}}
    }

    # 3. Reverse Challenge
    services[f'team{team_id}_reverse'] = {
        'build': './challenges/reverse',
        'container_name': f'team{team_id}_reverse',
        'restart': 'always',
        'ports': [f'{rev_port}:1337'],
        'volumes': [
            # Mount Flag RIÊNG
            f'{team_data_path}/rev_flag.txt:/app/flag.txt:ro',
            # Mount Binary RIÊNG (Sync với SSH Box -> Sửa ở box là ở đây cập nhật)
            f'{team_data_path}/reverse/vuln:/app/vuln:ro'
        ],
        'deploy': {'resources': {'limits': {'cpus': '0.50', 'memory': '256M'}}},
        'networks': {'island_net': {'ipv4_address': f'{base_ip}.12'}}
    }

    # 4. Crypto Challenge
    services[f'team{team_id}_crypto'] = {
        'build': './challenges/crypto',
        'container_name': f'team{team_id}_crypto',
        'restart': 'always',
        'ports': [f'{cry_port}:9003'],
        'volumes': [
            f'{team_data_path}/cry_flag.txt:/app/flag.txt:ro',
             # Mount code crypto nếu cần sửa
            f'{team_data_path}/crypto:/app'
        ],
        'deploy': {'resources': {'limits': {'cpus': '0.50', 'memory': '256M'}}},
        'networks': {'island_net': {'ipv4_address': f'{base_ip}.13'}}
    }

    return services

# MAIN PROCESS
full_config = generate_header()
full_config['services'].update(get_core_services())

for i in range(1, NUM_TEAMS + 1):
    print(f"Generating isolated data & config for Team {i}...")
    setup_team_data(i) # <--- Bước này sẽ copy file ra thư mục team_data
    team_services = generate_team_services(i)
    full_config['services'].update(team_services)

# Ghi ra file
with open('docker-compose.yml', 'w') as f:
    yaml.dump(full_config, f, default_flow_style=False, sort_keys=False)

print(f"\n[DONE] Generated docker-compose.yml for {NUM_TEAMS} teams with Data Isolation!")
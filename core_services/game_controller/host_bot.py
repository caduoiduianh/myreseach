import time
import schedule
import requests
import socket
import os
import uuid

# CONFIGURATION
HOST_IP = os.getenv("HOST_IP", "127.0.0.1") 
NUM_TEAMS = int(os.getenv("NUM_TEAMS", 2)) 
API_BASE = os.getenv("API_URL", "http://ctf_core:3000")
SCOREBOARD_API = f"{API_BASE}/api/internal"
ADMIN_TOKEN = os.environ["ADMIN_SECRET_KEY"]

HEADERS = {
    "Content-type": "application/json",
    "x-admin-token": ADMIN_TOKEN,
    "Authorization": f"Bearer {ADMIN_TOKEN}"
}

# bot will look for this keyword to confirm the service is alive
EXPECTED_REV_BANNER = "Welcome!" 

DYNAMIC_TEAMS = [] 

def wait_for_scoreboard():
    print(f"[*] Waiting for Scoreboard API at ctf_core:3000...")
    check_host = "ctf_core"
    check_port = 3000
    
    while True:
        try:
            s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
            s.settimeout(2)
            result = s.connect_ex((check_host, check_port))
            s.close()
            
            if result == 0:
                print("[+] Scoreboard is ONLINE! Starting Bot now...")
                time.sleep(5) 
                return
        except Exception:
            pass
            
        print("[-] Scoreboard loading, sleeping 5s...")
        time.sleep(5)

def fetch_teams_config():
    global DYNAMIC_TEAMS
    print("[*] Auto-syncing team names from Scoreboard...")
    try:
        r = requests.get(f"{API_BASE}/api/scoreboard", timeout=5)
        if r.status_code == 200:
            scores = r.json().get("scores", [])
            parsed_teams = []
            
            for idx, team_info in enumerate(scores):
                if idx >= NUM_TEAMS:
                    break
                
                real_name = team_info.get("team", f"Team{idx+1}")
                parsed_teams.append({
                    "db_name": real_name, 
                    "infra_id": idx + 1,  
                    "ip": HOST_IP
                })
            
            DYNAMIC_TEAMS = parsed_teams
            print(f"[+] Auto-detected {len(DYNAMIC_TEAMS)} teams: {[t['db_name'] for t in DYNAMIC_TEAMS]}")
            return
    except Exception as e:
        print(f"[-] Name synchronization error ({e}). Falling back to default names.")
    
    parsed_teams = []
    for i in range(1, NUM_TEAMS + 1):
        parsed_teams.append({
            "db_name": f"Team{i}",
            "infra_id": i,
            "ip": HOST_IP
        })
    DYNAMIC_TEAMS = parsed_teams

def update_flags():
    if not DYNAMIC_TEAMS: return
    print(f"\n[*] Rotating flags at {time.ctime()}")
    
    for team in DYNAMIC_TEAMS:
        infra_id = team["infra_id"]
        f_web, f_cry, f_rev = str(uuid.uuid4()), str(uuid.uuid4()), str(uuid.uuid4())
        
        base_path = f"/challenges/team_{infra_id}"
        try:
            os.makedirs(base_path, exist_ok=True)
            with open(f"{base_path}/web_flag.txt", "w") as f: f.write(f_web)
            with open(f"{base_path}/cry_flag.txt", "w") as f: f.write(f_cry)
            with open(f"{base_path}/rev_flag.txt", "w") as f: f.write(f_rev)
            
            # Sync to DB
            payload = {"teamId": team["db_name"], "flags": [f_web, f_cry, f_rev]}
            requests.post(f"{SCOREBOARD_API}/update-flag", json=payload, headers=HEADERS, timeout=5)
        except Exception as e:
            print(f" [!] Flag Sync Error Team {infra_id}: {e}")

# SLA CHECKERS 
def check_web(ip, team_id):
    container_name = f"team{team_id}_web"
    port = 8000 # Internal default port
    try:
        r = requests.get(f"http://{container_name}:{port}", timeout=3)
        return r.status_code == 200
    except: return False

def check_reverse(ip, team_id):
    container_name = f"team{team_id}_reverse"
    port = 1337 # Internal default port
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        s.settimeout(3)
        s.connect((container_name, port))
        banner = s.recv(1024).decode(errors='ignore')
        s.close()
        return EXPECTED_REV_BANNER in banner
    except: return False

def check_crypto(ip, team_id):
    container_name = f"team{team_id}_crypto"
    port = 9003 # Internal default port
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        s.settimeout(3)
        s.connect((container_name, port))
        s.close()
        return True
    except: return False

def run_checks():
    tick = int(time.time() // 30)
    if not DYNAMIC_TEAMS: return
    for team in DYNAMIC_TEAMS:
        t_name, i_id, ip = team["db_name"], team["infra_id"], team["ip"]
        res = {
            "web": check_web(ip, i_id),
            "crypto": check_crypto(ip, i_id),
            "reverse": check_reverse(ip, i_id)
        }
        print(f"Team {t_name} | Web:{res['web']} | Cry:{res['crypto']} | Rev:{res['reverse']}")
        try:
            requests.post(f"{SCOREBOARD_API}/update-status", 
                          json={"teamId": t_name, "services": res, "tick": tick},
                          headers=HEADERS, timeout=5)
        except: pass

# --- MAIN ---
wait_for_scoreboard()
fetch_teams_config()

# Adjusted timing to reduce log spam
schedule.every(60).seconds.do(update_flags)
schedule.every(30).seconds.do(run_checks)
update_flags()

while True:
    schedule.run_pending()
    time.sleep(1)
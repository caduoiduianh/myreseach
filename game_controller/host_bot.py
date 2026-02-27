import time
import schedule
import requests
import socket
import subprocess
import uuid
import os
import re

# Configuration
# Use os.getenv to fetch from Docker Environment, fallback to hardcoded if missing
HOST_IP = os.getenv("HOST_IP", "192.168.56.102")

# Construct API URL dynamically from Docker Env
API_BASE = os.getenv("API_URL", "http://192.168.56.102:3000")
SCOREBOARD_API = f"{API_BASE}/api/internal"

# Fetch Token from Docker Env (ADMIN_TOKEN or ADMIN_SECRET_KEY)
ADMIN_TOKEN = os.getenv("ADMIN_TOKEN", "secret_key")  # Verify matches docker-compose.yml

HEADERS = {
    "Content-type": "application/json",
    "x-admin-token": ADMIN_TOKEN,
    "Authorization": f"Bearer {ADMIN_TOKEN}"
}

# Updated banner to match actual vuln.c output ("Password: ")
EXPECTED_REV_BANNER = "Password:" 

# TEAMS will now be populated dynamically from the API
# Old static config: TEAMS = { 1: HOST_IP, 2: HOST_IP }
DYNAMIC_TEAMS = [] 

# The function waits for the Scoreboard to start before running the Bot
def wait_for_scoreboard():
    print("Waiting for Scoreboard API to be ready...")
    # Extract host and port from API_BASE for socket check
    try:
        # Simple parsing to get host/port for check
        url_parts = API_BASE.split("://")[-1].split(":")
        check_host = url_parts[0]
        check_port = int(url_parts[1]) if len(url_parts) > 1 else 80
    except:
        check_host = HOST_IP
        check_port = 3000

    while True:
        try:
            s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
            s.settimeout(2)
            result = s.connect_ex((check_host, check_port))
            s.close()
            
            if result == 0:
                print("Scoreboard is ONLINE! Starting Bot now...")
                time.sleep(5)
                return
            else:
                raise Exception("Port closed")
        except Exception:
            print(f"zzz... Scoreboard loading ({check_host}:{check_port}), sleeping 5s...")
            time.sleep(5)

# Function to fetch team list from Scoreboard and map to Infrastructure
def fetch_teams_config():
    global DYNAMIC_TEAMS
    print("Fetching Team List from Scoreboard...")
    
    try:
        # Assuming the API endpoint to get teams is /teams or similar
        # If your API path is different, change '/teams' to the correct one
        r = requests.get(f"{SCOREBOARD_API}/teams", headers=HEADERS, timeout=5)
        
        if r.status_code == 200:
            teams_data = r.json() # Expecting list of dicts: [{"name": "Team A", "username": "team1"}, ...]
            parsed_teams = []
            
            for t in teams_data:
                # 1. Get Display Name (e.g., "Rồng Vàng") for reporting
                db_name = t.get("name") 
                
                # 2. Get Username (e.g., "team1") to map to infrastructure
                username = t.get("username", "")
                
                # 3. Parse: team1 -> infra_id = 1
                # This Regex looks for a number inside the username
                match = re.search(r'(\d+)', username)
                if match:
                    infra_id = int(match.group(1))
                    
                    parsed_teams.append({
                        "db_name": db_name,      # Name used for Scoreboard API calls
                        "infra_id": infra_id,    # ID used for Ports and Folders
                        "ip": HOST_IP
                    })
                    print(f"   + Mapped '{db_name}' ({username}) -> Infrastructure ID {infra_id}")
                else:
                    print(f"   [!] Warning: Cannot extract infrastructure ID from username '{username}'")
            
            if parsed_teams:
                DYNAMIC_TEAMS = parsed_teams
                print(f"Successfully loaded {len(DYNAMIC_TEAMS)} teams configuration.")
            else:
                print("Warning: No valid teams found via API.")
                
        else:
            print(f"API Error fetching teams: {r.status_code} - {r.text}")
            
    except Exception as e:
        print(f"Connection Error fetching teams: {e}")

# 1. Flag rotator
def update_flags():
    # If no teams loaded yet, try fetching
    if not DYNAMIC_TEAMS:
        fetch_teams_config()
        if not DYNAMIC_TEAMS: return

    print(f"\n Start swapping flag at {time.ctime()}")
    
    # Loop through dynamic teams list instead of static dict
    for team in DYNAMIC_TEAMS:
        team_name = team["db_name"] # The arbitrary name (e.g. "Team Alpha")
        infra_id = team["infra_id"] # The fixed ID (e.g. 1) for folder paths
        
        # Generate 3 separate flags
        flag_web = str(uuid.uuid4())
        flag_crypto = str(uuid.uuid4())
        flag_reverse = str(uuid.uuid4())
        
        try:
            # Use infra_id for the path because folders are static (team_1, team_2)
            base_path = f"/challenges/team_{infra_id}"
            
            # Check if the folder exists
            if os.path.exists(base_path):
                # write Flag Web
                with open(f"{base_path}/web_flag.txt", "w") as f:
                    f.write(flag_web)
                
                # write Flag Crypto
                with open(f"{base_path}/cry_flag.txt", "w") as f:
                    f.write(flag_crypto)

                # Write Flag reverse
                with open(f"{base_path}/rev_flag.txt", "w") as f:
                    f.write(flag_reverse)
                
                print(f"Team '{team_name}' (ID {infra_id}): Flag has been updated (Direct Write Mode).")
            else:
                print(f"Team '{team_name}' (ID {infra_id}): Error - Path {base_path} not found inside Bot!")
        
        except Exception as e:
            print(f"Team '{team_name}': Failed to write flag file - {e}")

        # 1.2 Update Scoreboard
        # Send team_name (string) instead of ID if DB uses name as key
        payload = {"teamId": team_name, "flags": [flag_web, flag_crypto, flag_reverse]}
        max_retries = 3
        for attempt in range(max_retries):
            try:
                r = requests.post(f"{SCOREBOARD_API}/update-flag", json=payload, headers=HEADERS, timeout=5)
                # Added server response text for better debugging
                if r.status_code == 200:
                    print(f"   -> Synced to Scoreboard: OK | Server says: {r.text}")
                    break 
                else:
                    print(f"   -> Scoreboard Error (Attempt {attempt+1}): {r.text}")
            except Exception as api_e:
                print(f"   -> Scoreboard API Error (Attempt {attempt+1}): {api_e}")

            if attempt < max_retries - 1:
                time.sleep(2)
        else:
            print(f"   -> [CRITICAL] Failed to sync flag for Team {team_name} after {max_retries} attempts!")

# 2. Bot checker challenges
def check_web(ip, team_id):
    # team_id here is actually infra_id
    port = 8000 + team_id * 100 + 1
    try:
        r = requests.get(f"http://{ip}:{port}", timeout=2)
        return r.status_code == 200
    except: 
        return False

def check_crypto(ip, team_id):
    port = 8000 + team_id * 100 + 3
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        s.settimeout(2)
        s.connect((ip, port))
        s.close()
        return True
    except:
        return False

def check_reverse(ip, team_id):
    port = 8000 + team_id * 100 + 2
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        s.settimeout(2)
        s.connect((ip, port))
        banner = s.recv(1024).decode(errors='ignore').strip()
        s.close()
        # [MODIFIED] Use EXPECTED_REV_BANNER matching simple output
        if EXPECTED_REV_BANNER in banner:
            return True 
        else:
            print(f"[SLA FAIL] Team {team_id} Rev: Wrong Banner -> {banner}")
            return False

    except:
        return False

def run_checks():
    # Check if teams are loaded
    if not DYNAMIC_TEAMS: return

    print(f"Checking service....")
    # [MODIFIED] Loop through dynamic teams
    for team in DYNAMIC_TEAMS:
        team_name = team["db_name"]
        infra_id = team["infra_id"]
        ip = team["ip"]

        # Pass infra_id to check functions so they calculate correct ports (8101, 8201...)
        web_status = check_web(ip, infra_id)
        crypto_status = check_crypto(ip, infra_id)
        reverse_status = check_reverse(ip, infra_id)

        print(f"Team '{team_name}' | Web: {web_status} | Crypto: {crypto_status} | Rev: {reverse_status}")

        payload = {
            "teamId": team_name, # Send the Display Name/DB Name
            "services": {
                "web": web_status,
                "crypto": crypto_status,
                "reverse": reverse_status
            }
        }
        
        # Add Retry to the check status function for more stable reporting
        try:
            requests.post(f"{SCOREBOARD_API}/update-status", json=payload, headers=HEADERS, timeout=5)
            print(f"   -> Report sent for Team {team_name}")
        except Exception as e:
            print(f"   -> Report failed: {e}")

# Started game
print(f"Host_bot has been started!")

# Stop here, don't run it until the Scoreboard comes up  
wait_for_scoreboard() 

# [NEW] Initial fetch of teams
fetch_teams_config()

schedule.every(30).seconds.do(update_flags) 
schedule.every(20).seconds.do(run_checks) 
# [NEW] Refresh team list every minute in case admin adds new teams
schedule.every(60).seconds.do(fetch_teams_config)

# Run first flag update immediately
update_flags()

while True:
    schedule.run_pending()
    time.sleep(1)
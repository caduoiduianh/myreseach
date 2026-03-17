#!/bin/bash

# Kiểm tra quyền root
if [ "$EUID" -ne 0 ]; then
  echo "❌ Chạy bằng sudo nhé: sudo ./init_challenges.sh"
  exit
fi

echo "🚀 KHỞI TẠO & ĐỒNG BỘ CHALLENGES..."

# 1. TẠO CODE GỐC (MASTER SOURCE)
mkdir -p challenges/web challenges/crypto challenges/reverse

# --- WEB (Python Flask SSTI) ---
cat > challenges/web/app.py <<EOF
from flask import Flask, request, render_template_string
import os

app = Flask(__name__)

def get_flag():
    try:
        with open("flag.txt", "r") as f:
            return f.read().strip()
    except:
        return "CTF{fake_flag}"

@app.route('/', methods=['GET', 'POST'])
def index():
    result = ""
    if request.method == 'POST':
        name = request.form.get('name', '')
        # SSTI Vulnerability
        template = f"""
        <div style="background:#f0f0f0; padding:20px;">
            <h3>Hello {name}!</h3>
            <p>Welcome to the admin panel.</p>
        </div>
        """
        try:
            result = render_template_string(template)
        except Exception as e:
            result = str(e)
            
    return f"""
    <html>
        <body>
            <h2>Admin Login</h2>
            <form method="POST">
                <input type="text" name="name" placeholder="Enter name...">
                <button type="submit">Login</button>
            </form>
            <div>{result}</div>
        </body>
    </html>
    """

if __name__ == '__main__':
    app.run(host='0.0.0.0', port=8000)
EOF

# --- CRYPTO (Weak XOR) ---
cat > challenges/crypto/server.py <<EOF
import sys

try:
    FLAG = open("flag.txt", "r").read().strip()
except:
    FLAG = "CTF{fake_crypto}"

KEY = b"secret" 

def xor(data, key):
    return bytes([a ^ b for a, b in zip(data, key * (len(data) // len(key) + 1))])

def main():
    print("=== Secure Service ===", flush=True)
    print("1. Encrypt", flush=True)
    print("2. Get Flag", flush=True)
    try:
        choice = input("Option: ").strip()
        if choice == '1':
            pt = input("Text: ").strip().encode()
            print(f"Result: {xor(pt, KEY).hex()}", flush=True)
        elif choice == '2':
            print(f"Flag: {xor(FLAG.encode(), KEY).hex()}", flush=True)
    except:
        pass

if __name__ == "__main__":
    main()
EOF

# --- REVERSE (Buffer Overflow) ---
cat > challenges/reverse/vuln.c <<EOF
#include <stdio.h>
#include <string.h>
#include <stdlib.h>

void ignore_me() {
    setvbuf(stdout, NULL, _IONBF, 0);
    setvbuf(stdin, NULL, _IONBF, 0);
}

int main() {
    ignore_me();
    char password[32];
    int is_admin = 0;

    printf("Password: "); // Banner match with Bot check
    gets(password); // Buffer Overflow

    if (strcmp(password, "SuperSecret") == 0) {
        is_admin = 1;
    }

    if (is_admin) {
        printf("Access Granted! Flag:\n");
        system("cat flag.txt");
    } else {
        printf("Access Denied.\n");
    }
    return 0;
}
EOF

# 2. PHÂN PHỐI CHO CÁC ĐỘI (Team 1 & Team 2)
echo "🚚 Đang phân phối code sang 'team_data'..."
TEAMS=("team_1" "team_2")

for TEAM in "${TEAMS[@]}"; do
    BASE="team_data/$TEAM"
    
    # Xóa sạch cũ (bao gồm cả index.php rác)
    rm -rf "$BASE/web" "$BASE/crypto" "$BASE/reverse"
    
    # Tạo mới folder
    mkdir -p "$BASE/web"
    mkdir -p "$BASE/crypto"
    mkdir -p "$BASE/reverse"
    
    # Copy file code chuẩn vào
    cp challenges/web/app.py "$BASE/web/app.py"
    cp challenges/crypto/server.py "$BASE/crypto/server.py"
    cp challenges/reverse/vuln.c "$BASE/reverse/vuln.c"
    
    # Tạo Flag demo (nếu chưa có)
    [ ! -f "$BASE/web_flag.txt" ] && echo "CTF{${TEAM}_WEB}" > "$BASE/web_flag.txt"
    [ ! -f "$BASE/cry_flag.txt" ] && echo "CTF{${TEAM}_CRY}" > "$BASE/cry_flag.txt"
    [ ! -f "$BASE/rev_flag.txt" ] && echo "CTF{${TEAM}_REV}" > "$BASE/rev_flag.txt"
    
    # Copy flag vào folder challenge
    cp "$BASE/web_flag.txt" "$BASE/web/flag.txt"
    cp "$BASE/cry_flag.txt" "$BASE/crypto/flag.txt"
    cp "$BASE/rev_flag.txt" "$BASE/reverse/flag.txt"
    
    echo "   -> Đã setup xong $TEAM"
done

# 3. FIX QUYỀN (CHMOD)
echo "🔒 Fix quyền file (chmod 777)..."
chmod -R 777 team_data

echo "✅ HOÀN TẤT! Cấu trúc file đã chuẩn."

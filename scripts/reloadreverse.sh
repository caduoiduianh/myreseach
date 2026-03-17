#!/bin/bash

echo "[*] Open Watchdog for Reverse (Pwnable)..."

# 1. Biên dịch lần đầu tiên khi Server vừa bật
gcc /app/main.c -o /app/vuln -fno-stack-protector -z execstack -no-pie

# 2. Khởi động socat chạy NGẦM (Phục vụ người chơi kết nối vào cổng 9999)
socat TCP-LISTEN:9999,reuseaddr,fork EXEC:/app/vuln,pty,stderr,setsid,sigint,sane &

# 3. VÒNG LẶP BẤT TỬ: Cứ 2 giây đi soi code 1 lần
LATEST_MTIME=$(stat -c %Y /app/main.c)

while true; do
    CURRENT_MTIME=$(stat -c %Y /app/main.c)
    
    # Nếu thời gian file bị thay đổi (Tức là thí sinh vừa SSH vào ấn Save)
    if [ "$CURRENT_MTIME" != "$LATEST_MTIME" ]; then
        echo "[!] re-compiling..."
        
        # Biên dịch đè lên file nhị phân cũ
        gcc /app/main.c -o /app/vuln -fno-stack-protector -z execstack -no-pie
        
        echo "[+] Compile new completed."
        LATEST_MTIME=$CURRENT_MTIME
    fi
    sleep 2
done

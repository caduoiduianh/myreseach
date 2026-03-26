# Hướng Dẫn Setup Môi Trường AWD CTF Từ A-Z (Dành cho Tester & Report Writer)

Tài liệu này hướng dẫn chi tiết cách dựng máy ảo, cấu hình mạng và triển
khai hệ thống Attack & Defense CTF.\
Yêu cầu đọc kỹ phần **Cấu hình mạng (Network)** để tránh lỗi không truy
cập được nền tảng.

------------------------------------------------------------------------

# BƯỚC 1 & 2: Chuẩn Bị Công Cụ & Hệ Điều Hành

Chúng ta sẽ chạy hệ thống trên máy ảo để đảm bảo môi trường sạch, an
toàn và không làm rác máy thật.

## 1. Tải phần mềm giả lập (VirtualBox)

Trang tải:

https://www.virtualbox.org/wiki/Downloads

Tải:

-   **Windows hosts** (Windows)
-   **macOS / Intel hosts** (Mac)

------------------------------------------------------------------------

## 2. Tải Hệ điều hành (Ubuntu Server 22.04 LTS)

Trang tải:

https://releases.ubuntu.com/22.04/

Tìm phần **Server install image** và tải file:

ubuntu-22.04.X-live-server-amd64.iso

Dung lượng khoảng **2GB**.

 **Lưu ý quan trọng**

BẮT BUỘC tải **Ubuntu Server**

KHÔNG tải **Ubuntu Desktop**

Lý do:

-   Desktop dùng GUI
-   tốn RAM + CPU
-   chạy nhiều Docker container sẽ treo máy thật

------------------------------------------------------------------------

# BƯỚC 3: Tạo Máy Ảo & Cấu Hình Network

## 3.1 Tạo máy ảo

Trong VirtualBox:

1.  Nhấn **New**
2.  Đặt tên:

CTF_Server

3.  Chọn file ISO:

ubuntu-22.04-live-server-amd64.iso

4.  Cấu hình tài nguyên

Khuyến nghị:

RAM: 4096 MB\
CPU: 2--4 cores

5.  Next → Finish

**Chưa Start ngay**

------------------------------------------------------------------------

## 3.2 Cấu hình Network (RẤT QUAN TRỌNG)

Chuột phải máy ảo → **Settings → Network**

### Adapter 1

Attached to: **NAT**

Mục đích:

-   cho VM ra Internet
-   tải docker
-   git clone repo

------------------------------------------------------------------------

### Adapter 2

Tick:

Enable Network Adapter

Chọn:

Host-only Adapter

Mục đích:

-   tạo mạng nội bộ giữa
    -   máy thật
    -   máy ảo

IP thường dạng:

192.168.56.x

------------------------------------------------------------------------

### Vì sao không dùng Bridge

Bridge phụ thuộc Wifi:

-   đổi mạng → đổi IP
-   hệ thống CTF dễ lỗi

**Host-only + NAT = ổn định nhất**

------------------------------------------------------------------------

Sau khi xong:

OK → Start VM

Cài Ubuntu và nhớ:

-   tạo username
-   tạo password
-   tick **OpenSSH Server**

------------------------------------------------------------------------

# BƯỚC 4: Fix Lỗi Network (dhclient Trick)

Sau khi login Ubuntu:

\`\`\`bash sudo dhclient

Lệnh này ép hệ thống xin lại IP cho tất cả network adapter.

## Kiểm tra IP

\`\`\`bash ip a

Bạn sẽ thấy:

lo → localhost (bỏ qua)

enp0s3 → NAT

Ví dụ:

inet 10.0.2.15

 Không dùng IP này để truy cập web.

enp0s8 → Host-only

Ví dụ:

inet 192.168.56.102

 Đây là IP cần dùng.

------------------------------------------------------------------------

# BƯỚC 5: Cài Môi Trường

\`\`\`bash sudo apt update && sudo apt upgrade -y

Cài package:

\`\`\`bash sudo apt install docker.io docker-compose-v2 python3-pip git
-y

## Phân quyền Docker

\`\`\`bash sudo usermod -aG docker \$USER newgrp docker

## Clone repository

\`\`\`bash git clone https://github.com/caduoiduianh/myreseach.git

------------------------------------------------------------------------

# BƯỚC 6: Truy Cập Trạm Điều Khiển

\`\`\`bash cd myreseach

Cấp quyền chạy:

\`\`\`bash chmod +x ctf_manager.sh

------------------------------------------------------------------------

# BƯỚC 7: Vận Hành Hệ Thống

## Cấu hình số đội

\`\`\`bash nano scripts/build_infra.py

Tìm biến:

NUM_TEAMS

Ví dụ:

\`\`\`python NUM_TEAMS = 2

## Khởi động hạ tầng

\`\`\`bash ./ctf_manager.sh start

Đợi khoảng **1--2 phút**.

Hệ thống sẽ tự:

-   tạo container
-   deploy challenge
-   tạo VPN
-   tạo scoreboard
-   setup database

------------------------------------------------------------------------

## Truy cập Scoreboard

http://`<IP_MAY_AO>`{=html}:3000

Ví dụ:

http://192.168.56.102:3000

------------------------------------------------------------------------

## VPN Server

http://`<IP_MAY_AO>`{=html}:51821

Password nếu có:

REDACTED

Tải file:

.conf

Import vào **Wireguard**.

------------------------------------------------------------------------

# Bắt đầu trận đấu

\`\`\`bash ./ctf_manager.sh game-start

Bot sẽ:

-   thả flag
-   kiểm tra SLA
-   rotate flag

------------------------------------------------------------------------

# Monitor Log

\`\`\`bash ./ctf_manager.sh monitor

Ví dụ log:

\[+\] Team 1 - Web - UP

→ service sống

\[-\] Team 1 - Reverse - DOWN

→ service chết

\[\*\] Rotated flags for Team 1

→ flag mới được chèn

------------------------------------------------------------------------

# Kịch bản QA / PenTest

## Test VPN

Sau khi bật VPN:

ping 192.168.2.100

------------------------------------------------------------------------

## Test Patch Service

SSH vào container team:

\`\`\`bash ssh team1@`<IP_MAY_AO>`{=html} -p 2201

Password:

REDACTED

Vào source:

\`\`\`bash cd \~/work

Sửa code thử:

\`\`\`bash nano app.py

Làm crash service → kiểm tra bot báo DOWN.

------------------------------------------------------------------------

# Reset hệ thống

\`\`\`bash ./ctf_manager.sh stop

Lệnh này sẽ:

-   stop container
-   remove network
-   clean docker

------------------------------------------------------------------------

# Repository

https://github.com/caduoiduianh/myreseach

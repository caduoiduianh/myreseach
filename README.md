> **Chỉ thử nghiệm trong VM lab cô lập.** Nếu đã dùng bản cũ, thu hồi khóa và thay thông tin đăng nhập trên máy chủ trước khi cho người chơi kết nối. Việc cập nhật mã nguồn không thay thông tin đã cấp. Xem hướng dẫn chuyển đổi ở cuối tài liệu.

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

```bash
sudo dhclient
```

Lệnh này ép hệ thống xin lại IP cho tất cả network adapter.

## Kiểm tra IP

```bash
ip a
```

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

```bash
sudo apt update && sudo apt upgrade -y
```

Cài package:

```bash
sudo apt install docker.io docker-compose-v2 python3-bcrypt git -y
```

## Phân quyền Docker

```bash
sudo usermod -aG docker "$USER"
newgrp docker
```

## Clone repository

```bash
git clone https://github.com/caduoiduianh/myreseach.git
```

------------------------------------------------------------------------

# BƯỚC 6: Truy Cập Trạm Điều Khiển

```bash
cd myreseach
```

Cấp quyền chạy:

```bash
chmod +x ctf_manager.sh
```

------------------------------------------------------------------------

# BƯỚC 7: Vận Hành Hệ Thống

## Cài mới trong VM lab

Cài Docker Compose v2, Python 3 và `python3-bcrypt`. Từ thư mục gốc, thay địa chỉ ví dụ bằng IPv4 của máy lab. Chọn từ 2 đến 25 đội. Kiểm tra trước khi chạy trên VM sạch.

```bash
python3 scripts/test_install.py
python3 scripts/init_secrets.py --host 192.168.56.102 --teams 4
./ctf_manager.sh start
```

Trình tạo chỉ dùng cho lần cài mới. Tệp `.env.example` cho biết tên biến. Không sao chép tệp rỗng thành `.env`. Trình tạo từ chối ghi đè tệp đã có.

| Nơi lưu cục bộ | Công dụng |
|---|---|
| `.env` | Mật khẩu DB, token bot, hash quản trị, thông tin SSH riêng của từng đội |
| `secrets/operator.json` | Mật khẩu ban đầu của tài khoản web `admin` và giao diện VPN |
| `secrets/teams.json` | Danh sách tài khoản web để nhập vào Initialize cho trận mới |

Giữ các tệp này trong kho lưu trữ bảo mật. Chỉ cấp thông tin của từng đội cho chính đội đó. Không chia sẻ nguyên tệp, log cấu hình hay đầu ra của `docker compose config`. Tài khoản web đội và SSH có mật khẩu riêng.

1. Mở http://127.0.0.1:3000 trên máy điều hành. Đăng nhập quản trị tại `/admin/login`. **Initialize xóa dữ liệu trận trước**. Chỉ nhập danh sách đội khi tạo trận mới, đúng thứ tự máy và số đội đã cấu hình. Với ba dịch vụ, chọn ba flag mỗi đội.
2. Giao diện VPN chỉ lắng nghe trên `127.0.0.1:51821` của VM. Dùng đường hầm quản trị nếu cần. Tạo và cấp riêng từng peer.
3. Kiểm tra trạng thái đội rồi chạy `./ctf_manager.sh game-start`. Theo dõi bằng `./ctf_manager.sh monitor`. Sửa mã trong các thư mục con của `~/work` qua SSH của đội. Kiểm tra lại dịch vụ sau restart.
4. `game-stop` chỉ dừng bot. `stop` dừng container và giữ dữ liệu. `destroy` có xác nhận và xóa dữ liệu, volume cùng cấu hình VPN. Sao lưu trước. Không dùng destroy để cập nhật phiên bản.

## Khi đã có hệ thống cũ

- Ngừng cho người chơi kết nối, sao lưu dữ liệu đội, MongoDB và các tệp cấu hình trong vùng chỉ quản trị viên được đọc. Không đưa bản sao vào Git.
- Thu hồi SSH key cũ ở các máy đã cấp quyền. Thay khóa máy chủ VPN và từng peer, gỡ cấu hình cũ, cấp lại từng người. Kiểm tra cả máy dự phòng.
- Dùng VM sạch và volume mới cho bản này. Tạo lại tài khoản, đổi mật khẩu quản trị và DB, cấp lại token bot. MongoDB chỉ chạy script khởi tạo lúc volume trống. Không tái sử dụng volume cũ với thông tin mới hoặc chạy script seed trên DB có dữ liệu.
- Kiểm tra bản sao phục hồi riêng và xác nhận thông tin cũ không còn đăng nhập được trước khi đưa vào sử dụng. Chưa có công cụ tự động chuyển dữ liệu trận cũ.

## Phiên đăng nhập và vận hành trên mạng lab

- Cài mới với Node 24 và MongoDB 7. Tài khoản đội dùng bcrypt. Mật khẩu phải có ít nhất 12 ký tự và không quá 72 byte. Dữ liệu đội dạng rõ từ bản cũ cần được cấp lại khi chuyển đổi. Không chạy Initialize trên trận đang diễn ra.
- Mỗi lần đăng nhập tạo phiên riêng có hạn 12 giờ. Đăng xuất chỉ thu hồi phiên đó. Đổi mật khẩu của đội làm mất hiệu lực tất cả phiên của đội. Dùng tên tài khoản máy dạng `team1`, `team2` theo thứ tự đã tạo.
- Dùng tên miền HTTPS riêng cho nền tảng, tách khỏi máy chủ dịch vụ thi đấu. Sau khi đặt reverse proxy nội bộ, khai báo `APP_ORIGIN` bằng URL gốc chính xác, không có dấu gạch chéo cuối và đặt `COOKIE_SECURE=true` trong `.env`. Cấu hình HTTP mặc định chỉ dành cho VM thử riêng. Chặn cổng nền tảng trực tiếp từ máy người chơi khi đã đặt proxy.
- DB dùng mạng nội bộ riêng. Web không gắn Docker socket hay thư mục đội. Trang tải xuống chỉ phục vụ mã mẫu gốc cho tài khoản đã xác thực. SSH chỉ gắn ba thư mục mã. Các cổng đội không được publish lên host. Chỉ mở UDP 51820 trên HOST_IP cho VPN. Vẫn cần kiểm tra firewall và ACL theo từng peer trước giải.
- Restart áp dụng cho chính đội đang đăng nhập và một trong ba dịch vụ. Web chỉ ghi tín hiệu vào volume riêng, giới hạn một yêu cầu mỗi 30 giây cho mỗi dịch vụ. PID 1 của dịch vụ đọc tín hiệu và Docker khởi động lại container theo chính sách restart. HTTP 202 chỉ xác nhận đã nhận yêu cầu. Kiểm tra trạng thái thực tế sau đó. Dùng Compose do script sinh để gắn `scripts/service_entry.sh` và volume tín hiệu.
- Cần khởi tạo volume tín hiệu trống với đúng UID 1001 của web. Trên cài mới, Docker lấy quyền từ thư mục trong image. Không dùng chung volume giữa các giải.

## Kiểm thử cho người phát triển

Chạy tại thư mục gốc trên Linux với Node 24, Python bcrypt và Docker. Hai bài thử cuối dùng container MongoDB tạm, không nối mạng và không gắn volume dữ liệu giải.

```bash
python3 scripts/test_install.py
cd core_services/ctf-platform
npm ci --ignore-scripts
npm run typecheck
npm run lint
npm run build
cd ../..
bash scripts/tests/run_access.sh
bash scripts/tests/restart.sh
```

Bài thử restart dùng tiến trình ngủ để kiểm tra cơ chế chuyển tín hiệu. Cần tổng duyệt thêm với các dịch vụ thật, VPN, tài khoản SSH và VM khôi phục riêng.

### Kiểm tra trước khi chạy bot

Dùng đủ tài khoản từ `team1` đến `teamN` theo `NUM_TEAMS` (1–25). Tên hiển thị có thể đổi. Tài khoản gắn cố định với máy. Bot và API phải được cập nhật cùng nhau vì mỗi báo cáo dùng cả ID MongoDB của đội và số máy. Dừng bot trước khi thay danh sách đội hoặc sửa flag thủ công.

Chạy `./ctf_manager.sh start` để sinh lại cấu hình Compose và khởi động hạ tầng. Chỉ khởi tạo dữ liệu cho giải mới. Nếu nâng cấp giải cũ, kiểm tra tài khoản và ba flag mỗi đội trước khi chạy `game-start`. Nếu danh sách chưa khớp, giữ nguyên dữ liệu và kiểm tra lại bản sao lưu cùng cấu hình. Khởi tạo lại sẽ xóa điểm.

`game-start` chờ bot kiểm tra danh sách, ba tệp flag và ba dịch vụ web, crypto, reverse của từng đội, rồi đồng bộ lượt flag đầu tiên. Nếu thất bại, xem `docker compose logs game_bot`. Sau khi bắt đầu, dịch vụ hỏng được tính vào SLA. Chạy `python3 scripts/test_roster.py` để thử với 25 đội giả lập.

### Điều khiển trận trên trang Admin Dashboard

1. Chạy `./ctf_manager.sh game-start` để chuẩn bị bot. Trong trạng thái Waiting, bot cấp flag đầu và kiểm tra lại các dịch vụ định kỳ. Nút **Start** cần xác nhận đúng danh sách máy từ bot trong vòng 30 giây.
2. Bấm **Start** để tính giờ và nhận điểm. Đồng hồ đếm thời gian thi thực tế. Mỗi lượt SLA dài 30 giây tính từ lúc bắt đầu. Máy chủ từ chối báo cáo sai lượt.
3. **Pause** dừng đồng hồ và chặn điểm từ nộp flag, SLA, điểm thụ động và sửa điểm thủ công. **Resume** tiếp tục từ thời gian đã lưu. Nếu cần bảo trì, bấm Pause trước khi dừng bot. Lệnh `game-stop` chỉ dừng container của bot.
4. **Freeze** giữ nguyên bảng điểm và thống kê công khai. Trận vẫn chạy, đội vẫn xem được điểm của mình. **Unfreeze** công bố số liệu hiện tại.
5. **End** kết thúc trận và công bố điểm. Không thể tiếp tục trận đã kết thúc. Sao lưu dữ liệu trước khi khởi tạo giải mới.

Triển khai một tiến trình web như Compose mặc định. MongoDB lưu trạng thái trận và bản chụp bảng điểm. Tiến trình web đợi các lượt ghi điểm đã tiếp nhận hoàn tất trước khi đổi trạng thái. Nếu máy chủ bị ngắt khi đang Running, đồng hồ vẫn tính thời gian gián đoạn. Tạm dừng trước khi sao lưu. Cập nhật web và bot cùng nhau giữa các giải.

### Vòng đời flag

Mỗi lượt dài 60 giây thi đấu, tương ứng hai lượt SLA. Tạm dừng cũng dừng hạn dùng. Giao diện đánh số từ 1, API tính từ 0. Máy chủ cấp riêng cho web, crypto và reverse theo mã trận, ID đội và lượt. Cấp lại trong cùng lượt giữ nguyên giá trị và lịch sử. Flag cũ hết hiệu lực tại ranh giới lượt, kể cả khi bot chưa ghi xong tệp mới.

Bot ghi vào các tệp đã mount, đọc lại ngay rồi đối chiếu với máy chủ khoảng 10 giây một lần. Nếu một dịch vụ lệch, Admin Dashboard hiển thị số máy và dịch vụ. Máy chủ từ chối nộp flag của máy đó cho đến khi khớp lại. Khi chưa có xác nhận trong lượt hoặc xác nhận đã cũ từ 30 giây, máy chủ tạm ngừng nhận flag. Điểm thụ động chỉ chạy khi tất cả máy đã khớp. SLA vẫn được kiểm tra riêng.

Nếu có cảnh báo, bấm **Pause**, kiểm tra các mount và quyền ghi, chạy `./ctf_manager.sh game-stop` rồi `./ctf_manager.sh game-start` để bot đồng bộ lại. Đợi **Flags verified** trước khi **Resume**. Giữ nguyên dữ liệu giải trong lúc xử lý. Không ghi giá trị flag vào nhật ký.

Sau lần cấp đầu, không thêm hoặc xóa đội và không sửa hay xóa bản ghi flag thủ công. Thống kê tính toàn bộ các lượt của giải hiện tại. Sao lưu trước khi khởi tạo giải mới vì thao tác khởi tạo vẫn xóa lịch sử cũ. Không nâng cấp giữa trận từ bản chưa có ID trận và lượt.

### Đối soát điểm

Mỗi lượt nộp được lưu cùng điểm cộng, điểm trừ và ID hai đội trong một thao tác MongoDB. SLA, điểm thụ động và điều chỉnh của quản trị viên nằm trong bộ sưu tập `scoreEvents`. Trường cũ `teams.score` không còn dùng để tính điểm. Sau khởi động, web dựng lại điểm từ dữ liệu gốc. Giữ một tiến trình web, sao lưu toàn bộ DB và chỉ nâng cấp trước giải mới.

Quản trị viên có thể dùng `GET /api/admin/ledger` để so sánh điểm hiện tại với điểm dựng lại và xem lý do điều chỉnh. Nếu lệch điểm, tạm dừng giải, sao lưu rồi kiểm tra lại sau khi khởi động lại web. Không sửa điểm bằng lệnh DB trực tiếp.

### Luật A&D phiên bản ad-1

Xem `/rules` hoặc `/api/config` để đọc cấu hình. Chỉnh trong lúc Waiting. Mặc định tự nộp được 10 điểm. Nộp flag đội khác được 200 điểm và đội giữ flag mất 50 điểm. Mỗi đội chỉ nộp được một lần cho mỗi flag. Mỗi 30 giây thi đấu, mỗi dịch vụ đạt cộng 10, hỏng trừ 50. Nếu không phân giải được tên máy do DNS, bỏ qua báo cáo của máy đó. Các đội bằng điểm cùng hạng. Điểm thụ động là tùy chọn, mặc định tắt. Khi bật, mỗi flag chưa bị đội khác nộp có thể nhận tối đa một lần trong lượt. Dừng và bật lại lịch thụ động khi khởi động lại web.

Kiểm tra với `python3 scripts/test_drill.py` sau khi cài requests. Bài này mở các dịch vụ mẫu trên loopback và chạy 30 lượt tăng tốc ở từng quy mô, không thay thế thử nghiệm trên mạng giải.

### Phân quyền VPN cho tối đa 25 đội

Chạy trên một VM Linux riêng, có WireGuard và nftables. Chọn địa chỉ LAN riêng của VM cho HOST_IP. Dành riêng các dải 10.8.0.0/24, 172.25.0.0/16, 172.26.0.0/24 và 172.27.0.0/16. Tránh chạy nhiều bản triển khai cùng tên trên một Docker host.

Tạo từng peer trong WG-Easy tại 127.0.0.1:51821. Xác minh địa chỉ thực tế trước khi giao cấu hình. Với đội i tính từ 1, cấp tối đa bốn IP từ 10.8.0.(2 + 4 × (i − 1)). Đội 1 dùng .2–.5, đội 2 dùng .6–.9, đội 25 dùng .98–.101. Quyền SSH dựa trên IP của peer. Nếu một đội thiếu người, giữ trống phần địa chỉ còn lại của đội đó. Không cấp lại IP cũ khi chưa thu hồi peer cũ.

Mọi kết nối của người chơi đi tới 10.8.0.1 trong VPN. Web ở cổng 3000. Cổng SSH là 2200 + i, chỉ cho phép bốn IP của đội i. Web, reverse và crypto của đội i lần lượt ở cổng 8100 + i, 8200 + i và 8300 + i. Giao diện quản trị chỉ dùng trên loopback của VM. Giữ APP_ORIGIN trống nếu dùng hai địa chỉ truy cập này. Không chạy scripts/vpn_acl.sh trên host. WG-Easy gọi script trong namespace riêng.

Trước giải, kiểm tra một peer từng đội, truy cập đúng SSH, từ chối SSH chéo, trang quản trị và API bot. Kiểm tra từ máy LAN chưa kết nối VPN. Nếu sai, dừng VPN và chưa mở trận. Khi nâng cấp, sao lưu cấu hình cũ và tạo lại cấu hình client với AllowedIPs 10.8.0.1/32.

## King of the Hill

Chọn KoTH khi khởi tạo đội và mở trận từ trang quản trị. Một trọng tài theo dõi ba mục tiêu North, Central và South. Trọng tài tự xác minh quyền kiểm soát theo đề thi, cấp mã trong bảng điều khiển và chuyển riêng cho đội đạt yêu cầu. Không gửi mã qua chat chung. Đội nộp mã ở dashboard. Hệ thống này cần người xác minh, chưa có tác nhân tự xác minh trên máy mục tiêu.

- Mỗi mục tiêu có tối đa một chủ. Mã dùng một lần, hết hạn sau 60 giây thi đấu hoặc khi cấp mã mới cho cùng mục tiêu. Server nhận lần hợp lệ đầu tiên. Đội đang giữ không thể tự nhận lại.
- Mỗi giây giữ mỗi mục tiêu được 1 điểm. Cộng theo mili giây, bằng điểm cùng hạng. KoTH không tính flag, SLA hay điểm thụ động.
- Trọng tài có thể trả về trung lập hoặc báo offline. Cả hai thao tác xóa chủ và mã. Đưa online trở lại ở trạng thái trung lập.
- Pause dừng đồng hồ và việc chuyển quyền. Freeze chỉ giữ nguyên bảng công khai. End chốt điểm và công khai kết quả. Kiểm tra từng khoảng giữ tại `/api/admin/ledger` trước khi mở trận mới.

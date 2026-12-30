# CTF nội bộ · Attack & Defense và King of the Hill

Bản thử nghiệm cho 2–25 đội, tối đa bốn người mỗi đội. Dùng một tiến trình Next.js, MongoDB 7, bộ điều khiển A&D và cổng WireGuard. KoTH dùng trọng tài xác minh thủ công. Mỗi lần chỉ vận hành một trận. Dùng VM Linux riêng với mạng lab tách biệt. Không chuyển tiếp cổng từ Internet. Không đặt dữ liệu cá nhân, mã nguồn riêng hoặc khóa dùng thật trong lab.

Trước khi mở giải, kiểm tra đủ [quyền VPN](#phân-quyền-vpn-cho-tối-đa-25-đội), thử lại lịch thi đấu trên đúng phần cứng, thử phục hồi sang máy khác và đối chiếu điểm. Các bài CI dùng dữ liệu tạm. Chưa có chứng nhận tải cho cả cụm dịch vụ thực tế.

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
3. Với KoTH, bỏ qua bot và làm theo mục [King of the Hill](#king-of-the-hill). Với A&D, kiểm tra trạng thái đội rồi chạy `./ctf_manager.sh game-start`. Theo dõi bằng `./ctf_manager.sh monitor`. Sửa mã trong các thư mục con của `~/work` qua SSH của đội. Kiểm tra lại dịch vụ sau restart.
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

Chạy tại thư mục gốc trên Linux với Node 24, Python bcrypt, requests và Docker. Ba bài thử cuối dùng container MongoDB tạm, không nối mạng và không gắn volume dữ liệu giải.

```bash
python3 scripts/test_install.py
cd core_services/ctf-platform
npm ci --ignore-scripts
npm run typecheck
npm run lint
npm run build
cd ../..
node scripts/tests/holds.mjs
bash scripts/tests/run_access.sh
bash scripts/tests/restart.sh
bash scripts/tests/backup.sh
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

## Vận hành khi ngắt Internet

Trên VM Linux sạch đã có Docker Engine, Compose v2, WireGuard, nftables, Python 3, bcrypt và requests, dùng cùng thư mục dự án và cùng số đội từ lúc chuẩn bị đến khi thi. Tạo thông tin đăng nhập một lần như trên. Khi còn Internet, chạy các lệnh sau trước lần khởi động đầu tiên.

```bash
python3 scripts/build_infra.py
python3 scripts/build_vpn.py
docker compose --profile game_logic pull --ignore-buildable
docker compose --profile game_logic build
docker compose -f docker-compose-wg.yml pull
```

Lưu mã commit và danh sách image kèm ID trên máy điều hành. Giữ bản sao image dành cho VM dự phòng cùng kiến trúc. Tắt đường ra Internet của VM, giữ mạng lab và chạy như sau.

```bash
export CTF_OFFLINE=1
./ctf_manager.sh start
```

Biến này yêu cầu Compose chỉ dùng image có sẵn. Đặt lại trong mỗi phiên shell, kể cả khi gọi `game-start`. Nếu thiếu image, dừng và bổ sung đúng phiên bản trong giai đoạn chuẩn bị. Xác nhận giờ trên máy chủ, kiểm tra web quản trị ở loopback và kiểm thử đường VPN trước khi cấp tài khoản. Không để máy chủ tự ngủ trong trận.

## Xuất kết quả và sao lưu

Sau Pause hoặc End, vào Admin → Scoreboard. CSV chứa điểm trực tiếp và điểm tính lại từng đội. JSON có thêm lịch sử sự kiện và khoảng giữ mục tiêu. Kiểm tra từng cặp `score` và `replayed`. Khi có chênh lệch, giữ nguyên dữ liệu, tạm dừng và điều tra. Tệp quản trị có thể chứa lý do điều chỉnh và điểm chưa công bố khi Freeze.

Để tạo bản sao nguội, chọn thư mục riêng ngoài repo trên ổ đã mã hóa. Tài khoản thực hiện cần đọc được cả dữ liệu VPN. Sau khi dừng mọi người ghi, chỉ bật lại DB và chờ sẵn sàng.

```bash
./ctf_manager.sh stop
docker compose up -d --no-build --pull never ctf_mongo
bash scripts/backup.sh /mnt/ctf-protected
```

Chỉ sử dụng thư mục sao lưu có đủ `SHA256SUMS`, `db.gz` và `files.tar.gz`. Tệp chứa thông tin đăng nhập, khóa VPN, mã đội và dữ liệu giải. Bảo vệ bản sao và lưu checksum riêng trên thiết bị tin cậy. Không đưa vào Git. Bản sao bỏ qua các phiên đăng nhập. Khởi động lại theo chế độ offline, không Initialize. Với A&D, chờ bot kiểm tra trước khi tiếp tục.

## Phục hồi trên VM sạch

1. Cô lập VM dự phòng. Giữ máy chính ngắt khỏi mạng thi. Dùng cùng mã nguồn, tên thư mục Compose, địa chỉ lab, phiên bản image và volume mới. Kiểm tra `sha256sum -c SHA256SUMS` trong thư mục sao lưu đã xác thực. Dừng nếu có lỗi.
2. Trong bản checkout sạch chưa có .env, secrets, team_data hoặc vpn_data, đặt `BACKUP` trỏ đến thư mục sao lưu tuyệt đối. Khôi phục với quyền quản trị để giữ chủ tệp. Kiểm tra các tệp trước khi bật dịch vụ.

```bash
tar --keep-old-files -xzpf "$BACKUP/files.tar.gz"
python3 scripts/build_infra.py
python3 scripts/build_vpn.py
docker compose up -d --no-build --pull never ctf_mongo
```

3. Chờ MongoDB khởi tạo xong. Chỉ trên volume mới với dữ liệu mặc định, dùng lệnh sau để thay các collection khởi tạo bằng bản sao. Tham số `--drop` xóa collection đích. Tuyệt đối không chạy trên máy chính hoặc DB đã có trận.

```bash
docker compose exec -T ctf_mongo sh -ec '
  exec mongorestore --archive --gzip --drop --stopOnError --nsInclude="ctf-platform.*" \
    --username=admin --password="$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase=admin
' < "$BACKUP/db.gz"
```

4. Kiểm tra số bản ghi được khôi phục, chạy offline và đăng nhập lại. Không Initialize. Đối chiếu thời gian, trạng thái, JSON, bản vá, tệp flag và từng peer với kết quả trước sự cố. Xác minh lại danh tính máy SSH qua kênh quản trị nếu host key thay đổi. Chỉ cho người chơi kết nối sau khi xác nhận máy cũ đã ngắt và dữ liệu khớp. Nếu khôi phục lỗi, cô lập máy dự phòng và giữ bản sao gốc.

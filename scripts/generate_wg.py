import os

HOST_IP = os.getenv("HOST_IP", "192.168.2.100") # Normal wifi
# HOST_IP = os.getenv("HOST_IP", "172.20.10.3") # Apple hostpot

def generate_wg_compose():
    yaml_content = f"""version: '3.8'

services:
  ctf_vpn:
    image: ghcr.io/wg-easy/wg-easy
    container_name: ctf_vpn
    environment:
      - WG_HOST={HOST_IP}
      - PASSWORD_HASH=$$2a$12$6Xi9V2V1xvVnPin6Z5yzzOBGWXsyU8GEmgq84U0Q80gOZHQzbgYQS  # Mật khẩu vào trang quản lý VPN
      - WG_PORT=51820
    volumes:
      - ./vpn_data:/etc/wireguard
    ports:
      - "51820:51820/udp"
      - "51821:51821/tcp" # Cổng cho Giao diện quản lý Web
    restart: unless-stopped
    cap_add:
      - NET_ADMIN
      - SYS_MODULE
    sysctls:
      - net.ipv4.ip_forward=1
      - net.ipv4.conf.all.src_valid_mark=1
"""
    with open("docker-compose-wg.yml", "w") as f:
        f.write(yaml_content)
    
    print("[+] Đã nâng cấp lên giao diện quản lý WG-Easy!")

if __name__ == "__main__":
    generate_wg_compose()
from pathlib import Path
from lab_config import topology

NUM_TEAMS, HOST_IP = topology()


def generate_wg_compose():
    shared = ["arena", "players"] + [f"ssh{i}" for i in range(1, NUM_TEAMS + 1)]
    definitions = "\n".join(f"  {key}:\n    external: true\n    name: ctf_{key}" for key in shared)
    attached = "\n".join(
        f"      ssh{i}:\n        ipv4_address: 172.27.{i}.3" for i in range(1, NUM_TEAMS + 1)
    )
    content = f"""networks:
  edge: {{}}
{definitions}

services:
  ctf_vpn:
    image: ghcr.io/wg-easy/wg-easy:14
    container_name: ctf_vpn
    environment:
      WG_HOST: "{HOST_IP}"
      PASSWORD_HASH: ${{WG_PASSWORD_HASH:?Missing VPN password hash}}
      WG_PORT: "51820"
      WG_DEFAULT_ADDRESS: "10.8.0.x"
      WG_DEFAULT_DNS: ""
      WG_ALLOWED_IPS: "10.8.0.1/32"
      WG_PRE_UP: "iptables-nft -P FORWARD DROP"
      WG_POST_UP: "sh /opt/ctf-acl.sh"
      WG_POST_DOWN: "true"
      CTF_VPN_NAMESPACE: gateway
      NUM_TEAMS: "{NUM_TEAMS}"
    volumes:
      - ./vpn_data:/etc/wireguard
      - ./scripts/vpn_acl.sh:/opt/ctf-acl.sh:ro
    ports:
      - "{HOST_IP}:51820:51820/udp"
      - "127.0.0.1:51821:51821/tcp"
    networks:
      edge: {{}}
      players:
        ipv4_address: 172.26.0.11
      arena:
        ipv4_address: 172.25.0.254
{attached}
    healthcheck:
      test: ["CMD-SHELL", "wg show wg0 >/dev/null && iptables-nft -C CTF_FORWARD -j DROP && iptables-nft -C INPUT -j CTF_INPUT"]
      interval: 3s
      timeout: 3s
      retries: 20
    restart: unless-stopped
    cap_add: [NET_ADMIN]
    sysctls:
      - net.ipv4.ip_forward=1
      - net.ipv4.conf.all.src_valid_mark=1
"""
    Path("docker-compose-wg.yml").write_text(content)
    print(f"VPN gateway configured for {NUM_TEAMS} teams")


if __name__ == "__main__":
    generate_wg_compose()

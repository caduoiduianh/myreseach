#!/bin/sh
# Runs only in the dedicated VPN network namespace (never on the host).
set -eu
test -f /.dockerenv
test "${CTF_VPN_NAMESPACE:-}" = gateway
test "${NUM_TEAMS}" -ge 1 && test "$NUM_TEAMS" -le 25
iptables-nft -P FORWARD DROP
iptables-nft -N CTF_INPUT 2>/dev/null || iptables-nft -F CTF_INPUT
iptables-nft -N CTF_FORWARD 2>/dev/null || iptables-nft -F CTF_FORWARD
iptables-nft -t nat -N CTF_PORTS 2>/dev/null || iptables-nft -t nat -F CTF_PORTS
iptables-nft -C INPUT -j CTF_INPUT 2>/dev/null || iptables-nft -I INPUT 1 -j CTF_INPUT
iptables-nft -C FORWARD -j CTF_FORWARD 2>/dev/null || iptables-nft -I FORWARD 1 -j CTF_FORWARD
iptables-nft -t nat -C PREROUTING -i wg0 -d 10.8.0.1 -j CTF_PORTS 2>/dev/null ||
    iptables-nft -t nat -I PREROUTING 1 -i wg0 -d 10.8.0.1 -j CTF_PORTS
iptables-nft -A CTF_INPUT -i wg0 -j DROP
for net in 172.25.0.0/16 172.26.0.0/24 172.27.0.0/16; do
    iptables-nft -A CTF_INPUT -s "$net" -j DROP
done
iptables-nft -A CTF_FORWARD -o wg0 -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT
iptables-nft -t nat -C POSTROUTING -s 10.8.0.0/24 -j MASQUERADE 2>/dev/null ||
    iptables-nft -t nat -A POSTROUTING -s 10.8.0.0/24 -j MASQUERADE

forward_port() {
    iptables-nft -t nat -A CTF_PORTS -p tcp --dport "$1" -j DNAT --to-destination "$2:$3"
    iptables-nft -A CTF_FORWARD -i wg0 -p tcp -s "$4" -d "$2" --dport "$3" -m conntrack --ctstate DNAT -j ACCEPT
}

# Each team has a block of four /32 addresses, starting at 10.8.0.2.
forward_port 3000 172.26.0.10 8080 10.8.0.0/24
i=1
while [ "$i" -le "$NUM_TEAMS" ]; do
    forward_port "$((8100+i))" "172.25.$i.11" 8000 10.8.0.0/24
    forward_port "$((8200+i))" "172.25.$i.12" 1337 10.8.0.0/24
    forward_port "$((8300+i))" "172.25.$i.13" 9003 10.8.0.0/24
    iptables-nft -t nat -A CTF_PORTS -p tcp --dport "$((2200+i))" -j DNAT --to-destination "172.27.$i.2:2222"
    for member in 0 1 2 3; do
        iptables-nft -A CTF_FORWARD -i wg0 -p tcp -s "10.8.0.$((2+4*(i-1)+member))/32" -d "172.27.$i.2" --dport 2222 -m conntrack --ctstate DNAT -j ACCEPT
    done
    i=$((i+1))
done
iptables-nft -A CTF_FORWARD -j DROP

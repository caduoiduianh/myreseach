#!/usr/bin/env python3
import socket
import threading

# vuln: Key has been fixed and short, easily to brute-force or known-plaintext attack
KEY = b'SECRET'

def xor(data, key):
    return bytes([data[i] ^ key[i % len(key)] for i in range(len(data))])

def handle(conn):
    try:
        conn.sendall(b"1. Get Encrypted Flag\n2. Encrypt Your text\n> ")
        choice = conn.recv(1024).strip()
        
        if choice == b'1':
            with open('/flags/current_flag.txt', 'rb') as f:
                flag = f.read().strip()
            enc = xor(flag, KEY)
            conn.sendall(b"Encrypted Flag (Hex): " + enc.hex().encode() + b"\n")
        elif choice == b'2':
            conn.sendall(b"Enter text to encrypt: ")
            text = conn.recv(1024).strip()
            enc = xor(text, KEY)
            conn.sendall(b"Result (Hex): " + enc.hex().encode() + b"\n")
    except: 
        pass
    finally: 
        conn.close()

server = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
server.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
server.bind(('0.0.0.0',9003))
server.listen(5)

while True:
    conn, addr = server.accept()
    threading.Thread(target=handle, args=(conn,)).start()

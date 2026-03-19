import sys

try:
    FLAG = open("flag.txt", "r").read().strip()
except:
    FLAG = "Thanks-for-testing-the-flag"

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

#!/usr/bin/env python3
import sys
import time


print("Welcome to Secure Service v1.0", flush=True)

try:
    user_input = input("Please enter password: ")
    if user_input == "secret123":
        # Bot and player read flag file here
        with open("flag.txt", "r") as f:
            print(f"Access Granted! Flag: {f.read().strip()}", flush=True)
    else:
        print("Wrong password!", flush=True)
except Exception:
    pass

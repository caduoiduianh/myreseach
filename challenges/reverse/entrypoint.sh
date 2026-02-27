#!/bin/bash
echo "Compiling Challenge..."
# [FIX] Biên dịch từ vuln.c
gcc -o vuln vuln.c -fno-stack-protector -z execstack
echo "Starting Service..."
socat TCP-LISTEN:9999,fork,reuseaddr EXEC:"./vuln"

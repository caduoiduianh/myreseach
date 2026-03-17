#!/bin/bash
stdbuf -i0 -o0 -e0 socat TCP-LISTEN:1337,reuseaddr,fork EXEC:"./vuln"
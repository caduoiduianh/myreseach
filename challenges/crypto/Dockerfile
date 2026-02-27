FROM python:3.9-slim
RUN apt-get update && apt-get install -y socat net-tools
WORKDIR /app

# [FIX] Copy đúng file server.py
COPY server.py .

RUN echo "Fake-flag-for-testing-the-challenges" > flag.txt

# [FIX] Chạy đúng file server.py
CMD socat TCP-LISTEN:1337,fork,reuseaddr EXEC:"python3 -u server.py"

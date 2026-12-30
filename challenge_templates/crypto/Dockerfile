FROM python:3.9-slim
RUN apt-get update && apt-get install -y socat net-tools
WORKDIR /app

# Copy server.py file 
COPY server.py .

RUN echo "Fake-flag-for-testing-the-challenges" > flag.txt

# Run server.py file
ENTRYPOINT ["/bin/sh", "/opt/ctf-entry.sh"]
CMD socat TCP-LISTEN:9003,fork,reuseaddr EXEC:"python3 -u server.py"

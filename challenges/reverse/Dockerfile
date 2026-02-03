FROM ubuntu:20.04

# Install compiler and socat
RUN apt-get update && apt-get install -y gcc socat build-essential

# Make directory working
WORKDIR /app

# Copy code and compile
COPY vuln.c .
COPY flag.txt .
RUN gcc -o vuln vuln.c -fno-stack-protector -z execstack -no-pie -w

# Grant execution permission
RUN chmod +x vuln

# Run service by socat on port 1337
CMD ["socat", "TCP-LISTEN:1337,reuseaddr,fork", "EXEC:./vuln"]

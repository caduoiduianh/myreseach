FROM ubuntu:20.04
ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update && apt-get install -y gcc socat build-essential
WORKDIR /app

# Copy source code 
COPY vuln.c .

EXPOSE 1337

# Force it to compile before enabling the socat port.
ENTRYPOINT ["/bin/sh", "/opt/ctf-entry.sh"]
CMD sh -c "gcc -o vuln vuln.c -fno-stack-protector -z execstack -no-pie -w && socat TCP-LISTEN:1337,reuseaddr,fork EXEC:./vuln"

FROM ubuntu:20.04
RUN apt-get update && apt-get install -y gcc socat make vim nano
WORKDIR /app

# [FIX] Copy đúng file vuln.c
COPY vuln.c .
COPY entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh
RUN echo "Fake-flag-for-testing-the-challenges" > flag.txt
CMD ["/entrypoint.sh"]

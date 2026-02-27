FROM python:3.9-slim

RUN apt-get update && apt-get install -y \
    openssh-server \
    vim \
    nano \
    net-tools \
    curl \
    iputils-ping \
    && rm -rf /var/lib/apt/lists/*

RUN pip install --no-cache-dir flask jinja2

RUN mkdir -p /var/run/sshd
RUN echo 'PermitRootLogin yes' >> /etc/ssh/sshd_config
RUN echo 'root:REDACTED' | chpasswd

WORKDIR /app

COPY app.py .
COPY entrypoint.sh /entrypoint.sh

RUN sed -i 's/\r$//' /entrypoint.sh
RUN chmod +x /entrypoint.sh

RUN echo "Fake-Flag-For-Testing-The-Challenges" > flag.txt

EXPOSE 22 8000

CMD ["/entrypoint.sh"]
FROM python:3.9-slim
RUN apt-get update && apt-get install -y sshpass openssh-client netcat-openbsd curl
WORKDIR /app
COPY requirements.txt .
RUN pip install -r requirements.txt
COPY . .
CMD ["python3", "-u", "host_bot.py"]

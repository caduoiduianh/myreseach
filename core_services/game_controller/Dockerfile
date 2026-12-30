FROM python:3.9-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY host_bot.py .
CMD ["python3", "-u", "host_bot.py"]

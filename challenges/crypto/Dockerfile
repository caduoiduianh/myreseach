FROM python:3.9-slim

WORKDIR /app

# Copy code
COPY server.py .
COPY flag.txt .

# Run file python ( Python code need to listen on 0.0.0.0 that outside can access)
CMD ["python", "server.py"]
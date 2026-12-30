FROM python:3.9-slim
WORKDIR /app
RUN pip install --no-cache-dir flask jinja2
COPY app.py .
COPY entrypoint.sh /entrypoint.sh
RUN sed -i 's/\r$//' /entrypoint.sh && chmod +x /entrypoint.sh
EXPOSE 8000
ENTRYPOINT ["/bin/sh", "/opt/ctf-entry.sh"]
CMD ["/entrypoint.sh"]

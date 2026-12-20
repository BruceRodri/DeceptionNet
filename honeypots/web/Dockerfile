FROM python:3.12-alpine
RUN addgroup -g 10001 web && adduser -D -H -u 10001 -G web web && mkdir -p /app /registros && chown -R web:web /app /registros
WORKDIR /app
COPY --chown=web:web server.py .
USER 10001:10001
EXPOSE 8080
CMD ["python", "-u", "/app/server.py"]

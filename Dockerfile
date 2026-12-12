FROM python:3.11-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    curl \
    ca-certificates \
    git \
    nodejs \
    npm \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

RUN git clone --depth 1 https://https://github.comBrainicism/bgutil-ytdlp-pot-provider.git /opt/bgutil \
    && cd /opt/bgutil/server \
    && npm install \
    && npx tsc

COPY requirements.txt .
RUN pip install --no-cache-dir -U yt-dlp -r requirements.txt

COPY app.py .

ENV PORT=8080
EXPOSE 8080

CMD ["sh", "-c", "node /opt/bgutil/server/build/main.js --port 4416 & sleep 2 && exec gunicorn --bind 0.0.0.0:8080 --workers 2 --threads 4 --timeout 120 app:app"]
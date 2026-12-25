FROM python:3.11-slim

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONPATH=/app \
    DATA_DIR=/app/data

RUN apt-get update && apt-get install -y --no-install-recommends gcc libpq-dev && rm -rf /var/lib/apt/lists/*

COPY sanjeevani-backend/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

COPY sanjeevani-backend/ ./
COPY data/ /app/data/

# Train scikit-learn model.joblib artifact during image build if not already present
RUN python scripts/train_nlp.py

EXPOSE 8000

# Single worker keeps RSS well under Render's 512 MB free-tier limit; binds to $PORT
CMD ["sh", "-c", "gunicorn app.main:app -k uvicorn.workers.UvicornWorker -w 1 -b 0.0.0.0:${PORT:-8000}"]

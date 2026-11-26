FROM nvcr.io/nvidia/deepstream:7.1-triton-multiarch

ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3-pip \
    libpq-dev \
    && rm -rf /var/lib/apt/lists/*

RUN python3 -m pip install --no-cache-dir psycopg2-binary python-dotenv

WORKDIR /opt/deepstream-pipeline
COPY app.py pgie_config.txt sgie_config.txt tracker_config.txt analytics_config.txt ./

ENTRYPOINT ["python3", "app.py"]

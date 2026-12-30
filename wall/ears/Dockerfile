# Speech to text for the wall's Talk tab. Everything it needs is inside, so nothing said here leaves the house.
FROM python:3.12-slim AS model
ADD --checksum=sha256:0cdba2b8aaab69e04847f3427cc9709574112e67913a1a84b7fec3a8729faa9a https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-whisper-small.en.tar.bz2 /tmp/m.tar.bz2
RUN mkdir /model && python -c "import tarfile, shutil; [shutil.copyfileobj(t.extractfile(m), open('/model/' + m.name.split('small.en-')[-1], 'wb')) for t in [tarfile.open('/tmp/m.tar.bz2', 'r|bz2')] for m in t if m.name.endswith(('encoder.int8.onnx', 'decoder.int8.onnx', 'tokens.txt'))]"

FROM python:3.12-slim
RUN pip install --no-cache-dir --disable-pip-version-check sherpa-onnx==2.0.4 numpy==2.5.5
COPY --from=model /model /model
COPY ears.py /ears.py
USER nobody
EXPOSE 8070
HEALTHCHECK --interval=10s --timeout=4s --start-period=30s --retries=3 CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8070/health', timeout=3)"]
CMD ["python", "-u", "/ears.py"]

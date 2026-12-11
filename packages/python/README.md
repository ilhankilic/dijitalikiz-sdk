# dijitalikiz (Python SDK)

Official MIT-licensed synchronous and asynchronous Python SDK for [dijitalikiz.app](https://dijitalikiz.app).

```bash
pip install -e ".[dev]"
pytest -v
```

```python
import os
from dijitalikiz import DijitalIkizClient

with DijitalIkizClient(api_key=os.environ["DIJITALIKIZ_API_KEY"]) as client:
    twins = client.list_twins()
    print(twins["ikizler"])
```

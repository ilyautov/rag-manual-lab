"""Необязательный экспорт позиций локального BERT для опыта главы 22."""
import base64
import hashlib
import json
from pathlib import Path

import torch
import transformers
from transformers import AutoModel, AutoTokenizer

MODEL = "cointegrated/rubert-tiny2"
REV = "e8ed3b0c8bbf4fb6984c3de043bf7d2f4e5969ae"
source = Path(__file__).with_name("contexts.json").read_text(encoding="utf-8").encode("utf-8")
pages = json.loads(source)
settings = dict(revision=REV, local_files_only=True)
tokenizer = AutoTokenizer.from_pretrained(MODEL, **settings)
model = AutoModel.from_pretrained(MODEL, **settings).eval()
torch.set_num_threads(1)


@torch.inference_mode()
def encode(text):
    tokens = tokenizer(text, return_offsets_mapping=True, return_tensors="pt")
    offsets = tokens.pop("offset_mapping")[0].tolist()
    if len(offsets) > model.config.max_position_embeddings:
        raise ValueError("Окно не помещается")
    state = model(**tokens).last_hidden_state[0].cpu().numpy().astype("<f4")
    return dict(text=text, offsets=offsets, vectors=base64.b64encode(state.tobytes()).decode())


def section(p):
    return "\n".join([p["title"], p["lead"], p["body"]])


records = {}
for i, page in enumerate(pages):
    key = page["id"]
    records[key] = dict(
        question=encode(page["question"]),
        alone=encode(page["body"]),
        title=encode(page["title"] + "\n" + page["body"]),
        page=encode(section(page)),
    )

pairs = []
for i in range(0, len(pages), 2):
    for first, second in ((i, i+1), (i+1, i)):
        pairs.append(encode(section(pages[first]) + "\n\n" + section(pages[second])))
print(json.dumps(dict(model=MODEL, rev=REV, torch=torch.__version__, transformers=transformers.__version__,
                      dim=model.config.hidden_size, source=hashlib.sha256(source).hexdigest(),
                      records=records, pairs=pairs), ensure_ascii=False))

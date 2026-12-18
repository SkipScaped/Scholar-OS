#!/usr/bin/env python3
"""
Local PyTorch + Hugging Face FastAPI inference server for O Level Scholar OS.
Start after training (or with HuggingFaceTB/SmolLM2-135M-Instruct):
  pip install fastapi uvicorn torch transformers peft
  python3 ml/local_inference_server.py --model ml/checkpoints/scholar-smollm2-merged --port 8008
Then configure PyTorch Server URL = http://localhost:8008 inside Settings -> Local LLM & PyTorch Studio.
"""
from __future__ import annotations

import argparse
import os
import torch
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from transformers import AutoModelForCausalLM, AutoTokenizer
import uvicorn

app = FastAPI(title="O Level Scholar PyTorch LLM Server")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

MODEL_ID = os.environ.get("SCHOLAR_MODEL_PATH", "HuggingFaceTB/SmolLM2-135M-Instruct")
DEVICE = "cuda" if torch.cuda.is_available() else "mps" if torch.backends.mps.is_available() else "cpu"

tokenizer = None
model = None


class GenerateRequest(BaseModel):
    prompt: str
    system_prompt: str = (
        "You are O Level Scholar LLM trained on Cambridge GCE O Level 5054, 5070, 2210, and 4024."
    )
    max_new_tokens: int = 256
    temperature: float = 0.35


@app.on_event("startup")
def load_weights() -> None:
    global tokenizer, model
    tokenizer = AutoTokenizer.from_pretrained(MODEL_ID)
    if tokenizer.pad_token is None:
        tokenizer.pad_token = tokenizer.eos_token
    dtype = torch.float16 if DEVICE == "cuda" else torch.float32
    model = AutoModelForCausalLM.from_pretrained(MODEL_ID, torch_dtype=dtype).to(DEVICE)
    model.eval()


@app.get("/health")
def health():
    return {"ok": True, "model": MODEL_ID, "device": DEVICE}


@app.post("/generate")
def generate(req: GenerateRequest):
    assert tokenizer is not None and model is not None
    messages = [
        {"role": "system", "content": req.system_prompt},
        {"role": "user", "content": req.prompt},
    ]
    if hasattr(tokenizer, "apply_chat_template") and tokenizer.chat_template:
        prompt_text = tokenizer.apply_chat_template(
            messages,
            tokenize=False,
            add_generation_prompt=True,
        )
    else:
        prompt_text = f"<|system|>\n{req.system_prompt}\n<|user|>\n{req.prompt}\n<|assistant|>\n"

    inputs = tokenizer(prompt_text, return_tensors="pt").to(DEVICE)
    with torch.no_grad():
        outputs = model.generate(
            **inputs,
            max_new_tokens=min(max(32, req.max_new_tokens), 512),
            temperature=max(0.05, req.temperature),
            do_sample=True,
            top_p=0.9,
            pad_token_id=tokenizer.eos_token_id,
        )
    new_tokens = outputs[0][inputs["input_ids"].shape[1] :]
    reply = tokenizer.decode(new_tokens, skip_special_tokens=True).strip()
    return {"text": reply, "model": MODEL_ID, "device": DEVICE}


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--model", default=MODEL_ID)
    parser.add_argument("--port", type=int, default=8008)
    args = parser.parse_args()
    MODEL_ID = args.model
    uvicorn.run(app, host="0.0.0.0", port=args.port)

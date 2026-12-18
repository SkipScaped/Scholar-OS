#!/usr/bin/env python3
"""
Fine-tune a lightweight Hugging Face LLM (SmolLM2-135M / SmolLM2-360M / Qwen2.5-0.5B)
on Cambridge GCE O Level STEM training data using PyTorch + PEFT LoRA.

Designed for Google Colab T4 GPU or local CUDA/MPS/CPU workstation.
Optional ONNX export produces weights runnable inside Scholar OS Web/Browser via Transformers.js!
"""
from __future__ import annotations

import argparse
import json
import pathlib
import torch
from datasets import Dataset
from peft import LoraConfig, TaskType, get_peft_model
from transformers import (
    AutoModelForCausalLM,
    AutoTokenizer,
    DataCollatorForSeq2Seq,
    Trainer,
    TrainingArguments,
)


def load_jsonl_dataset(path: pathlib.Path) -> list[dict]:
    rows: list[dict] = []
    with path.open("r", encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if not line:
                continue
            rows.append(json.loads(line))
    if not rows:
        raise ValueError(f"No training records found in {path}")
    return rows


def format_and_tokenize(rows: list[dict], tokenizer, max_len: int) -> Dataset:
    tokenized_samples = []
    for row in rows:
        messages = row["messages"]
        if hasattr(tokenizer, "apply_chat_template") and tokenizer.chat_template:
            text = tokenizer.apply_chat_template(
                messages,
                tokenize=False,
                add_generation_prompt=False,
            )
        else:
            text = "\n".join(f"<|{m['role']}|>\n{m['content']}" for m in messages) + tokenizer.eos_token

        encoded = tokenizer(
            text,
            truncation=True,
            max_length=max_len,
            padding=False,
        )
        encoded["labels"] = list(encoded["input_ids"])
        tokenized_samples.append(encoded)
    return Dataset.from_list(tokenized_samples)


def main() -> None:
    parser = argparse.ArgumentParser(description="Train O Level Scholar LLM with PyTorch & LoRA")
    parser.add_argument("--base_model", default="HuggingFaceTB/SmolLM2-135M-Instruct")
    parser.add_argument("--dataset", default="ml/dataset/o_level_train.jsonl")
    parser.add_argument("--output_dir", default="ml/checkpoints/scholar-smollm2-lora")
    parser.add_argument("--merged_dir", default="ml/checkpoints/scholar-smollm2-merged")
    parser.add_argument("--epochs", type=int, default=4)
    parser.add_argument("--batch_size", type=int, default=4)
    parser.add_argument("--lr", type=float, default=2e-4)
    parser.add_argument("--max_len", type=int, default=512)
    args = parser.parse_args()

    device = "cuda" if torch.cuda.is_available() else "mps" if torch.backends.mps.is_available() else "cpu"
    print(f"[Scholar LLM Trainer] Device: {device} | Base Model: {args.base_model}")

    tokenizer = AutoTokenizer.from_pretrained(args.base_model)
    if tokenizer.pad_token is None:
        tokenizer.pad_token = tokenizer.eos_token

    dtype = torch.float16 if device == "cuda" else torch.float32
    model = AutoModelForCausalLM.from_pretrained(
        args.base_model,
        torch_dtype=dtype,
    )

    lora_cfg = LoraConfig(
        task_type=TaskType.CAUSAL_LM,
        r=16,
        lora_alpha=32,
        lora_dropout=0.05,
        target_modules=["q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"],
    )
    model = get_peft_model(model, lora_cfg)
    model.print_trainable_parameters()

    rows = load_jsonl_dataset(pathlib.Path(args.dataset))
    train_ds = format_and_tokenize(rows, tokenizer, args.max_len)

    training_args = TrainingArguments(
        output_dir=args.output_dir,
        num_train_epochs=args.epochs,
        per_device_train_batch_size=args.batch_size,
        gradient_accumulation_steps=2,
        learning_rate=args.lr,
        warmup_ratio=0.08,
        logging_steps=5,
        save_strategy="epoch",
        fp16=(device == "cuda"),
        report_to="none",
        remove_unused_columns=False,
    )

    trainer = Trainer(
        model=model,
        args=training_args,
        train_dataset=train_ds,
        data_collator=DataCollatorForSeq2Seq(tokenizer=tokenizer, padding=True),
    )

    trainer.train()

    # Save LoRA adapter & merged standalone Hugging Face weights
    model.save_pretrained(args.output_dir)
    tokenizer.save_pretrained(args.output_dir)

    merged = model.merge_and_unload()
    pathlib.Path(args.merged_dir).mkdir(parents=True, exist_ok=True)
    merged.save_pretrained(args.merged_dir)
    tokenizer.save_pretrained(args.merged_dir)
    print(f"[Scholar LLM Trainer] Saved merged PyTorch/HF model to {args.merged_dir}")


if __name__ == "__main__":
    main()

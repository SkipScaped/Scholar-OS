#!/usr/bin/env python3
"""
Build Cambridge GCE O Level (5054, 5070, 2210, 4024) ChatML JSONL dataset
for fine-tuning a lightweight Hugging Face LLM with PyTorch + PEFT LoRA.
Run: python3 ml/build_dataset.py
"""
from __future__ import annotations

import json
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
SEED_PATH = ROOT / "src" / "data" / "scholarSeed.ts"
OUT_DIR = pathlib.Path(__file__).resolve().parent / "dataset"
OUT_FILE = OUT_DIR / "o_level_train.jsonl"

SYSTEM_PROMPT = (
    "You are O Level Scholar LLM, a precise Cambridge GCE O Level tutor for "
    "Physics (5054), Chemistry (5070), Computer Science (2210), and Mathematics (4024). "
    "Always emphasize mark-scheme keywords, SI units, and common examiner traps."
)


def make_example(user: str, assistant: str, source: str) -> dict:
    return {
        "source": source,
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": user.strip()},
            {"role": "assistant", "content": assistant.strip()},
        ],
    }


def extract_ts_blocks(ts_text: str, marker: str) -> list[dict]:
    records: list[dict] = []
    if marker == "FORMULA_BANK":
        pattern = re.compile(
            r"\{\s*subject:\s*'([^']+)',\s*topic:\s*'([^']+)',\s*name:\s*'([^']+)',\s*"
            r"formula:\s*'([^']+)',\s*units:\s*'([^']+)',\s*trap:\s*'([^']+)'\s*\}"
        )
        for m in pattern.finditer(ts_text):
            subj, topic, name, formula, units, trap = m.groups()
            records.append(
                make_example(
                    f"Give the O Level {subj} ({topic}) formula, units, and examiner trap for {name}.",
                    f"Formula: {formula}\nUnits: {units}\nExaminer Trap: {trap}",
                    "formula_bank",
                )
            )
    elif marker == "CHEM_ION_GAS_TESTS":
        pattern = re.compile(
            r"\{\s*type:\s*'([^']+)',\s*target:\s*'([^']+)',\s*reagent:\s*'([^']+)',\s*observation:\s*'([^']+)'\s*\}"
        )
        for m in pattern.finditer(ts_text):
            kind, target, reagent, obs = m.groups()
            records.append(
                make_example(
                    f"How do you test for {target} ({kind}) in Cambridge O Level Chemistry 5070?",
                    f"Reagent / Method: {reagent}\nPositive Observation: {obs}",
                    "ion_gas_test",
                )
            )
    elif marker == "COMMAND_WORDS":
        pattern = re.compile(
            r"\{\s*word:\s*'([^']+)',\s*marks:\s*'([^']+)',\s*meaning:\s*'([^']+)'\s*\}"
        )
        for m in pattern.finditer(ts_text):
            word, marks, meaning = m.groups()
            records.append(
                make_example(
                    f"What does the Cambridge O Level command word '{word}' require?",
                    f"Typical Tariff: {marks}\nMark-Scheme Expectation: {meaning}",
                    "command_word",
                )
            )
    elif marker == "STEM_SHORTS":
        pattern = re.compile(
            r"title:\s*'([^']+)',[\s\S]*?conceptSummary:\s*'([^']+)',[\s\S]*?"
            r"equation:\s*'([^']+)',[\s\S]*?quickQuestion:\s*'([^']+)',[\s\S]*?quickAnswer:\s*'([^']+)'"
        )
        for m in pattern.finditer(ts_text):
            title, summary, eq, q, a = m.groups()
            records.append(
                make_example(
                    f"Explain '{title}' concisely and answer: {q}",
                    f"Core Rule ({eq}): {summary}\nQuick Answer: {a}",
                    "stem_short",
                )
            )
    return records


def extract_syllabus_and_papers(ts_text: str) -> list[dict]:
    records: list[dict] = []
    syl_pattern = re.compile(
        r"subject:\s*'([^']+)',\s*code:\s*'([^']+)',\s*title:\s*'([^']+)',\s*"
        r"paperFocus:\s*'([^']+)',\s*subtopics:\s*\[([\s\S]*?)\],"
    )
    for m in syl_pattern.finditer(ts_text):
        subj, code, title, paper_focus, sub_raw = m.groups()
        bullets = re.findall(r"'([^']+)'", sub_raw)
        if not bullets:
            continue
        records.append(
            make_example(
                f"Outline the Cambridge GCE O Level {subj} syllabus section {code}: {title}.",
                f"Section {code} ({paper_focus}) key objectives:\n"
                + "\n".join(f"- {b}" for b in bullets),
                "syllabus",
            )
        )

    pp_pattern = re.compile(
        r"subject:\s*'([^']+)' as SubjectCode,\s*code:\s*'([^']+)',\s*topic:\s*'([^']+)',\s*"
        r"keywords:\s*\[([^\]]+)\],\s*examinerTip:\s*'([^']+)'"
    )
    for m in pp_pattern.finditer(ts_text):
        subj, code, topic, kw_raw, tip = m.groups()
        kws = re.findall(r"'([^']+)'", kw_raw)
        records.append(
            make_example(
                f"What mark-scheme keywords score full marks on {subj} {code} ({topic})?",
                f"Required Mark-Scheme Keywords: {', '.join(kws)}\nExaminer Tip: {tip}",
                "past_paper",
            )
        )
    return records


def supplemental_curated_pairs() -> list[dict]:
    return [
        make_example(
            "Explain Lenz's Law for Cambridge O Level Physics 5054.",
            "Lenz's Law states that the direction of an induced e.m.f. opposes the change in magnetic flux causing it (conservation of energy). If a north pole approaches a coil, the coil face develops a north pole to repel it.",
            "curated_5054",
        ),
        make_example(
            "State the compromise conditions and balanced equation for the Haber Process (Chemistry 5070).",
            "Equation: N2(g) + 3H2(g) <=> 2NH3(g) (exothermic, delta H = -92 kJ/mol).\nConditions: 450 C, 200 atm, finely divided iron catalyst.\nRationale: 450 C balances reaction rate vs yield; 200 atm shifts equilibrium to the side with fewer gas moles safely.",
            "curated_5070",
        ),
        make_example(
            "Why must 'Not found' be printed outside the loop in a CS 2210 linear search?",
            "Checking inside the loop prints 'Not found' on every non-matching element. Instead, initialize Found <- FALSE before the loop, set Found <- TRUE when Target matches Array[i], and check IF Found = FALSE after the loop finishes.",
            "curated_2210",
        ),
        make_example(
            "How do you handle exact trig values for Mathematics 4024 Paper 1 Non-Calculator?",
            "Memorize special triangles (30-60-90 with sides 1, sqrt(3), 2 and 45-45-90 with sides 1, 1, sqrt(2)). So sin(30)=1/2, cos(30)=sqrt(3)/2, sin(45)=1/sqrt(2), tan(60)=sqrt(3).",
            "curated_4024",
        ),
        make_example(
            "Write a study-maxing block schedule balancing Physics 5054, Math 4024, and a daily hobby.",
            "1) 08:30-09:20 Active Recall: Blurting Physics 5054 electromagnetic induction + red-pen mark-scheme check.\n2) 09:35-10:35 Past-Paper Sprint: 4024 Paper 1 non-calculator vectors & surds (timed 1 mark/min).\n3) 17:00-18:00 Protected Hobby Recovery (sport/music/sketching) so focus stays sustainable.",
            "curated_study_max",
        ),
    ]


def main() -> None:
    if not SEED_PATH.exists():
        raise FileNotFoundError(f"Seed file not found: {SEED_PATH}")
    ts_text = SEED_PATH.read_text(encoding="utf-8")

    all_records: list[dict] = []
    for marker in ("FORMULA_BANK", "CHEM_ION_GAS_TESTS", "COMMAND_WORDS", "STEM_SHORTS"):
        all_records.extend(extract_ts_blocks(ts_text, marker))
    all_records.extend(extract_syllabus_and_papers(ts_text))
    all_records.extend(supplemental_curated_pairs())

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    with OUT_FILE.open("w", encoding="utf-8") as fh:
        for rec in all_records:
            fh.write(json.dumps(rec, ensure_ascii=False) + "\n")

    print(f"Generated {len(all_records)} training examples at {OUT_FILE}")


if __name__ == "__main__":
    main()

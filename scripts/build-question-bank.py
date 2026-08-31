#!/usr/bin/env python3
"""Build the app-ready question bank and source-image assets.

The input JSON files are the validated extraction intermediates under
``tmp/extracted``. The generated app data deliberately keeps only source file
names and page/card coordinates; absolute paths remain build-time details.
"""

from __future__ import annotations

import argparse
import json
import logging
import re
import unicodedata
from collections import defaultdict
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Any, Iterable

import pdfplumber
import pypdfium2 as pdfium
from PIL import Image


logging.getLogger("pdfminer").setLevel(logging.ERROR)


PROJECT_ROOT = Path(__file__).resolve().parents[1]
WORKSPACE_ROOT = PROJECT_ROOT.parent
DEFAULT_PAST = WORKSPACE_ROOT / "tmp/extracted/past-exams.json"
DEFAULT_COURSE = WORKSPACE_ROOT / "tmp/extracted/course-bank.json"
OUTPUT_JSON = PROJECT_ROOT / "content/question-bank.json"
REPORT_JSON = PROJECT_ROOT / "content/question-bank-report.json"
ASSET_ROOT = PROJECT_ROOT / "public/question-bank-assets"

SUBJECT_NAMES = {
    1: "빅데이터 분석 기획",
    2: "빅데이터 탐색",
    3: "빅데이터 모델링",
    4: "빅데이터 결과 해석",
}

GENERIC_AMBIGUITIES = {
    "Source subject/local question label was not parsed; stable ordinal ID is authoritative.",
}

MANUAL_OVERRIDES: dict[str, dict[str, Any]] = {
    "round-06-q-022": {
        "choices": [
            "결측치를 다른 값으로 대체한다.",
            "전문가의 의견에 따라 필요한 경우 이상치를 제거한다.",
            "노이즈를 교정한다.",
            "데이터를 이해하기 쉽게 변환한다.",
        ]
    },
    "round-06-q-052": {
        "choices": ["가", "가, 나", "가, 다", "가, 나, 다"],
    },
    "round-12-q-025": {
        "stem": "확률변수 X가 1, 2, 3, 4, 5, 6을 각각 1/6의 확률로 가질 때, 분산 Var(X)으로 알맞은 것은?",
        "choices": ["5/2", "35/12", "7/2", "35/6"],
    },
    "round-12-q-037": {
        "stem": "두 개의 표준화된 변수 A와 B의 상관계수(r)가 -0.1일 때, 데이터의 변동을 가장 잘 설명하는 제1주성분(PC1)의 식으로 가장 적절한 것은? (단, 주성분의 고유벡터 길이는 1로 정규화한다.)",
        "choices": [
            "(1/√2)A + (1/√2)B",
            "(1/√2)A - (1/√2)B",
            "A",
            "B",
        ],
    },
    "course-s2-q-080": {
        "choices": [
            "결측치를 다른 값으로 대체한다.",
            "전문가의 의견에 따라 필요한 경우 이상값을 제거한다.",
            "노이즈를 교정한다.",
            "데이터를 이해하기 쉽게 변환한다.",
        ]
    },
    "course-s3-q-068": {
        "choices": ["가", "가, 나", "가, 다", "가, 나, 다"],
    },
}

PROBLEM_PAGE_OVERRIDES = {
    # The wording in the question-only Google Forms export differs enough from
    # the solution export that normalized prefix matching cannot resolve it.
    "round-02-q-039": 7,
    "round-04-q-075": 16,
    "round-08-q-030": 5,
}


@dataclass(frozen=True)
class CropJob:
    key: str
    pdf_path: Path
    page: int
    bbox: tuple[float, float, float, float]
    output_path: Path
    public_src: str
    alt: str
    scale: float


def nfc(value: str) -> str:
    return unicodedata.normalize("NFC", value)


def clean_inline(value: str | None) -> str:
    text = nfc(value or "").replace("\u000b", " ").replace("\u00a0", " ")
    text = re.sub(r"\b1\s*/\s*1\b", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def clean_stem(value: str, *, kind: str) -> str:
    text = clean_inline(value)
    if kind == "past":
        # Restored Google Forms exports prefix many stems with source labels.
        while True:
            match = re.match(r"^[*+\-\s]*\[([^\]]+)\]\s*", text)
            if not match:
                break
            label = match.group(1)
            if not (
                "빅분기" in label
                or "과목" in label
                or re.fullmatch(r"S[1-4](?:-\d+)?", label)
                or re.fullmatch(r"\d+\s*-\s*\d+\s*-\s*\w+", label)
            ):
                break
            text = text[match.end() :].strip()
        text = re.sub(r"^(?:10\s*-\s*[1-4]\s*-\s*\d+)\s*\.?\s*", "", text)
    return clean_inline(text)


def clean_explanation(value: str | None) -> str:
    text = nfc(value or "").replace("\u000b", " ").replace("\u00a0", " ")
    text = re.sub(r"\b1\s*/\s*1\b", " ", text)
    if "의견 보내기" in text:
        text = text.split("의견 보내기", 1)[1]
    lines = [re.sub(r"\s+", " ", line).strip() for line in text.splitlines()]
    lines = [line for line in lines if line and line != "https://www.eduatoz.kr"]
    return "\n".join(lines).strip()


def normalize_duplicate_key(value: str) -> str:
    return re.sub(r"[^0-9a-z가-힣]+", "", nfc(value).lower())


def infer_subject(item: dict[str, Any], *, ordinal: int) -> int:
    stored = item.get("subject")
    if stored in (1, 2, 3, 4):
        return int(stored)

    stem = nfc(item.get("stem") or "")
    patterns = (
        r"(?:빅분기[^\]]*?)?([1-4])\s*과목",
        r"\[S([1-4])(?:-|\])",
        r"\b\d{1,2}\s*-\s*([1-4])\s*-\s*\d+",
    )
    for pattern in patterns:
        match = re.search(pattern, stem)
        if match:
            return int(match.group(1))
    return min(4, ((ordinal - 1) // 20) + 1)


def as_bbox(values: Iterable[Any]) -> tuple[float, float, float, float]:
    converted = tuple(float(value) for value in values)
    if len(converted) != 4:
        raise ValueError(f"Expected four bbox values, received {converted!r}")
    x0, top, x1, bottom = converted
    if x1 <= x0 or bottom <= top:
        raise ValueError(f"Invalid bbox {converted!r}")
    return converted


def public_asset_path(output_path: Path) -> str:
    return "/" + output_path.relative_to(PROJECT_ROOT / "public").as_posix()


def source_record(mapping: dict[str, Any], filename: str) -> dict[str, Any]:
    return {
        "filename": nfc(filename),
        "page": mapping.get("page"),
        "cardIndexOnPage": mapping.get("cardIndexOnPage"),
        "bbox": mapping.get("bbox"),
        **(
            {"matchMethod": mapping.get("matchMethod")}
            if mapping.get("matchMethod")
            else {}
        ),
        **(
            {"matchConfidence": mapping.get("matchConfidence")}
            if mapping.get("matchConfidence")
            else {}
        ),
    }


class FeedbackLocator:
    def __init__(self) -> None:
        self._documents: dict[Path, pdfplumber.PDF] = {}
        self._cache: dict[tuple[Path, int, tuple[float, float, float, float]], float | None] = {}
        self._page_words: dict[tuple[Path, int], list[dict[str, Any]]] = {}

    def top(
        self,
        pdf_path: Path,
        page_number: int,
        card_bbox: tuple[float, float, float, float],
    ) -> float | None:
        key = (pdf_path, page_number, card_bbox)
        if key in self._cache:
            return self._cache[key]
        document = self._documents.setdefault(pdf_path, pdfplumber.open(pdf_path))
        page_key = (pdf_path, page_number)
        words = self._page_words.get(page_key)
        if words is None:
            page = document.pages[page_number - 1]
            words = page.extract_words(x_tolerance=2, y_tolerance=3)
            self._page_words[page_key] = words
        x0, top, x1, bottom = card_bbox
        card_words = [
            word
            for word in words
            if float(word["x0"]) >= x0 - 0.5
            and float(word["x1"]) <= x1 + 0.5
            and float(word["top"]) >= top - 0.5
            and float(word["bottom"]) <= bottom + 0.5
        ]
        candidates = [
            float(word["top"])
            for word in card_words
            if "의견" in word.get("text", "")
        ]
        result = min(candidates) if candidates else None
        self._cache[key] = result
        return result

    def close(self) -> None:
        for document in self._documents.values():
            document.close()


def safe_figure_mappings(
    item: dict[str, Any],
    *,
    problem_path: Path,
    solution_path: Path,
    locator: FeedbackLocator,
) -> list[tuple[dict[str, Any], Path]]:
    mappings = item.get("figureMappings") or []
    problem_mappings = [mapping for mapping in mappings if mapping.get("source") == "problem"]
    if problem_mappings:
        chosen = [(mapping, problem_path) for mapping in problem_mappings]
    else:
        solution_mapping = item["sourceMapping"]["solution"]
        card_bbox = as_bbox(solution_mapping["bbox"])
        feedback_top = locator.top(solution_path, int(solution_mapping["page"]), card_bbox)
        chosen = []
        for mapping in mappings:
            if mapping.get("source") != "solution":
                continue
            figure_bbox = as_bbox(mapping["bbox"])
            # Embedded raster figures are safe before the Google Forms feedback
            # divider. When that divider is absent, the card has no extracted
            # feedback and the image is the question/choice content itself.
            if feedback_top is None or figure_bbox[3] <= feedback_top + 2:
                chosen.append((mapping, solution_path))

    unique: list[tuple[dict[str, Any], Path]] = []
    seen: set[tuple[str, int, tuple[float, float, float, float]]] = set()
    for mapping, path in chosen:
        key = (str(path), int(mapping["page"]), as_bbox(mapping["bbox"]))
        if key not in seen:
            seen.add(key)
            unique.append((mapping, path))
    return unique


def render_jobs(jobs: list[CropJob], *, force: bool) -> dict[str, dict[str, Any]]:
    metadata: dict[str, dict[str, Any]] = {}
    pending: dict[tuple[Path, int, float], list[CropJob]] = defaultdict(list)

    for job in jobs:
        job.output_path.parent.mkdir(parents=True, exist_ok=True)
        if job.output_path.exists() and not force:
            with Image.open(job.output_path) as image:
                width, height = image.size
            metadata[job.key] = {
                "src": job.public_src,
                "alt": job.alt,
                "width": width,
                "height": height,
            }
        else:
            pending[(job.pdf_path, job.page, job.scale)].append(job)

    grouped_by_pdf: dict[Path, list[tuple[int, float, list[CropJob]]]] = defaultdict(list)
    for (pdf_path, page, scale), page_jobs in pending.items():
        grouped_by_pdf[pdf_path].append((page, scale, page_jobs))

    completed = 0
    total_pages = sum(len(pages) for pages in grouped_by_pdf.values())
    for pdf_index, (pdf_path, pages) in enumerate(sorted(grouped_by_pdf.items(), key=lambda pair: str(pair[0])), start=1):
        document = pdfium.PdfDocument(str(pdf_path))
        try:
            for page_number, scale, page_jobs in sorted(pages, key=lambda value: (value[0], value[1])):
                page = document[page_number - 1]
                bitmap = page.render(scale=scale)
                rendered = bitmap.to_pil().convert("RGB")
                try:
                    for job in page_jobs:
                        x0, top, x1, bottom = job.bbox
                        crop = rendered.crop(
                            (
                                max(0, round(x0 * scale)),
                                max(0, round(top * scale)),
                                min(rendered.width, round(x1 * scale)),
                                min(rendered.height, round(bottom * scale)),
                            )
                        )
                        crop.save(job.output_path, "WEBP", quality=78, method=4)
                        metadata[job.key] = {
                            "src": job.public_src,
                            "alt": job.alt,
                            "width": crop.width,
                            "height": crop.height,
                        }
                finally:
                    rendered.close()
                completed += 1
                if completed % 50 == 0 or completed == total_pages:
                    print(f"Rendered source pages: {completed}/{total_pages}")
        finally:
            document.close()
        print(f"Finished PDF {pdf_index}/{len(grouped_by_pdf)}: {nfc(pdf_path.name)}")

    return metadata


def prepare_question(
    *,
    item: dict[str, Any],
    collection_id: str,
    collection_kind: str,
    collection_title: str,
    round_number: int | None,
    subject: int,
    problem_path: Path,
    solution_path: Path,
    source_filenames: tuple[str, str],
    locator: FeedbackLocator,
    jobs: list[CropJob],
) -> dict[str, Any]:
    question_id = item["id"]
    ordinal = int(item["ordinal"])
    stem = clean_stem(item["stem"], kind=collection_kind)
    choices = [clean_inline(option) for option in item["options"]]
    override = MANUAL_OVERRIDES.get(question_id, {})
    stem = override.get("stem", stem)
    choices = override.get("choices", choices)

    visual_choice = any(not choice for choice in choices)
    if visual_choice:
        choices = [
            choice or f"문제 이미지에 표시된 {label}번 보기"
            for choice, label in zip(choices, ("①", "②", "③", "④"))
        ]

    explanation = clean_explanation(item.get("explanation"))
    explanation_fallback = not explanation
    if explanation_fallback:
        explanation = "텍스트로 추출된 해설이 없습니다. 아래 원문 해설 카드를 확인해 주세요."

    solution_mapping = item["sourceMapping"]["solution"]
    solution_output = ASSET_ROOT / "solutions" / f"{question_id}.webp"
    solution_key = f"solution:{question_id}"
    jobs.append(
        CropJob(
            key=solution_key,
            pdf_path=solution_path,
            page=int(solution_mapping["page"]),
            bbox=as_bbox(solution_mapping["bbox"]),
            output_path=solution_output,
            public_src=public_asset_path(solution_output),
            alt=f"{collection_title} {ordinal}번 원문 정답 및 해설",
            scale=1.55,
        )
    )

    question_asset_keys: list[str] = []
    safe_figures = safe_figure_mappings(
        item,
        problem_path=problem_path,
        solution_path=solution_path,
        locator=locator,
    )
    for index, (mapping, mapping_path) in enumerate(safe_figures, start=1):
        output = ASSET_ROOT / "questions" / f"{question_id}-{index}.webp"
        key = f"question:{question_id}:{index}"
        question_asset_keys.append(key)
        jobs.append(
            CropJob(
                key=key,
                pdf_path=mapping_path,
                page=int(mapping["page"]),
                bbox=as_bbox(mapping["bbox"]),
                output_path=output,
                public_src=public_asset_path(output),
                alt=f"{collection_title} {ordinal}번 문제 자료 {index}",
                scale=2.0,
            )
        )

    source_problem, source_solution = source_filenames
    problem_mapping = dict(item["sourceMapping"]["problem"])
    if question_id in PROBLEM_PAGE_OVERRIDES:
        problem_mapping.update(
            {
                "page": PROBLEM_PAGE_OVERRIDES[question_id],
                "matchMethod": "manual-stem-review",
                "matchConfidence": "high",
            }
        )
    ambiguities = [
        ambiguity
        for ambiguity in (item.get("ambiguities") or [])
        if ambiguity not in GENERIC_AMBIGUITIES
    ]
    if visual_choice:
        ambiguities.append("Choice text is embedded in a question image.")
    if explanation_fallback:
        ambiguities.append("Explanation is available only in the source solution card.")

    return {
        "id": question_id,
        "collectionId": collection_id,
        "kind": collection_kind,
        "round": round_number,
        "subject": subject,
        "subjectName": SUBJECT_NAMES[subject],
        "ordinal": ordinal,
        "stem": stem,
        "choices": choices,
        "correctChoice": int(item["correctOptionIndex"]),
        "explanation": explanation,
        "assets": [],
        "solutionAsset": None,
        "source": {
            "problem": source_record(problem_mapping, source_problem),
            "solution": source_record(solution_mapping, source_solution),
            "answerEvidence": item.get("answerEvidence"),
        },
        "quality": {
            "visualChoice": visual_choice,
            "explanationFallback": explanation_fallback,
            "needsReview": bool(ambiguities),
            "notes": ambiguities,
        },
        "_assetKeys": question_asset_keys,
        "_solutionAssetKey": solution_key,
    }


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser()
    parser.add_argument("--past", type=Path, default=DEFAULT_PAST)
    parser.add_argument("--course", type=Path, default=DEFAULT_COURSE)
    parser.add_argument("--force-assets", action="store_true")
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    past = json.loads(args.past.read_text(encoding="utf-8"))
    course = json.loads(args.course.read_text(encoding="utf-8"))
    collections: list[dict[str, Any]] = []
    questions: list[dict[str, Any]] = []
    jobs: list[CropJob] = []
    locator = FeedbackLocator()

    try:
        for round_data in past["rounds"]:
            round_number = int(round_data["round"])
            collection_id = f"past-round-{round_number:02d}"
            count = len(round_data["items"])
            exact_exam = round_number in (11, 12) and count == 80
            mock_eligible = count >= 80
            collections.append(
                {
                    "id": collection_id,
                    "kind": "past",
                    "title": f"제{round_number}회 기출복원",
                    "description": "실전 80문항" if exact_exam else "복원·보충 문항 포함",
                    "questionCount": count,
                    "round": round_number,
                    "subject": None,
                    "mockEligible": mock_eligible,
                }
            )
            problem_path = Path(round_data["source"]["problemPdf"])
            solution_path = Path(round_data["source"]["solutionPdf"])
            filenames = (
                round_data["source"].get("problemFilenameNFC") or problem_path.name,
                round_data["source"].get("solutionFilenameNFC") or solution_path.name,
            )
            for item in round_data["items"]:
                questions.append(
                    prepare_question(
                        item=item,
                        collection_id=collection_id,
                        collection_kind="past",
                        collection_title=f"제{round_number}회 기출복원",
                        round_number=round_number,
                        subject=infer_subject(item, ordinal=int(item["ordinal"])),
                        problem_path=problem_path,
                        solution_path=solution_path,
                        source_filenames=filenames,
                        locator=locator,
                        jobs=jobs,
                    )
                )

        for subject_data in course["subjects"]:
            subject = int(subject_data["subject"])
            collection_id = f"course-subject-{subject}"
            count = len(subject_data["items"])
            collections.append(
                {
                    "id": collection_id,
                    "kind": "course",
                    "title": f"{subject}과목 문제은행",
                    "description": SUBJECT_NAMES[subject],
                    "questionCount": count,
                    "round": None,
                    "subject": subject,
                    "mockEligible": False,
                }
            )
            problem_path = Path(subject_data["source"]["problemPdf"])
            solution_path = Path(subject_data["source"]["solutionPdf"])
            filenames = (
                subject_data["source"].get("problemFilenameNFC") or problem_path.name,
                subject_data["source"].get("solutionFilenameNFC") or solution_path.name,
            )
            for item in subject_data["items"]:
                questions.append(
                    prepare_question(
                        item=item,
                        collection_id=collection_id,
                        collection_kind="course",
                        collection_title=f"{subject}과목 문제은행",
                        round_number=None,
                        subject=subject,
                        problem_path=problem_path,
                        solution_path=solution_path,
                        source_filenames=filenames,
                        locator=locator,
                        jobs=jobs,
                    )
                )
    finally:
        locator.close()

    ids = [question["id"] for question in questions]
    if len(ids) != len(set(ids)):
        raise RuntimeError("Question IDs are not unique.")
    if any(not question["stem"] for question in questions):
        raise RuntimeError("One or more questions have an empty stem.")
    if any(len(question["choices"]) != 4 or any(not choice for choice in question["choices"]) for question in questions):
        raise RuntimeError("One or more questions do not have four non-empty choices.")
    if any(question["correctChoice"] not in (1, 2, 3, 4) for question in questions):
        raise RuntimeError("One or more correct answers are outside 1..4.")
    if any(not question["source"]["solution"]["page"] or not question["source"]["solution"]["bbox"] for question in questions):
        raise RuntimeError("One or more questions lack an exact solution-card mapping.")
    if any(not question["source"]["problem"]["page"] for question in questions):
        raise RuntimeError("One or more questions lack a problem-page mapping.")

    print(f"Rendering {len(jobs)} assets for {len(questions)} questions...")
    asset_metadata = render_jobs(jobs, force=args.force_assets)
    for question in questions:
        question["assets"] = [asset_metadata[key] for key in question.pop("_assetKeys")]
        question["solutionAsset"] = asset_metadata[question.pop("_solutionAssetKey")]

    duplicate_index: dict[str, list[str]] = defaultdict(list)
    for question in questions:
        duplicate_index[normalize_duplicate_key(question["stem"])].append(question["id"])
    duplicate_groups = [ids for ids in duplicate_index.values() if len(ids) > 1]

    total_past = sum(collection["questionCount"] for collection in collections if collection["kind"] == "past")
    total_course = sum(collection["questionCount"] for collection in collections if collection["kind"] == "course")
    generated_at = datetime.now().astimezone().isoformat(timespec="seconds")
    payload = {
        "schemaVersion": 2,
        "version": "full-bank-2026-08-31",
        "generatedAt": generated_at,
        "totals": {
            "questions": len(questions),
            "past": total_past,
            "course": total_course,
            "collections": len(collections),
        },
        "collections": collections,
        "questions": questions,
    }
    report = {
        "schemaVersion": 1,
        "generatedAt": generated_at,
        "inputs": {
            "past": str(args.past.relative_to(WORKSPACE_ROOT)),
            "course": str(args.course.relative_to(WORKSPACE_ROOT)),
        },
        "counts": payload["totals"],
        "collectionCounts": {
            collection["id"]: collection["questionCount"] for collection in collections
        },
        "validation": {
            "status": "passed",
            "uniqueIds": len(ids) == len(set(ids)),
            "allStemsPresent": all(bool(question["stem"]) for question in questions),
            "allQuestionsHaveFourChoices": all(
                len(question["choices"]) == 4 and all(question["choices"])
                for question in questions
            ),
            "allAnswersInRange1To4": all(
                question["correctChoice"] in (1, 2, 3, 4) for question in questions
            ),
            "allAnswersLinkedToExactSolutionCards": all(
                bool(question["source"]["solution"]["page"])
                and bool(question["source"]["solution"]["bbox"])
                for question in questions
            ),
            "allProblemPagesMapped": all(
                bool(question["source"]["problem"]["page"])
                for question in questions
            ),
            "allSolutionAssetsPresent": all(
                (PROJECT_ROOT / "public" / question["solutionAsset"]["src"].lstrip("/")).exists()
                for question in questions
            ),
        },
        "quality": {
            "questionAssetCount": sum(len(question["assets"]) for question in questions),
            "questionsWithAssets": sum(bool(question["assets"]) for question in questions),
            "visualChoiceQuestions": [
                question["id"] for question in questions if question["quality"]["visualChoice"]
            ],
            "sourceCardOnlyExplanations": [
                question["id"]
                for question in questions
                if question["quality"]["explanationFallback"]
            ],
            "duplicateNormalizedStemGroupCount": len(duplicate_groups),
            "duplicateNormalizedStemGroups": duplicate_groups,
        },
    }

    OUTPUT_JSON.write_text(
        json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n",
        encoding="utf-8",
    )
    REPORT_JSON.write_text(
        json.dumps(report, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(
        json.dumps(
            {
                "output": str(OUTPUT_JSON),
                "report": str(REPORT_JSON),
                "questions": len(questions),
                "past": total_past,
                "course": total_course,
                "assets": len(jobs),
                "duplicateStemGroups": len(duplicate_groups),
            },
            ensure_ascii=False,
            indent=2,
        )
    )


if __name__ == "__main__":
    main()

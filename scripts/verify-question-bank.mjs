import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const projectRoot = resolve(import.meta.dirname, "..");
const bankPath = resolve(projectRoot, "content/question-bank.json");
const reportPath = resolve(projectRoot, "content/question-bank-report.json");
const bankText = readFileSync(bankPath, "utf8");
const bank = JSON.parse(bankText);
const report = JSON.parse(readFileSync(reportPath, "utf8"));

assert.equal(bank.totals.questions, 1691);
assert.equal(bank.totals.past, 923);
assert.equal(bank.totals.course, 768);
assert.equal(bank.collections.length, 15);
assert.equal(bank.questions.length, bank.totals.questions);
assert.equal(report.validation.status, "passed");
assert.ok(!bankText.includes("/Users/"), "앱 데이터에 절대 경로가 들어가면 안 됩니다.");

const ids = new Set();
const countByCollection = new Map();

for (const question of bank.questions) {
  assert.ok(!ids.has(question.id), `중복 문제 ID: ${question.id}`);
  ids.add(question.id);
  assert.ok(question.stem.trim(), `빈 문제: ${question.id}`);
  assert.equal(question.choices.length, 4, `보기 개수 오류: ${question.id}`);
  assert.ok(question.choices.every((choice) => choice.trim()), `빈 보기: ${question.id}`);
  assert.ok([1, 2, 3, 4].includes(question.correctChoice), `정답 범위 오류: ${question.id}`);
  assert.ok(question.explanation.trim(), `빈 해설: ${question.id}`);
  assert.ok(question.source.solution.page, `해설 페이지 누락: ${question.id}`);
  assert.equal(question.source.solution.bbox.length, 4, `해설 영역 누락: ${question.id}`);
  assert.ok(question.source.problem.page, `문제 페이지 누락: ${question.id}`);
  assert.ok(question.solutionAsset.src.startsWith("/question-bank-assets/solutions/"));
  assert.ok(
    existsSync(resolve(projectRoot, "public", question.solutionAsset.src.slice(1))),
    `해설 이미지 누락: ${question.id}`,
  );

  for (const asset of question.assets) {
    assert.ok(
      existsSync(resolve(projectRoot, "public", asset.src.slice(1))),
      `문제 이미지 누락: ${question.id}`,
    );
  }

  if (question.quality.visualChoice) {
    assert.ok(question.assets.length > 0, `이미지 보기 문항의 문제 이미지 누락: ${question.id}`);
  }

  countByCollection.set(
    question.collectionId,
    (countByCollection.get(question.collectionId) ?? 0) + 1,
  );
}

for (const collection of bank.collections) {
  assert.equal(
    countByCollection.get(collection.id),
    collection.questionCount,
    `문제 묶음 수량 불일치: ${collection.id}`,
  );
}

const pastCollections = bank.collections.filter(
  (collection) => collection.kind === "past",
);
assert.equal(pastCollections.length, 11, "기출 회차는 제2~12회 11개여야 합니다.");
for (const collection of pastCollections) {
  assert.ok(
    collection.questionCount >= 80,
    `실전 모의고사 문항 부족: ${collection.id}`,
  );
  assert.equal(
    collection.mockEligible,
    true,
    `실전 모의고사 대상 누락: ${collection.id}`,
  );
}

for (const collection of bank.collections.filter(
  (collection) => collection.kind === "course",
)) {
  assert.equal(
    collection.mockEligible,
    false,
    `과목별 문제은행은 실전 회차가 아닙니다: ${collection.id}`,
  );
}

assert.equal(report.validation.uniqueIds, true);
assert.equal(report.validation.allQuestionsHaveFourChoices, true);
assert.equal(report.validation.allAnswersInRange1To4, true);
assert.equal(report.validation.allAnswersLinkedToExactSolutionCards, true);
assert.equal(report.validation.allProblemPagesMapped, true);
assert.equal(report.validation.allSolutionAssetsPresent, true);

console.log(
  `Question bank verified: ${bank.questions.length} questions, ${bank.collections.length} collections.`,
);

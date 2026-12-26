// Shared constants + the "answer" logic of the Developer View (no React here, easy to test).
export const MODEL_KEYS = ["random_forest", "logistic_regression", "decision_tree"];
export const MODEL_LABELS = {
  random_forest: "Random Forest",
  logistic_regression: "Logistic Regression",
  decision_tree: "Decision Tree",
};
export const RISK_LEVELS = ["High", "Medium", "Low"];
export const RISK_COLORS = { High: "#e5484d", Medium: "#f5a524", Low: "#2fb67c" };
export const KMEANS_COLORS = { "High-error group": RISK_COLORS.High, "Medium-error group": RISK_COLORS.Medium, "Low-error group": RISK_COLORS.Low };

const SEVERITY = { High: 3, Medium: 2, Low: 1 };

/** The model with the best F1-score for this stage ("before" | "after"). */
export function bestModel(models, stage) {
  return MODEL_KEYS.filter((k) => models[k]).reduce((best, k) => {
    const f1 = models[k][stage].f1_score;
    return !best || f1 > best.f1 ? { key: k, label: MODEL_LABELS[k], f1 } : best;
  }, null);
}

/** Majority vote of the three models. A tie is broken by the most reliable (highest F1) model. */
export function vote(levelsByModel, models, stage) {
  const counts = { High: 0, Medium: 0, Low: 0 };
  Object.values(levelsByModel).forEach((l) => { counts[l] += 1; });
  const top = Math.max(...Object.values(counts));
  const leaders = RISK_LEVELS.filter((l) => counts[l] === top);
  let level = leaders[0];
  if (leaders.length > 1) {
    const best = bestModel(models, stage);
    level = best && levelsByModel[best.key] && leaders.includes(levelsByModel[best.key])
      ? levelsByModel[best.key]
      : leaders.sort((a, b) => SEVERITY[b] - SEVERITY[a])[0];
  }
  return { level, counts, votes: counts[level], total: Object.keys(levelsByModel).length, unanimous: top === Object.keys(levelsByModel).length };
}

const ADVICE = {
  High: "Needs attention: a mentor should check this student's recent failed runs.",
  Medium: "Keep an eye on this student: errors are frequent but not dominant.",
  Low: "On track: this student mostly runs code successfully.",
};

/** Answer shown under the individual-student chart. */
export function individualAnswer(name, models, stage) {
  const levels = {};
  MODEL_KEYS.forEach((k) => { if (models[k]) levels[k] = models[k][stage].risk_level; });
  const v = vote(levels, models, stage);
  const best = bestModel(models, stage);
  const agreement = v.unanimous
    ? `All ${v.total} models agree.`
    : `${v.votes} of ${v.total} models agree; the others differ (${MODEL_KEYS.filter((k) => levels[k] && levels[k] !== v.level).map((k) => `${MODEL_LABELS[k]}: ${levels[k]}`).join(", ")}).`;
  return {
    level: v.level,
    headline: `${name || "This student"} is ${v.level.toUpperCase()} risk`,
    lines: [
      agreement,
      `Most reliable model ${stage === "after" ? "after tuning" : "before tuning"}: ${best.label} (F1 ${best.f1}%) says ${levels[best.key]}.`,
      ADVICE[v.level],
    ],
  };
}

/** Which models changed their answer for this student after tuning. */
export function changedModels(models) {
  return MODEL_KEYS.filter((k) => models[k] && models[k].before.risk_level !== models[k].after.risk_level)
    .map((k) => ({ key: k, label: MODEL_LABELS[k], from: models[k].before.risk_level, to: models[k].after.risk_level }));
}

/** Answer shown under the overall (all students) chart. */
export function overallAnswer(data, stage) {
  const students = data.students.filter((st) => st.results);
  const tally = { High: 0, Medium: 0, Low: 0 };
  let unanimous = 0;
  students.forEach((st) => {
    const levels = {};
    MODEL_KEYS.forEach((k) => { levels[k] = st.results[k][stage].risk_level; });
    const v = vote(levels, data.models, stage);
    tally[v.level] += 1;
    if (v.unanimous) unanimous += 1;
  });
  const total = students.length;
  const best = bestModel(data.models, stage);
  const pct = (n) => (total ? Math.round((n / total) * 100) : 0);
  const dominant = RISK_LEVELS.reduce((a, l) => (tally[l] > tally[a] ? l : a), "Low");
  return {
    total, tally, unanimous,
    level: total ? dominant : "None",
    headline: total
      ? `${tally.High} High · ${tally.Medium} Medium · ${tally.Low} Low (majority vote of 3 models)`
      : "No student has run any code yet",
    lines: total ? [
      `${pct(tally.High + tally.Medium)}% of students (${tally.High + tally.Medium} of ${total}) are at High or Medium risk. Most common level: ${dominant}.`,
      `All 3 models agree on ${unanimous} of ${total} students (${pct(unanimous)}%).`,
      `Most reliable model ${stage === "after" ? "after tuning" : "before tuning"}: ${best.label} (F1 ${best.f1}%).`,
    ] : ["Students need at least one code run before the models can compare them."],
  };
}

/** How many students got a different label from at least one model after tuning. */
export function studentsChangedByTuning(data) {
  return data.students.filter((st) => st.results && MODEL_KEYS.some((k) => st.results[k].before.risk_level !== st.results[k].after.risk_level)).length;
}

export const fmtDelta = (before, after) => {
  const d = Math.round((after - before) * 100) / 100;
  return { value: d, text: d === 0 ? "no change" : `${d > 0 ? "+" : ""}${d}`, tone: d > 0 ? "up" : d < 0 ? "down" : "flat" };
};

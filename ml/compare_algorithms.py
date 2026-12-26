"""
CodeSense - Algorithm comparison (for the report / viva).
Prints the SAME numbers that the Developer View shows, because both use ml_core.

Run:  python compare_algorithms.py       (from the ml folder)
      python compare_algorithms.py --retune   (force a fresh hyper-parameter search)
"""
import json
import sys

import numpy as np

try:
    from . import ml_core as core
except ImportError:
    import ml_core as core


def main():
    if "--retune" in sys.argv and core.TUNING_PATH.exists():
        core.TUNING_PATH.unlink()
        core.tuning.cache_clear()
        core.benchmark.cache_clear()

    b = core.benchmark()
    t = core.tuning()["models"]
    print("Scores = 5-fold cross-validation on the 1000-row synthetic dataset (AFTER = nested CV, no leakage)\n")
    print(f"{'Model':<22}{'Stage':<9}{'Accuracy':<11}{'Precision':<11}{'Recall':<11}{'F1-score':<11}{'Train ms':<10}")
    print("-" * 85)
    rows = []
    for key in core.MODEL_KEYS:
        for stage in ("before", "after"):
            sc = b["scores"][stage][key]
            print(f"{core.MODEL_LABELS[key]:<22}{stage:<9}{sc['accuracy']:<11}{sc['precision']:<11}{sc['recall']:<11}{sc['f1_score']:<11}{sc['train_time_ms']:<10}")
            rows.append({"model": core.MODEL_LABELS[key], "stage": stage, **sc})
        print(f"{'':<22}best parameters: {t[key]['best_params']}  (searched {t[key]['grid_size']} combinations)")

    out = core.BASE_DIR / "model_comparison.json"
    out.write_text(json.dumps({"note": "5-fold cross-validated, weighted-average metrics on synthetic benchmark data",
                               "results": rows}, indent=2))
    print(f"\nSaved {out.name}")

    info = b["kmeans_info"]
    print(f"\nK-Means (k={info['k']}) - silhouette {info['silhouette']}, inertia {info['inertia']}")
    for c in info["profile"]:
        print(f"  {c['label']:<20} students={c['students']:<4} avg error rate={c['avg_error_rate']}%  avg submissions={c['avg_submissions']}")

    print(f"Dataset saved to {core.save_dataset_csv().name}  (1000 rows, shown in Developer View -> Dataset Used)")

    rf = b["models"]["after"]["random_forest"]
    print("\nTuned Random Forest - which features matter most:")
    for name, imp in sorted(zip(core.FEATURES, rf.feature_importances_), key=lambda x: -x[1]):
        print(f"  {name:<22}{imp:.3f}")

    print("\nConfusion matrices after tuning (rows = actual, cols = predicted); order:", t["random_forest"] and core.tuning()["classes"])
    for key in core.MODEL_KEYS:
        print(f"\n{core.MODEL_LABELS[key]}:")
        print(np.array(t[key]["confusion_after"]))


if __name__ == "__main__":
    main()

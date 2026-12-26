"""Regenerates every data file from the single generator in ml_core.py:

    python export_data.py        (from the ml folder)

  benchmark_dataset.csv          the 1000-row synthetic dataset (also shown in the Developer View)
  tuning_results.json            cached hyper-parameter search for exactly this data
  model_comparison.json          printed comparison table
  ../database/seed_students.csv  the same 1000 students for `npm run setup-db`
                                 (login e-mail, exact error mix, risk predicted by the deployed model)
"""
try:
    from . import ml_core as core
    from . import compare_algorithms
except ImportError:
    import ml_core as core
    import compare_algorithms

if __name__ == "__main__":
    for f in (core.TUNING_PATH, core.MODEL_PATH, core.ENCODER_PATH):   # start from a clean slate
        if f.exists():
            f.unlink()
    compare_algorithms.main()                  # tuning + benchmark_dataset.csv + model_comparison.json
    print("Seed file ->", core.export_seed_csv())

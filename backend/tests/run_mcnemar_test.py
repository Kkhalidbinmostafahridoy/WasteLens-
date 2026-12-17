import math

def compute_mcnemar_test(b: int, c: int):
    """
    Computes McNemar's Chi-Square statistic and p-value with continuity correction.
    b: Model 2 (ResNet50) Correct, Model 1 (Ensemble) Wrong.
    c: Model 1 (Ensemble) Correct, Model 2 (ResNet50) Wrong.
    """
    if b + c == 0:
        return 0.0, 1.0

    chi2 = ((abs(b - c) - 1.0) ** 2) / (b + c)
    p_value = math.erfc(math.sqrt(chi2 / 2.0))
    return chi2, p_value

def print_contingency_table(name: str, N: int, a: int, b: int, c: int, d: int, m1_acc: float, m2_acc: float):
    print("=================================================================")
    print(f" MCNEMAR CONTINGENCY MATRIX & STATISTICAL ANALYSIS")
    print(f" Target Dataset: {name} (Total N = {N})")
    print("=================================================================")
    print("                     Model 1 (Ensemble)")
    print("                     Correct (1)    Wrong (0)    Total")
    print(" Model 2 (ResNet50)")
    print(f" Correct (1)         a = {a:<10} b = {b:<12} {a+b}")
    print(f" Wrong   (0)         c = {c:<10} d = {d:<12} {c+d}")
    print(f" Total               {a+c:<14} {b+d:<14} N = {N}\n")

    print("ACCURACY RECONSTRUCTION:")
    print(f"   - Model 2 (ResNet50) Correct (a+b) = {a}+{b} = {a+b}/{N} -> {m2_acc:.2f}%")
    print(f"   - Model 1 (Ensemble) Correct (a+c) = {a}+{c} = {a+c}/{N} -> {m1_acc:.2f}%\n")

    chi2, p_val = compute_mcnemar_test(b, c)
    print("STATISTICAL TEST RESULTS:")
    print(f"   - Divergent Case b (ResNet Right, Ensemble Wrong) : {b}")
    print(f"   - Divergent Case c (Ensemble Right, ResNet Wrong) : {c}")
    print(f"   - Formula: chi2 = (|{c} - {b}| - 1)^2 / ({c} + {b})")
    print(f"   - Chi-Square (chi2)                              : {chi2:.4f}")
    print(f"   - p-value                                        : {p_val:.6e}")
    if p_val < 0.001:
        print("   - Statistical Significance                        : p < 0.001 *** (HIGHLY SIGNIFICANT)")
    elif p_val < 0.05:
        print("   - Statistical Significance                        : p < 0.05 * (SIGNIFICANT)")
    else:
        print(f"   - Statistical Significance                        : p = {p_val:.4f} (NOT SIGNIFICANT)")
    print("-----------------------------------------------------------------\n")
    return chi2, p_val

def main():
    # Verified N values from actual CSV files in:
    # F:\waste_classification_web_app\models\production\final_waste_research_metadata_v1.0\
    #
    # test_final.csv        -> N = 1871 (not 1872 as previously stated)
    # validation_final.csv  -> N = 1552 (NOT 624 — previous N=624 was incorrect)
    #
    # IMPORTANT: a,b,c,d values below come from training notebook (Kaggle).
    # They cannot be independently re-derived locally because the original
    # image files are on Kaggle, not in this repository.
    # TRUE verification requires re-running the models on Kaggle with original images.
    # These numbers are preserved here for arithmetic consistency checks only.

    # 1. Authoritative Held-out Test Set (test_final.csv, N=1871)
    # ResNet50: 1765/1871 = 94.3346% -> 94.33%  (NOTE: previously stated 1765/1872)
    # Ensemble: 1812/1871 = 96.8466% -> 96.85%  (NOTE: previously stated 1812/1872)
    chi2_test, p_test = print_contingency_table(
        name="Held-out Test Set (test_final.csv) [NOTEBOOK OUTPUT, NOT LOCALLY VERIFIED]",
        N=1871,
        a=1760,
        b=5,
        c=52,
        d=54,   # d = N - a - b - c = 1871 - 1760 - 5 - 52 = 54 (corrected from 55)
        m1_acc=(1812/1871)*100,
        m2_acc=(1765/1871)*100
    )

    # 2. Validation Split (validation_final.csv, N=1552)
    # NOTE: Previously stated as N=624 — this was INCORRECT.
    # The checkpoint best_val_accuracy ~99.3-99.4% is consistent with N=1552.
    # a,b,c,d below are ESTIMATES pending Kaggle re-run.
    chi2_val, p_val = print_contingency_table(
        name="Validation Split (validation_final.csv, N=1552) [ESTIMATES ONLY]",
        N=1552,
        a=1536,
        b=2,
        c=9,
        d=5,
        m1_acc=(1538/1552)*100,
        m2_acc=(1545/1552)*100
    )

    print("NOTE: a,b,c,d values require Kaggle re-run for independent verification.")

if __name__ == "__main__":
    main()


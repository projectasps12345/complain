import os
import sys
import json
import joblib
import pandas as pd
import numpy as np
from typing import Any, Dict, List, cast
from sklearn.model_selection import train_test_split
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import classification_report, confusion_matrix, mean_absolute_error, r2_score
from sklearn.pipeline import Pipeline, FeatureUnion
from sklearn.compose import ColumnTransformer
from sklearn.preprocessing import OneHotEncoder, StandardScaler

if sys.platform == 'win32':
    try:
        reconfigure = getattr(sys.stdout, 'reconfigure', None)
        if callable(reconfigure):
            reconfigure(encoding='utf-8')
    except Exception:
        pass

# Add parent to path for imports
current_dir = os.path.dirname(os.path.abspath(__file__))
sys.path.append(os.path.abspath(os.path.join(current_dir, "../..")))

from src.preprocessing.text_cleaner import clean_text
from src.preprocessing.feature_engineering import (
    build_structured_features,
    calculate_safety_score,
    extract_safety_features,
    check_has_negation
)
from src.prediction.taxonomy_constants import DEPARTMENT_NAME_NORMALIZATION

CURATED_REALWORLD_SAMPLES = [
    # Police & Law Enforcement (natural theft/snatching/assault phrasing + realistic LOW/HIGH/CRITICAL)
    ("Someone snatched my phone near bus stand last evening", "Police & Law Enforcement", "Snatching / Street Robbery", "HIGH", "High", "Market", 25, 2.0),
    ("Pickpocket stole my wallet and mobile inside crowded station area", "Police & Law Enforcement", "Theft / Burglary", "HIGH", "High", "Public Transit", 10, 2.0),
    ("Two miscreants on a bike snatched gold chain near market crossing", "Police & Law Enforcement", "Snatching / Street Robbery", "HIGH", "High", "Market", 15, 1.5),
    ("Parked motorcycle was stolen from outside residential apartment gate", "Police & Law Enforcement", "Vehicle Theft", "HIGH", "High", "Residential", 5, 2.5),
    ("Noise disturbance by drunk group late night outside colony, no immediate danger", "Police & Law Enforcement", "Public Nuisance / Trespass", "LOW", "Low", "Residential", 20, 3.0),
    # Electricity & Power (sparking live wires, snapped lines vs minor outage)
    ("Street light pole is sparking and live electrical wire fell on wet road near school gate", "Electricity & Power", "Open Live Wire / Sparking Hazard", "CRITICAL", "Critical", "School", 250, 0.5),
    ("High voltage overhead power cable snapped and is hanging dangerously over footpath", "Electricity & Power", "Open Live Wire / Sparking Hazard", "CRITICAL", "Critical", "Residential", 150, 0.5),
    ("Electricity transformer sparking loudly near market stall with burning insulation smell", "Electricity & Power", "Transformer Sparking / Failure", "CRITICAL", "Critical", "Market", 300, 0.5),
    ("Low voltage fluctuation in residential block for two days, no sparking or threat", "Electricity & Power", "Voltage Fluctuation", "LOW", "Low", "Residential", 40, 2.0),
    # Street Lighting & Electrical (minor bulb out vs dark corridor)
    ("One streetlight bulb has been out on quiet residential lane, no immediate danger", "Street Lighting & Electrical", "Dark Street & Defective LED Streetlights", "LOW", "Low", "Residential", 15, 2.0),
    ("Single LED streetlamp flickering outside colony park gate, minor visibility issue", "Street Lighting & Electrical", "Dark Street & Defective LED Streetlights", "LOW", "Low", "Residential", 20, 2.0),
    # Environment & Pollution (plastic burning, industrial smoke & emissions)
    ("My neighbour is burning plastic waste next to our apartment building causing suffocating smoke", "Environment & Pollution", "Toxic Smoke / Illegal Waste Burning", "HIGH", "High", "Residential", 80, 1.5),
    ("Industrial smoke and black emissions from nearby factory chimney polluting residential air", "Environment & Pollution", "Industrial Air / Smoke Pollution", "HIGH", "High", "Residential", 250, 2.0),
    ("Factory discharging toxic chemical effluent and foul smoke into canal", "Environment & Pollution", "Chemical Effluent & Water Pollution", "HIGH", "High", "Residential", 200, 2.0),
    # Health & Hospitals (emergency ward doctor absence)
    ("Hospital emergency ward doctor absent for 3 hours while critical patients wait", "Health & Hospitals", "Medical Staff / Doctor Absenteeism", "HIGH", "High", "Hospital", 120, 1.0),
    ("Emergency ward has no on-duty doctor tonight and patients are waiting without care", "Health & Hospitals", "Emergency Ward Shortage & Delay", "CRITICAL", "Critical", "Hospital", 200, 0.5),
    ("Minor waiting queue delay at outpatient registration counter, no immediate threat", "Health & Hospitals", "Hospital Administration Delay", "LOW", "Low", "Hospital", 30, 3.0),
    # Traffic & Road Safety
    ("Car and truck head-on collision on NH12 highway blocking traffic lanes", "Traffic & Road Safety", "Road Traffic Accident / Vehicular Collision", "CRITICAL", "Critical", "Highway", 300, 0.5),
    ("Traffic signal red light faulty at busy junction creating congestion", "Traffic & Road Safety", "Traffic Signal Malfunction", "HIGH", "High", "Highway", 400, 1.0),
    # Solid Waste / Water / Roads LOW vs HIGH calibration
    ("Garbage pickup truck missed our side lane once this morning, no danger or foul smell", "Solid Waste Management", "Missed Door-to-Door Waste Collection", "LOW", "Low", "Residential", 20, 1.5),
    ("Slow tap water trickle in top floor apartments today, minor inconvenience no contamination", "Water Supply", "Low Pressure / Intermittent Supply", "LOW", "Low", "Residential", 25, 2.0),
    ("Small hairline surface crack on side footpath pavement, pedestrians safe no immediate danger", "Roads & Public Works", "Damaged Footpath / Paver Blocks", "LOW", "Low", "Residential", 15, 4.0),
]

def _infer_priority_fields(text: str, category: str):
    t = (text or "").lower()
    feats = extract_safety_features(t)
    has_neg = check_has_negation(t)
    if not has_neg and (
        feats["immediate_danger"] or feats["life_threat"] or feats["fire_detected"] or feats["electrical_hazard"]
        or ("accident" in t and any(h in t for h in ["nh12", "nh34", "highway", "collision", "crash", "overturned"]))
    ):
        return "CRITICAL", "Critical", "Highway" if "highway" in t else "Residential", 200, 1.0
    if feats["violence_detected"] or feats["accident_risk"] or feats["women_safety_risk"] or feats["child_safety_risk"] or feats["major_health_risk"] or feats["cyber_fraud"] or feats["crime_detected"]:
        return "HIGH", "High", "Market" if "market" in t else "Residential", 80, 2.0
    if has_neg or any(w in t for w in ["minor", "missed once", "one streetlight", "small leak", "delay in"]):
        return "LOW", "Low", "Residential", 25, 3.5
    return "MEDIUM", "Medium", "Residential", 50, 2.5

def _to_py_int(value: Any) -> int:
    return int(value)

def _build_text_union(max_word: int = 15000, max_char: int = 15000) -> FeatureUnion:
    transformer_list: Any = [
        ('word', TfidfVectorizer(ngram_range=(1, 2), token_pattern=r'(?u)\b\w+\b', max_features=max_word, sublinear_tf=True)),
        ('char', TfidfVectorizer(analyzer='char_wb', ngram_range=(3, 5), max_features=max_char, sublinear_tf=True)),
    ]
    return FeatureUnion(transformer_list)

def train_all_models():
    data_path = os.path.join(current_dir, "../../data/civic_complaints_dataset.csv")
    v2_path = os.path.join(current_dir, "../../data/training_dataset_v2.csv")
    eval_path = os.path.join(current_dir, "../../data/evaluation_test_set.csv")
    models_dir = os.path.join(current_dir, "../../models")
    os.makedirs(models_dir, exist_ok=True)
    
    if not os.path.exists(data_path):
        print(f"Dataset not found at {data_path}. Running generator first...")
        from data.generate_dataset import generate_complaints
        df = generate_complaints(5000)
        df.to_csv(data_path, index=False, encoding='utf-8')
    df_main = pd.read_csv(data_path, encoding='utf-8')

    # Exclude held-out evaluation texts from training data
    eval_texts = set()
    eval_df = None
    if os.path.exists(eval_path):
        eval_df = pd.read_csv(eval_path, encoding='utf-8')
        eval_texts = set(eval_df['complaint_text'].fillna('').str.strip().str.lower())

    extra_rows: List[Dict[str, Any]] = []
    if os.path.exists(v2_path):
        df_v2 = pd.read_csv(v2_path, encoding='utf-8')
        df_v2 = df_v2[df_v2['split'].fillna('train') == 'train']
        for _, row in df_v2.iterrows():
            txt = str(row.get('complaint_text', '')).strip()
            if not txt or txt.lower() in eval_texts:
                continue
            cat = DEPARTMENT_NAME_NORMALIZATION.get(str(row.get('expected_category', '')), str(row.get('expected_category', '')))
            sub = str(row.get('subcategory', 'General Issue')).strip()
            prio, sev, loc_type, aff, rdays = _infer_priority_fields(txt, cat)
            extra_rows.append({
                'complaint_text': txt,
                'category': cat,
                'subcategory': sub,
                'priority': prio,
                'severity': sev,
                'location_type': loc_type,
                'affected_citizens': aff,
                'duration_days': 2,
                'resolution_days': rdays,
                'ward': 'Ward 1'
            })

    # Repeat curated edge/natural samples mildly (3x) so statistical classifier learns them alongside 18k rows
    for _ in range(3):
        for txt, cat, sub, prio, sev, loc_type, aff, rdays in CURATED_REALWORLD_SAMPLES:
            extra_rows.append({
                'complaint_text': txt,
                'category': cat,
                'subcategory': sub,
                'priority': prio,
                'severity': sev,
                'location_type': loc_type,
                'affected_citizens': aff,
                'duration_days': 2,
                'resolution_days': rdays,
                'ward': 'Ward 4'
            })

    df_extra = pd.DataFrame(extra_rows)
    df = pd.concat([df_main, df_extra], ignore_index=True)
    df['category'] = df['category'].map(lambda c: DEPARTMENT_NAME_NORMALIZATION.get(str(c), str(c)))

    # Normalize column names for backward compatibility
    if 'ward' not in df.columns and 'ward_or_gp' in df.columns:
        df['ward'] = df['ward_or_gp']
    if 'affected_citizens' not in df.columns and 'affected_population' in df.columns:
        df['affected_citizens'] = df['affected_population']
    elif 'affected_citizens' not in df.columns:
        df['affected_citizens'] = 50
    if 'ward' not in df.columns:
        df['ward'] = 'Ward 1'
        
    print(f"Loaded dataset with {len(df)} samples across {df['category'].nunique()} categories.")
    
    # -------------------------------------------------------------
    # DATA PREPROCESSING & CLASS DISTRIBUTION INSPECTION
    # -------------------------------------------------------------
    df['cleaned_text'] = df['complaint_text'].apply(clean_text)
    
    # Extract structured & risk features for Priority Prediction
    struct_features_df = build_structured_features(df)
    for col in struct_features_df.columns:
        df[col] = struct_features_df[col]
        
    print("\n==================================================")
    print("CIVICPULSE AI PRIORITY CLASS DISTRIBUTION:")
    print("==================================================")
    prio_counts = df['priority'].value_counts()
    for p in ["LOW", "MEDIUM", "HIGH", "CRITICAL"]:
        print(f"{p}: {prio_counts.get(p, 0)} samples")
    print("==================================================\n")
    
    metrics: Dict[str, Any] = {
        "dataset_summary": {
            "total_samples": len(df),
            "num_categories": _to_py_int(df['category'].nunique()),
            "num_subcategories": _to_py_int(df['subcategory'].nunique() if 'subcategory' in df.columns else 0),
            "priority_distribution": {p: _to_py_int(prio_counts.get(p, 0)) for p in ["LOW", "MEDIUM", "HIGH", "CRITICAL"]}
        }
    }
    
    # -------------------------------------------------------------
    # 1. MODEL 1: COMPLAINT CATEGORY CLASSIFICATION (30 CLASSES)
    # -------------------------------------------------------------
    print("--- 1. Training 30-Class Category Classification Model ---")
    X_cat = df['cleaned_text']
    y_cat = df['category']
    
    X_train, X_test, y_train, y_test = train_test_split(
        X_cat, y_cat, test_size=0.2, random_state=42, stratify=y_cat
    )
    
    cat_pipeline = Pipeline([
        ('tfidf', _build_text_union(10000, 6000)),
        ('clf', LogisticRegression(C=3.0, max_iter=300, tol=1e-3, random_state=42))
    ])
    
    cat_pipeline.fit(X_train, y_train)
    y_cat_pred = cat_pipeline.predict(X_test)
    y_cat_proba = cat_pipeline.predict_proba(X_test)
    
    cat_report: Dict[str, Any] = cast(
        Dict[str, Any],
        classification_report(y_test, y_cat_pred, output_dict=True, zero_division=0)
    )
    cat_cm = confusion_matrix(y_test, y_cat_pred, labels=cat_pipeline.classes_)
    
    # Calculate top-3 accuracy
    top3_indices = np.argsort(y_cat_proba, axis=1)[:, -3:]
    top3_correct = [
        y_test.iloc[i] in [cat_pipeline.classes_[idx] for idx in top3_indices[i]]
        for i in range(len(y_test))
    ]
    top3_acc = np.mean(top3_correct) * 100.0
    
    print(f"Category Model Accuracy: {cat_report['accuracy'] * 100:.2f}%")
    print(f"Category Model Top-3 Accuracy: {top3_acc:.2f}%")
    print(f"Category Model Macro F1: {cat_report['macro avg']['f1-score'] * 100:.2f}%")
    print(f"Category Model Weighted F1: {cat_report['weighted avg']['f1-score'] * 100:.2f}%")
    
    # Specific inspection pairs
    class_to_idx = {c: i for i, c in enumerate(cat_pipeline.classes_)}
    confusion_pairs = [
        ("Police & Law Enforcement", "Roads & Public Works"),
        ("Police & Law Enforcement", "Traffic & Road Safety"),
        ("Police & Law Enforcement", "Health & Hospitals"),
        ("Cyber Crime", "Consumer Affairs"),
        ("Women & Child Safety", "Police & Law Enforcement"),
        ("Drainage & Sewerage", "Water Supply"),
        ("Street Lighting & Electrical", "Electricity & Power"),
        ("Building & Municipal Engineering", "Roads & Public Works")
    ]
    pairwise_inspection: Dict[str, Any] = {}
    for c1, c2 in confusion_pairs:
        if c1 in class_to_idx and c2 in class_to_idx:
            i1, i2 = class_to_idx[c1], class_to_idx[c2]
            pairwise_inspection[f"{c1} vs {c2}"] = {
                f"{c1} predicted as {c2}": int(cat_cm[i1, i2]),
                f"{c2} predicted as {c1}": int(cat_cm[i2, i1]),
                f"{c1} total test samples": int(cat_cm[i1].sum()),
                f"{c2} total test samples": int(cat_cm[i2].sum()),
            }
    
    per_class_metrics: Dict[str, Any] = {}
    for c in cat_pipeline.classes_:
        if c in cat_report:
            per_class_metrics[c] = {
                "precision": round(cat_report[c]['precision'] * 100, 2),
                "recall": round(cat_report[c]['recall'] * 100, 2),
                "f1_score": round(cat_report[c]['f1-score'] * 100, 2),
                "support": cat_report[c]['support']
            }
    
    joblib.dump(cat_pipeline, os.path.join(models_dir, "category_model.joblib"))
    metrics["category_model"] = {
        "accuracy": round(cat_report['accuracy'] * 100, 2),
        "top3_accuracy": round(top3_acc, 2),
        "macro_precision": round(cat_report['macro avg']['precision'] * 100, 2),
        "macro_recall": round(cat_report['macro avg']['recall'] * 100, 2),
        "macro_f1": round(cat_report['macro avg']['f1-score'] * 100, 2),
        "weighted_f1": round(cat_report['weighted avg']['f1-score'] * 100, 2),
        "classes": list(cat_pipeline.classes_),
        "per_class_metrics": per_class_metrics,
        "pairwise_inspection": pairwise_inspection,
        "confusion_matrix": cat_cm.tolist()
    }
    
    # -------------------------------------------------------------
    # 2. MODEL 2: SUBCATEGORY PREDICTION MODEL
    # -------------------------------------------------------------
    if 'subcategory' in df.columns:
        print("\n--- 2. Training Subcategory Prediction Model ---")
        y_sub_raw = df['subcategory'].fillna('General Issue').astype(str)
        sub_counts = y_sub_raw.value_counts()
        strat_sub = y_sub_raw if (sub_counts.min() >= 2) else None
        X_sub_train, X_sub_test, y_sub_train, y_sub_test = train_test_split(
            X_cat, y_sub_raw, test_size=0.2, random_state=42, stratify=strat_sub
        )
        
        sub_pipeline = Pipeline([
            ('tfidf', TfidfVectorizer(ngram_range=(1, 2), token_pattern=r'(?u)\b\w+\b', max_features=10000, sublinear_tf=True)),
            ('clf', LogisticRegression(C=2.5, max_iter=300, tol=1e-3, random_state=42))
        ])
        sub_pipeline.fit(X_sub_train, y_sub_train)
        y_sub_pred = sub_pipeline.predict(X_sub_test)
        sub_report: Dict[str, Any] = cast(
            Dict[str, Any],
            classification_report(y_sub_test, y_sub_pred, output_dict=True, zero_division=0)
        )
        print(f"Subcategory Model Accuracy: {sub_report['accuracy'] * 100:.2f}%")
        
        joblib.dump(sub_pipeline, os.path.join(models_dir, "subcategory_model.joblib"))
        metrics["subcategory_model"] = {
            "accuracy": round(sub_report['accuracy'] * 100, 2),
            "macro_f1": round(sub_report['macro avg']['f1-score'] * 100, 2),
            "classes_count": len(sub_pipeline.classes_)
        }
        
        # Save subcategories taxonomy mapping
        taxonomy: Dict[str, List[str]] = {}
        for cat, grp in df.groupby('category'):
            taxonomy[cat] = sorted(list(grp['subcategory'].unique()))
        with open(os.path.join(models_dir, "taxonomy.json"), "w", encoding='utf-8') as f:
            json.dump(taxonomy, f, indent=2)

    # -------------------------------------------------------------
    # 3. MODEL 3: REAL ML COMPLAINT PRIORITY CLASSIFIER
    # -------------------------------------------------------------
    print("\n--- 3. Training Real ML Priority Prediction Model (LOW, MEDIUM, HIGH, CRITICAL) ---")
    
    risk_feature_cols = [
        'immediate_danger', 'life_threat', 'injury_reported', 'violence_detected',
        'fire_detected', 'electrical_hazard', 'child_safety_risk', 'women_safety_risk',
        'crime_detected', 'cyber_fraud', 'major_health_risk', 'disaster_detected',
        'accident_risk', 'public_infrastructure_risk', 'large_population_affected',
        'log_affected', 'duration_days', 'safety_score'
    ]
    
    categorical_cols = ['location_type', 'severity', 'category']
    
    priority_feature_cols = ['cleaned_text'] + categorical_cols + risk_feature_cols
    X_priority = df[priority_feature_cols]
    y_priority = df['priority']
    
    X_p_train, X_p_test, y_p_train, y_p_test = train_test_split(
        X_priority, y_priority, test_size=0.2, random_state=42, stratify=y_priority
    )
    
    preprocessor = ColumnTransformer(
        transformers=[
            ('text', TfidfVectorizer(ngram_range=(1, 2), max_features=8000, sublinear_tf=True), 'cleaned_text'),
            ('cat', OneHotEncoder(handle_unknown='ignore'), categorical_cols),
            ('num', StandardScaler(), risk_feature_cols)
        ]
    )
    
    priority_pipeline = Pipeline([
        ('preprocessor', preprocessor),
        ('clf', LogisticRegression(C=2.5, class_weight='balanced', max_iter=500, tol=1e-3, random_state=42))
    ])
    
    priority_pipeline.fit(X_p_train, y_p_train)
    y_p_pred = priority_pipeline.predict(X_p_test)
    
    p_report: Dict[str, Any] = cast(
        Dict[str, Any],
        classification_report(y_p_test, y_p_pred, output_dict=True, zero_division=0)
    )
    p_cm = confusion_matrix(y_p_test, y_p_pred, labels=["LOW", "MEDIUM", "HIGH", "CRITICAL"])
    
    print("\n==================================================")
    print("PRIORITY MODEL EVALUATION REPORT:")
    print("==================================================")
    print(classification_report(y_p_test, y_p_pred, zero_division=0))
    print("\nCONFUSION MATRIX (Labels: [LOW, MEDIUM, HIGH, CRITICAL]):")
    print(p_cm)
    print(f"\nCRITICAL Recall: {p_report['CRITICAL']['recall'] * 100:.2f}%")
    print(f"HIGH Recall:     {p_report['HIGH']['recall'] * 100:.2f}%")
    print(f"Macro F1 Score:  {p_report['macro avg']['f1-score'] * 100:.2f}%")
    print(f"Weighted F1:     {p_report['weighted avg']['f1-score'] * 100:.2f}%")
    print(f"Overall Accuracy:{p_report['accuracy'] * 100:.2f}%")
    print("==================================================\n")
    
    joblib.dump(priority_pipeline, os.path.join(models_dir, "priority_model.joblib"))
    
    metrics["priority_model"] = {
        "accuracy": round(p_report['accuracy'] * 100, 2),
        "macro_f1": round(p_report['macro avg']['f1-score'] * 100, 2),
        "weighted_f1": round(p_report['weighted avg']['f1-score'] * 100, 2),
        "critical_recall": round(p_report['CRITICAL']['recall'] * 100, 2),
        "high_recall": round(p_report['HIGH']['recall'] * 100, 2),
        "classes": ["LOW", "MEDIUM", "HIGH", "CRITICAL"],
        "confusion_matrix": p_cm.tolist(),
        "per_class_metrics": {
            cls: {
                "precision": round(p_report[cls]['precision'] * 100, 2),
                "recall": round(p_report[cls]['recall'] * 100, 2),
                "f1_score": round(p_report[cls]['f1-score'] * 100, 2),
                "support": p_report[cls]['support']
            }
            for cls in ["LOW", "MEDIUM", "HIGH", "CRITICAL"] if cls in p_report
        }
    }
    
    # -------------------------------------------------------------
    # 4. MODEL 4: DUPLICATE DETECTION TF-IDF VECTORIZER
    # -------------------------------------------------------------
    print("--- 4. Fitting Duplicate Detection TF-IDF Vectorizer ---")
    dup_vectorizer = TfidfVectorizer(ngram_range=(1, 2), token_pattern=r'(?u)\b\w+\b', max_features=15000, sublinear_tf=True)
    dup_vectorizer.fit(df['cleaned_text'])
    joblib.dump(dup_vectorizer, os.path.join(models_dir, "duplicate_vectorizer.joblib"))
    metrics["duplicate_engine"] = {
        "vocabulary_size": len(dup_vectorizer.vocabulary_),
        "similarity_algorithm": "Cosine Similarity + Haversine Geospatial Fusion"
    }
    
    # -------------------------------------------------------------
    # 5. MODEL 5: RESOLUTION TIME REGRESSION MODEL
    # -------------------------------------------------------------
    print("\n--- 5. Training Resolution Time Prediction Regressor ---")
    y_res = df['resolution_days']
    res_features = df[['category', 'priority', 'location_type', 'ward', 'affected_citizens', 'safety_score']]
    
    X_r_train, X_r_test, y_r_train, y_r_test = train_test_split(
        res_features, y_res, test_size=0.2, random_state=42
    )
    
    res_preprocessor = ColumnTransformer(
        transformers=[
            ('cat', OneHotEncoder(handle_unknown='ignore'), ['category', 'priority', 'location_type', 'ward']),
            ('num', StandardScaler(), ['affected_citizens', 'safety_score'])
        ]
    )
    
    res_pipeline = Pipeline([
        ('preprocessor', res_preprocessor),
        ('regressor', RandomForestRegressor(n_estimators=80, max_depth=12, random_state=42, n_jobs=1))
    ])
    
    res_pipeline.fit(X_r_train, y_r_train)
    y_r_pred = res_pipeline.predict(X_r_test)
    
    mae = mean_absolute_error(y_r_test, y_r_pred)
    r2 = r2_score(y_r_test, y_r_pred)
    print(f"Resolution Time Regressor MAE: {mae:.2f} days, R2 Score: {r2:.3f}")
    
    joblib.dump(res_pipeline, os.path.join(models_dir, "resolution_model.joblib"))
    metrics["resolution_model"] = {
        "mean_absolute_error_days": round(mae, 2),
        "r2_score": round(r2, 3),
        "algorithm": "RandomForestRegressor"
    }
    
    # -------------------------------------------------------------
    # 6. HELD-OUT GENERALIZATION BENCHMARK (evaluation_test_set.csv)
    # -------------------------------------------------------------
    if eval_df is not None and len(eval_df) > 0:
        X_eval = eval_df['complaint_text'].fillna('').apply(clean_text)
        y_eval = eval_df['expected_category'].map(lambda c: DEPARTMENT_NAME_NORMALIZATION.get(str(c), str(c)))
        y_eval_pred = cat_pipeline.predict(X_eval)
        eval_report: Dict[str, Any] = cast(
            Dict[str, Any],
            classification_report(y_eval, y_eval_pred, output_dict=True, zero_division=0)
        )
        print(f"\nHeld-out Evaluation Set ({len(eval_df)} unseen samples) Accuracy: {eval_report['accuracy'] * 100:.2f}% | Macro F1: {eval_report['macro avg']['f1-score'] * 100:.2f}%")
        metrics["heldout_evaluation"] = {
            "samples": len(eval_df),
            "accuracy": round(eval_report['accuracy'] * 100, 2),
            "macro_f1": round(eval_report['macro avg']['f1-score'] * 100, 2)
        }

    # Save overall metrics for Admin ML Inspector & Viva reporting
    metrics_path = os.path.join(models_dir, "model_metrics.json")
    with open(metrics_path, "w", encoding='utf-8') as f:
        json.dump(metrics, f, indent=2)
        
    print(f"\n[SUCCESS] All 5 ML models successfully trained and serialized to: {models_dir}")
    print(f"[SUCCESS] Real evaluation metrics saved to: {metrics_path}")

if __name__ == "__main__":
    train_all_models()

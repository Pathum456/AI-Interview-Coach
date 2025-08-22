from flask import Flask, request, jsonify
from flask_cors import CORS, cross_origin
import torch
import os
import json
from model import AnswerEvaluator, tokenize, encode_text
import base64
from io import BytesIO
from PIL import Image

app = Flask(__name__)
CORS(app)
app.config['CORS_HEADERS'] = 'Content-Type'

# Load dataset from JSON and build the question bank.
DATASET_PATH = os.path.join(os.path.dirname(__file__), "dataset.json")
if os.path.exists(DATASET_PATH):
    with open(DATASET_PATH, "r", encoding="utf-8") as f:
        dataset = json.load(f)
else:
    dataset = []

QUESTION_BANK = {}
for sample in dataset:
    category = sample.get("category", "General Interview")
    question = sample.get("question")
    if question:
        QUESTION_BANK.setdefault(category, []).append(question)

# Set model path.
MODEL_PATH = os.path.join(os.path.dirname(__file__), "model_state.pth")
if os.path.exists(MODEL_PATH):
    checkpoint = torch.load(MODEL_PATH, map_location=torch.device('cpu'))
    vocab = checkpoint["vocab"]
    embedding_dim = 50  # must match training settings
    vocab_size = len(vocab)
    model = AnswerEvaluator(vocab_size, embedding_dim)
    model.load_state_dict(checkpoint["state_dict"])
    model.eval()
else:
    raise ValueError("Model state file not found. Train the model first.")

MAX_LEN = 20

@app.route('/get_categories', methods=['GET'])
@cross_origin()
def get_categories():
    categories = list(QUESTION_BANK.keys())
    return jsonify({'categories': categories})

@app.route('/get_questions', methods=['GET'])
@cross_origin()
def get_questions():
    category = request.args.get('category', "General Interview")
    questions = QUESTION_BANK.get(category, [])
    if not questions:
        return jsonify({'error': f'No questions available for category {category}'}), 404
    return jsonify({'questions': questions})

@app.route('/evaluate', methods=['POST'])
@cross_origin()
def evaluate():
    data = request.get_json()
    question = data.get('question')
    answer = data.get('answer')
    if not question or not answer:
        return jsonify({'error': 'Both question and answer are required.'}), 400
    indices = encode_text(answer, vocab, MAX_LEN)
    input_tensor = torch.tensor([indices], dtype=torch.long)
    with torch.no_grad():
        score_pred = model(input_tensor).item()
    score_pred = max(0, min(score_pred, 10))
    # Return only the final confidential score.
    return jsonify({'score': score_pred})

@app.route('/check_cheating', methods=['POST'])
@cross_origin()
def check_cheating():
    data = request.get_json()
    image_data = data.get("image")
    if not image_data:
        return jsonify({"error": "No image data provided"}), 400

    # Remove the header (data:image/jpeg;base64, ...)
    header, encoded = image_data.split(',', 1)
    try:
        decoded = base64.b64decode(encoded)
        image = Image.open(BytesIO(decoded))
        # Here you would run your emotion detection / cheating model.
        # For demonstration, we simply set cheating to False.
        cheating_detected = False
        confidence = 0.0
        # Example: if the model detects suspicious emotions with high confidence,
        # set cheating_detected=True; adjust logic as needed.
        return jsonify({"cheating": cheating_detected, "confidence": confidence})
    except Exception as e:
        return jsonify({"error": str(e)}), 500

if __name__ == '__main__':
    app.run(debug=True)
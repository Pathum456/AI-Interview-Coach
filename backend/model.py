import torch
import torch.nn as nn
import torch.optim as optim
import json
import os

class AnswerEvaluator(nn.Module):
    def __init__(self, vocab_size, embedding_dim, hidden_dim=128):
        super(AnswerEvaluator, self).__init__()
        self.embedding = nn.Embedding(vocab_size, embedding_dim)
        # First hidden layer
        self.hidden1 = nn.Linear(embedding_dim, hidden_dim)
        self.dropout1 = nn.Dropout(p=0.3)
        # Second hidden layer
        self.hidden2 = nn.Linear(hidden_dim, hidden_dim)
        self.dropout2 = nn.Dropout(p=0.3)
        # Output layer
        self.out = nn.Linear(hidden_dim, 1)
    
    def forward(self, x):
        embeds = self.embedding(x)             # (batch, seq_length, embedding_dim)
        avg = embeds.mean(dim=1)                # (batch, embedding_dim)
        h1 = torch.relu(self.hidden1(avg))      # (batch, hidden_dim)
        h1 = self.dropout1(h1)
        h2 = torch.relu(self.hidden2(h1))       # (batch, hidden_dim)
        h2 = self.dropout2(h2)
        output = self.out(h2)                   # (batch, 1)
        return output

# Simple whitespace tokenizer.
def tokenize(text):
    return text.lower().split()

def build_vocab(dataset):
    vocab = {"<PAD>": 0, "<UNK>": 1}
    idx = 2
    for sample in dataset:
        text = sample["candidate_answer"]
        for token in tokenize(text):
            if token not in vocab:
                vocab[token] = idx
                idx += 1
    return vocab

def encode_text(text, vocab, max_len):
    tokens = tokenize(text)
    indices = [vocab.get(token, vocab["<UNK>"]) for token in tokens]
    if len(indices) < max_len:
        indices += [vocab["<PAD>"]] * (max_len - len(indices))
    else:
        indices = indices[:max_len]
    return indices

def load_dataset(json_path, vocab=None, max_len=20):
    with open(json_path, "r", encoding="utf-8") as f:
        dataset = json.load(f)
    if vocab is None:
        vocab = build_vocab(dataset)
    inputs = []
    targets = []
    for sample in dataset:
        text = sample["candidate_answer"]
        score = sample["score"]
        indices = encode_text(text, vocab, max_len)
        inputs.append(indices)
        targets.append([score])
    inputs = torch.tensor(inputs, dtype=torch.long)
    targets = torch.tensor(targets, dtype=torch.float)
    return inputs, targets, vocab

def train_model(json_path, num_epochs=2000, embedding_dim=50, hidden_dim=128, lr=0.001, max_len=20):
    inputs, targets, vocab = load_dataset(json_path, max_len=max_len)
    vocab_size = len(vocab)
    model = AnswerEvaluator(vocab_size, embedding_dim, hidden_dim)
    criterion = nn.MSELoss()
    optimizer = optim.Adam(model.parameters(), lr=lr)
    
    dataset_size = inputs.size(0)
    # Increase batch size to 128.
    batch_size = 128
    num_batches = (dataset_size + batch_size - 1) // batch_size
    
    for epoch in range(num_epochs):
        permutation = torch.randperm(dataset_size)
        epoch_loss = 0.0
        for i in range(num_batches):
            indices = permutation[i*batch_size:(i+1)*batch_size]
            batch_inputs = inputs[indices]
            batch_targets = targets[indices]
            
            optimizer.zero_grad()
            outputs = model(batch_inputs)
            loss = criterion(outputs, batch_targets)
            loss.backward()
            optimizer.step()
            epoch_loss += loss.item()
        if (epoch+1) % 100 == 0:
            print(f"Epoch {epoch+1}/{num_epochs}, Loss: {epoch_loss/num_batches:.4f}")
    return model, vocab

if __name__ == '__main__':
    json_path = os.path.join(os.path.dirname(__file__), "dataset.json")
    model, vocab = train_model(json_path, num_epochs=200000)
    torch.save({"state_dict": model.state_dict(), "vocab": vocab}, "model_state.pth")
    print("Model trained and saved as model_state.pth")
import os
import requests
import re
from html.parser import HTMLParser

MODELS = {
    "base_yolo_seg.pt": "1nBqyBvBUpxWCVbf8t82pJo79B893DNF5",
    "football_yolo_tuned.pt": "1WGsju-0OzeySBbJICXaoZa6L7x0-dM5R",
    "pass_model.pt": "1-sqaCPta4TfPG8s1a09F8hru9hbbCH34",
    "yolo26_ball_v1.pt": "1i4nxWBnH__dZ6w9VMHRhByLZN9rbdviy",
    "yolov8n.pt": "1CqrSyazga8EjxyxhnFWeuDfjHRf1XFzj",
}

DEST_FOLDER = "models"
BASE_URL = "https://drive.google.com/uc?export=download"


def _is_placeholder_id(file_id):
    if not file_id:
        return True
    upper = str(file_id).strip().upper()
    return upper.startswith("REPLACE_") or upper in {"TODO", "TBD"}

class DriveFormParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.form_action = None
        self.inputs = {}

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "form" and "action" in attrs:
            self.form_action = attrs["action"]
        if tag == "input" and "name" in attrs and "value" in attrs:
            self.inputs[attrs["name"]] = attrs["value"]

def download_file_from_google_drive(file_id, destination):
    session = requests.Session()
    response = session.get(BASE_URL, params={"id": file_id}, stream=True, timeout=60)
    if is_html(response):
        response = resolve_html_confirmation(session, response)
    if is_html(response):
        raise RuntimeError(f"Google Drive returned HTML instead of binary for {destination}")
    save_binary(response, destination)

def resolve_html_confirmation(session, response):
    html = response.text
    token = extract_cookie_token(response)
    if token:
        return session.get(
            BASE_URL,
            params={"id": extract_id(response.url), "confirm": token},
            stream=True,
            timeout=60
        )
    parser = DriveFormParser()
    parser.feed(html)
    if not parser.form_action or not parser.inputs:
        raise RuntimeError("Unable to resolve Google Drive confirmation form")
    action_url = parser.form_action
    if action_url.startswith("/"):
        action_url = "https://drive.google.com" + action_url
    return session.get(action_url, params=parser.inputs, stream=True, timeout=60)

def extract_cookie_token(response):
    for key, value in response.cookies.items():
        if key.startswith("download_warning"):
            return value
    return None

def extract_id(url):
    match = re.search(r"id=([^&]+)", url)
    return match.group(1) if match else None

def is_html(response):
    return "text/html" in response.headers.get("Content-Type", "").lower()

def save_binary(response, destination):
    total_bytes = 0
    print(f"Downloading: {os.path.basename(destination)}")
    with open(destination, "wb") as f:
        for chunk in response.iter_content(32768):
            if chunk:
                f.write(chunk)
                total_bytes += len(chunk)
    if os.path.getsize(destination) < 1024 * 1024:
        raise RuntimeError(f"Downloaded file is too small: {destination}")
    print(f"Saved: {destination} ({total_bytes / (1024 * 1024):.2f} MB)")

if __name__ == "__main__":
    os.makedirs(DEST_FOLDER, exist_ok=True)
    print("--- Starting AI-Skills Models Sync ---")
    for filename, file_id in MODELS.items():
        dest_path = os.path.join(DEST_FOLDER, filename)
        if os.path.exists(dest_path):
            print(f"Found: {filename}")
            continue

        if _is_placeholder_id(file_id):
            print(f"Skipped: {filename} (missing Google Drive file id)")
            continue

        download_file_from_google_drive(file_id, dest_path)
        print(f"Completed: {filename}")

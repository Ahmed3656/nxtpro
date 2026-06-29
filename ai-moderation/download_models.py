import os
import re
import html
import requests

MODELS = {
    "football_yolo_v11.pt": "1WGsju-0OzeySBbJICXaoZa6L7x0-dM5R",
    "xclip-3datasets-finetuned.pt": "1vpeWrF3tTHx0Es4klmYK4Y_KdhY_E-_l",
}

DEST_FOLDER = "models"
MIN_VALID_BYTES = 1024 * 1024


def extract_hidden_inputs(text: str) -> dict[str, str]:
    fields: dict[str, str] = {}
    for match in re.finditer(r'<input[^>]+type="hidden"[^>]*>', text):
        tag = match.group(0)
        name_match = re.search(r'name="([^"]+)"', tag)
        value_match = re.search(r'value="([^"]*)"', tag)
        if name_match:
            fields[html.unescape(name_match.group(1))] = html.unescape(value_match.group(1) if value_match else "")
    return fields


def extract_form_action(text: str) -> str | None:
    match = re.search(r'<form[^>]+id="download-form"[^>]+action="([^"]+)"', text)
    if not match:
        match = re.search(r'<form[^>]+action="([^"]+)"', text)
    return html.unescape(match.group(1)) if match else None


def get_confirm_token(response: requests.Response) -> str | None:
    for key, value in response.cookies.items():
        if key.startswith("download_warning"):
            return value
    return None


def validate_download(destination: str) -> None:
    size = os.path.getsize(destination)

    with open(destination, "rb") as f:
        first = f.read(128).lstrip()

    if first.startswith(b"<") or size < MIN_VALID_BYTES:
        try:
            with open(destination, "rb") as f:
                preview = f.read(300).decode("utf-8", errors="replace")
        except Exception:
            preview = "<unable to read preview>"

        os.remove(destination)
        raise RuntimeError(
            f"Downloaded file is not a valid model: {destination} "
            f"({size} bytes). Preview: {preview[:250]}"
        )


def save_response_content(response: requests.Response, destination: str) -> None:
    response.raise_for_status()

    chunk_size = 1024 * 1024
    print(f"Downloading to {destination}...", flush=True)

    with open(destination, "wb") as f:
        for chunk in response.iter_content(chunk_size):
            if chunk:
                f.write(chunk)

    validate_download(destination)
    print(f"Done: {os.path.getsize(destination) / (1024 * 1024):.1f} MiB")


def download_file_from_google_drive(file_id: str, destination: str) -> None:
    session = requests.Session()
    url = "https://docs.google.com/uc?export=download"

    response = session.get(url, params={"id": file_id}, stream=True)
    token = get_confirm_token(response)

    if token:
        response = session.get(
            url,
            params={"id": file_id, "confirm": token},
            stream=True,
        )
        save_response_content(response, destination)
        return

    content_type = response.headers.get("content-type", "")
    text = ""
    if "text/html" in content_type:
        text = response.text

    if text and "download-form" in text:
        action = extract_form_action(text)
        fields = extract_hidden_inputs(text)

        if not action:
            raise RuntimeError("Google Drive warning page did not include a form action.")

        response = session.get(action, params=fields, stream=True)
        save_response_content(response, destination)
        return

    save_response_content(response, destination)


if __name__ == "__main__":
    os.makedirs(DEST_FOLDER, exist_ok=True)

    print("--- Starting Moderation Models Download ---")
    for filename, file_id in MODELS.items():
        dest_path = os.path.join(DEST_FOLDER, filename)

        if os.path.exists(dest_path):
            try:
                validate_download(dest_path)
                print(f"{filename} already exists and looks valid. Skipping.")
                continue
            except Exception as e:
                print(f"{filename} exists but is invalid: {e}")
                print("Re-downloading...")

        download_file_from_google_drive(file_id, dest_path)

"""Create development configuration without overwriting existing secrets."""

import secrets
from pathlib import Path

root = Path(__file__).resolve().parents[1]
template = (root / ".env.example").read_text(encoding="utf-8")
password = secrets.token_urlsafe(32)
try:
    with (root / ".env").open("x", encoding="utf-8") as output:
        output.write(template.replace("POSTGRES_PASSWORD=\n", f"POSTGRES_PASSWORD={password}\n"))
except FileExistsError:
    print("Existing .env kept unchanged.")

"""Recreate the English fallback clips with FFmpeg, Flite SLT and libmp3lame."""

import base64
import json
import subprocess
from pathlib import Path

PHRASES = {
    "low light": "Low light. Check the camera view.",
    "overexposure": "Image too bright. Check exposure.",
    "low detail": "Low detail. Check camera focus.",
    "scene change": "Scene change. Review the camera view.",
    "within threshold": "Within threshold.",
}


def encode(text):
    audio = subprocess.check_output(
        [
            "ffmpeg",
            "-nostdin",
            "-loglevel",
            "error",
            "-f",
            "lavfi",
            "-i",
            f"flite=text={text}:voice=slt",
            "-af",
            "silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.05,volume=1.35",
            "-c:a",
            "libmp3lame",
            "-b:a",
            "32k",
            "-f",
            "mp3",
            "-",
        ]
    )
    return base64.b64encode(audio).decode("ascii")


if __name__ == "__main__":
    target = Path(__file__).resolve().parents[1] / "frontend/src/inspection/voice.json"
    target.write_text(
        json.dumps({label: encode(text) for label, text in PHRASES.items()}, indent=2)
        + "\n"
    )

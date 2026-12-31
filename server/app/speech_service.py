"""Voice for Ask Aashray: speech to text and text to speech, both by Sarvam AI.

The API key stays on the server; the browser only talks to our own /api/ai routes.
"""
import logging
import re
from functools import lru_cache

import httpx

from app.config import SARVAM_API_KEY

log = logging.getLogger(__name__)

SARVAM_URL = "https://api.sarvam.ai"
SPEECH_TIMEOUT = 30  # seconds
STT_MODEL = "saaras:v4"
TTS_MODEL = "bulbul:v3"

# our language -> (Sarvam language, the voice Sarvam recommends for it)
VOICES = {"en": ("en-IN", "ishita"), "hi": ("hi-IN", "priya"), "gu": ("gu-IN", "priya")}
OUR_LANGUAGE = {code: language for language, (code, _) in VOICES.items()}

# What browsers record -> file extension
AUDIO_TYPES = {"audio/webm": "webm", "audio/ogg": "ogg", "audio/mp4": "mp4"}

# "₹54.2 L" is short on screen but must be read as "54.2 lakh rupees".
PRICE = re.compile(r"₹([\d.]+) (?:L|लाख|લાખ)(?!\w)")
SPOKEN_PRICE = {"en": r"\1 lakh rupees", "hi": r"\1 लाख रुपये", "gu": r"\1 લાખ રૂપિયા"}


class SpeechError(Exception):
    """Sarvam could not be used. The reason is in the server log."""


def ask_sarvam(path: str, **request) -> dict:
    if not SARVAM_API_KEY:
        log.warning("SARVAM_API_KEY is not set, so voice is off")
        raise SpeechError
    try:
        response = httpx.post(SARVAM_URL + path, headers={"api-subscription-key": SARVAM_API_KEY},
                              timeout=SPEECH_TIMEOUT, **request)
        if response.status_code == 402:
            log.warning("The Sarvam account has no credits left")
            raise SpeechError
        response.raise_for_status()
        return response.json()
    except httpx.HTTPStatusError as e:
        log.warning("Sarvam %s refused (%d)", path, e.response.status_code)
        raise SpeechError from None
    except (httpx.HTTPError, ValueError) as e:
        # Only the error type: the message could contain request details.
        log.warning("Sarvam %s failed (%s)", path, type(e).__name__)
        raise SpeechError from None


def transcribe(audio: bytes, audio_type: str) -> tuple[str, str | None]:
    """(text, language). Sarvam detects the language; None when it is not one we answer in."""
    answer = ask_sarvam(
        "/speech-to-text",
        data={"model": STT_MODEL, "mode": "transcribe", "language_code": "unknown"},
        files={"file": (f"speech.{AUDIO_TYPES[audio_type]}", audio, audio_type)},
    )
    return (answer.get("transcript") or "").strip(), OUR_LANGUAGE.get(answer.get("language_code"))


def spoken(text: str, language: str) -> str:
    text = PRICE.sub(SPOKEN_PRICE[language], text)
    return text.replace("…", ",")  # Sarvam says the word "ellipsis" for it


@lru_cache(maxsize=64)  # the same reply is only paid for once; errors are not cached
def speak(text: str, language: str) -> str:
    """The text as an MP3, base64 encoded."""
    code, speaker = VOICES[language]
    answer = ask_sarvam("/text-to-speech", json={
        "text": spoken(text, language),
        "language_code": code,
        "model": TTS_MODEL,
        "speaker": speaker,
        "output_audio_codec": "mp3",
    })
    audios = answer.get("audios")
    if not audios or not audios[0]:
        log.warning("Sarvam sent no audio")
        raise SpeechError
    return audios[0]

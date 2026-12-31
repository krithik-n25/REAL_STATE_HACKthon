import httpx
import pytest

from app import ai_service, speech_service
from tests.test_phase2 import assert_error

KEY = "sarvam-secret"
NO_VOICE = "The Aashray voice is not available right now"
NO_MIC = "Voice input is not available right now. Please type your question"
NOT_HEARD = "No speech was heard. Please try again"


@pytest.fixture(autouse=True)
def no_real_services(monkeypatch):
    monkeypatch.setattr(ai_service, "AI_API_KEY", "")
    monkeypatch.setattr(ai_service, "AI_API_KEY_FALLBACK", "")
    monkeypatch.setattr(speech_service, "SARVAM_API_KEY", KEY)
    speech_service.speak.cache_clear()


@pytest.fixture
def sarvam(monkeypatch):
    """sarvam(answer, status) fakes Sarvam and returns the list of calls."""
    def install(answer, status=200):
        calls = []

        def fake_post(url, **kwargs):
            calls.append((url, kwargs))
            if isinstance(answer, Exception):
                raise answer
            return httpx.Response(status, json=answer, request=httpx.Request("POST", url))

        monkeypatch.setattr(speech_service.httpx, "post", fake_post)
        return calls
    return install


def send_audio(client, data=b"sound", kind="audio/webm;codecs=opus"):
    return client.post("/api/ai/transcribe", files={"audio": ("speech", data, kind)})


@pytest.mark.parametrize("code, language", [
    ("hi-IN", "hi"), ("gu-IN", "gu"), ("en-IN", "en"), ("ta-IN", None), (None, None)])
def test_transcribe(client, sarvam, code, language):
    calls = sarvam({"transcript": " नमस्ते ", "language_code": code})
    r = send_audio(client)
    assert (r.status_code, r.json()) == (200, {"text": "नमस्ते", "language": language})
    url, sent = calls[0]
    assert url == "https://api.sarvam.ai/speech-to-text"
    assert sent["headers"] == {"api-subscription-key": KEY}
    assert sent["data"]["model"] == "saaras:v4"
    assert sent["files"]["file"] == ("speech.webm", b"sound", "audio/webm")


def test_transcribe_errors(client, sarvam):
    calls = sarvam({"transcript": "", "language_code": "hi-IN"})
    assert_error(client.post("/api/ai/transcribe"), 400, "audio is required")
    assert_error(send_audio(client, kind="image/png"), 400, "Only WebM, OGG or MP4 audio is allowed")
    assert_error(send_audio(client, b"x" * (5 * 1024 * 1024 + 1)), 400, "Audio must be smaller than 5 MB")
    assert_error(send_audio(client, b""), 400, NOT_HEARD)
    assert calls == []
    assert_error(send_audio(client), 400, NOT_HEARD)


@pytest.mark.parametrize("language, code, speaker, shown, spoken", [
    ("en", "en-IN", "ishita", "A-101 (₹54.2 L)… and 5 more.", "A-101 (54.2 lakh rupees), and 5 more."),
    ("hi", "hi-IN", "priya", "A-101 (₹54.2 लाख)।", "A-101 (54.2 लाख रुपये)।"),
    ("gu", "gu-IN", "priya", "A-101 (₹54.2 લાખ).", "A-101 (54.2 લાખ રૂપિયા)."),
])
def test_speak(client, sarvam, language, code, speaker, shown, spoken):
    calls = sarvam({"audios": ["bXAz"]})
    for _ in range(2):  # the second time comes from the cache
        r = client.post("/api/ai/speak", json={"text": shown, "language": language})
        assert (r.status_code, r.json()) == (200, {"audio": "bXAz", "mime": "audio/mpeg"})
    assert len(calls) == 1
    url, sent = calls[0]
    assert url == "https://api.sarvam.ai/text-to-speech"
    assert sent["json"] == {"text": spoken, "language_code": code, "model": "bulbul:v3",
                            "speaker": speaker, "output_audio_codec": "mp3"}


def test_speak_errors(client, sarvam):
    calls = sarvam({"audios": ["bXAz"]})
    assert_error(client.post("/api/ai/speak", json={"text": " "}), 400, "text is required")
    assert_error(client.post("/api/ai/speak", json={"text": "x" * 501}), 400,
                 "text is too long (max 500 characters)")
    assert client.post("/api/ai/speak", json={"text": "x", "language": "fr"}).status_code == 400
    assert calls == []


@pytest.mark.parametrize("answer, status", [
    ({"error": {"code": "insufficient_quota_error"}}, 402), ({}, 403), ({}, 429), ({}, 500),
    (httpx.ReadTimeout("slow"), 0), (httpx.ConnectError(f"failed for {KEY}"), 0),
])
def test_sarvam_problems(client, sarvam, caplog, answer, status):
    calls = sarvam(answer, status)
    replies = [send_audio(client)] + [client.post("/api/ai/speak", json={"text": "hi"}) for _ in range(2)]
    assert_error(replies[0], 503, NO_MIC)
    assert_error(replies[1], 503, NO_VOICE)
    assert len(calls) == 3  # a failure is not cached
    assert KEY not in caplog.text + "".join(r.text for r in replies)


def test_no_audio_in_the_answer(client, sarvam):
    sarvam({"audios": []})
    assert_error(client.post("/api/ai/speak", json={"text": "hi"}), 503, NO_VOICE)


def test_without_a_key(client, sarvam, monkeypatch):
    calls = sarvam({})
    monkeypatch.setattr(speech_service, "SARVAM_API_KEY", "")
    assert_error(send_audio(client), 503, NO_MIC)
    assert_error(client.post("/api/ai/speak", json={"text": "hi"}), 503, NO_VOICE)
    assert calls == []


@pytest.mark.parametrize("language", ["en", "hi", "gu"])
def test_reply_uses_the_spoken_language(client, language):
    # "2 BHK" alone says nothing about the language, so the spoken one decides.
    r = client.post("/api/ai/ask", json={"question": "2 BHK", "language": language}).json()
    assert r["language"] == language
    assert r["reply"].startswith(ai_service.FOUND[language].split("{")[0])


def test_unknown_spoken_language(client):
    assert client.post("/api/ai/ask", json={"question": "2 BHK", "language": "fr"}).status_code == 400

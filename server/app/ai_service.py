"""Turns a home buyer's question into search filters, and flats into a reply.

The AI only ever produces filters. Flats, prices and the reply text come from our database.
"""
import json
import logging
import re
import unicodedata

import httpx

from app.config import AI_API_KEY, AI_API_KEY_FALLBACK, AI_MODEL, AI_MODEL_FALLBACK
from app.pricing import round_half_up, total_price

log = logging.getLogger(__name__)

AI_TIMEOUT = 8  # seconds
AI_URL = "https://api.groq.com/openai/v1/chat/completions"

PROMPT = """You convert a home buyer's question (English, Hindi, Gujarati or mixed) into JSON filters.
Return ONLY JSON with keys: bhk (1|2|3|null), min_price (rupees int|null), max_price (rupees int|null),
floor_min (int|null), floor_max (int|null), facing ("north"|"south"|"east"|"west"|null),
senior_friendly (true|false), available_only (true), language ("en"|"hi"|"gu").
1 lakh = 100000, 1 crore = 10000000.
A price is max_price, also with "under", "ni andar", "ke andar", "se kam", "thi ochu", "sudhi", "tak".
It is min_price only with "above", "more than", "upar", "thi vadhu", "se zyada".
'ground floor' = floor_max 0. 'low floor' = floor_max 2.
Elderly / senior / wheelchair / बुजुर्ग / વડીલ → senior_friendly true.
language = the language the buyer writes in, also when typed in English letters:
Gujarati words like "ni andar", "che", "ketla", "joie", "malse", "thi ochu" → "gu".
Hindi words like "ke andar", "chahiye", "se kam", "dikhao", "mein" → "hi".
"lakh", "crore" and "BHK" are used in every language, so they decide nothing.
Never invent anything else. Question: """


# ---------- Language ----------
GUJARATI_WORDS = re.compile(r"\b(ni andar|chh?e|ketla|joie|malse|thi ochu)\b", re.I)
HINDI_WORDS = re.compile(r"\b(chahiye|ke andar|se kam|dikhao|mein)\b", re.I)


def detect_language(q: str) -> str:
    if re.search(r"[\u0A80-\u0AFF]", q):
        return "gu"
    if re.search(r"[\u0900-\u097F]", q):
        return "hi"
    if GUJARATI_WORDS.search(q):
        return "gu"
    if HINDI_WORDS.search(q):
        return "hi"
    return "en"


# ---------- Keyword parser (works without any AI) ----------
# No \b next to Gujarati/Hindi words: their vowel signs are not "word" characters for regex.
NUMBER = r"(\d+(?:\.\d+)?)"
UNIT = r"(lakhs?|lacs?|l\b|લાખ|लाख|crores?|cr\b|કરોડ|करोड)"
MONEY = re.compile(rf"{NUMBER}\s*{UNIT}|(?<![\d.])(\d{{6,}})")
RANGE = re.compile(rf"{NUMBER}\s*{UNIT}?\s*(?:to|-|–|and|thi|se|થી|से)\s*{NUMBER}\s*{UNIT}")
# A price is a maximum unless one of these stands right before or right after it.
MIN_BEFORE = re.compile(
    r"(?<!not )(?<!no )\b(?:above|over|more than|at least|minimum|min)\s*(?:rs\.?|₹)?\s*$")
MIN_AFTER = re.compile(
    r"^\s*(?:(?:thi|se|ni|ke)?\s*(?:upar|vadhu|zyada|jyada)\b|(?:and|or)\s+(?:above|more)\b"
    r"|(?:થી|ની)?\s*(?:વધુ|વધારે|ઉપર)|(?:से|के)?\s*(?:ज़?्यादा|ऊपर|अधिक))")
SENIOR = re.compile(r"senior|elderly|wheelchair|vadil|bu[zj]urg|વડીલ|બુઝુર્ગ|बुज़?ुर्ग")
FACING = {
    "north": re.compile(r"\b(?:north|uttar)\b|ઉત્તર|उत्तर"),
    "south": re.compile(r"\b(?:south|dakshin)\b|દક્ષિણ|दक्षिण"),
    "east": re.compile(r"\b(?:east|purv)\b|પૂર્વ|पूर्व"),
    "west": re.compile(r"\b(?:west|pashchim)\b|પશ્ચિમ|पश्चिम"),
}


def rupees(number: str, unit: str) -> int:
    is_crore = unit.startswith(("cr", "કરોડ", "करोड"))
    return round_half_up(float(number) * (10_000_000 if is_crore else 100_000))


def parse_prices(q: str) -> tuple[int | None, int | None]:
    low = high = None
    between = RANGE.search(q)
    if between:
        a, a_unit, b, b_unit = between.groups()
        low, high = rupees(a, a_unit or b_unit), rupees(b, b_unit)
    else:
        for m in MONEY.finditer(q):
            amount = int(m[3]) if m[3] else rupees(m[1], m[2])
            if MIN_BEFORE.search(q[: m.start()]) or MIN_AFTER.search(q[m.end():]):
                low = amount
            else:
                high = amount
    low, high = low or None, high or None  # "0 lakh" is not a price
    if low and high and low >= high:
        low = None  # impossible range: keep the budget
    return low, high


def fallback_parse(q: str) -> dict:
    # NFC gives every Hindi/Gujarati letter one spelling; "50,00,000" becomes "5000000".
    q = unicodedata.normalize("NFC", q).lower()
    q = re.sub(r"(?<=\d),(?=\d)", "", q)

    bhk = re.search(r"(?<!\d)([1-3])\s*-?\s*bhk", q)
    min_price, max_price = parse_prices(q)
    floor_max = None
    if re.search(r"\bground\b|ગ્રાઉન્ડ|ग्राउंड|ग्राउन्ड", q):
        floor_max = 0
    elif re.search(r"\blow(?:er)? floor", q):
        floor_max = 2
    return {
        "bhk": int(bhk[1]) if bhk else None,
        "min_price": min_price,
        "max_price": max_price,
        "floor_min": None,
        "floor_max": floor_max,
        "facing": next((name for name, words in FACING.items() if words.search(q)), None),
        "senior_friendly": bool(SENIOR.search(q)),
        "available_only": True,
    }


# ---------- Groq ----------
def ai_accounts() -> list[tuple[str, str]]:
    """(key, model) pairs that are set in .env, in the order we try them."""
    pairs = [(AI_API_KEY, AI_MODEL), (AI_API_KEY_FALLBACK, AI_MODEL_FALLBACK)]
    return [(key, model) for key, model in pairs if key]


def ask_groq(q: str, key: str, model: str):
    response = httpx.post(
        AI_URL,
        headers={"Authorization": f"Bearer {key}"},
        json={
            "model": model,
            "messages": [{"role": "user", "content": PROMPT + q}],
            "temperature": 0,
            "response_format": {"type": "json_object"},
        },
        timeout=AI_TIMEOUT,
    )
    response.raise_for_status()
    return json.loads(response.json()["choices"][0]["message"]["content"])


def llm_parse(q: str):
    """The AI's raw JSON answer. Not trusted yet: understand() checks it."""
    *earlier, last = ai_accounts()
    for number, (key, model) in enumerate(earlier, start=1):
        try:
            return ask_groq(q, key, model)
        except httpx.HTTPStatusError as e:
            # Refused at once (429 = limit reached), so there is time for the next key.
            # A timeout is not caught here: the buyer should not wait twice.
            log.warning("AI key %d refused (%d), trying the next key", number, e.response.status_code)
    return ask_groq(q, *last)


def clean_filters(raw) -> dict:
    """Strict check of the AI's answer. Raises ValueError when anything is wrong."""
    if not isinstance(raw, dict):
        raise ValueError("answer is not an object")

    def whole_number(key: str, smallest: int) -> int | None:
        value = raw.get(key)
        # type() and not isinstance(): True counts as an int in Python.
        if value is not None and (type(value) is not int or value < smallest):
            raise ValueError(f"bad {key}")
        return value

    filters = {
        "bhk": whole_number("bhk", 1),
        "min_price": whole_number("min_price", 1),
        "max_price": whole_number("max_price", 1),
        "floor_min": whole_number("floor_min", 0),
        "floor_max": whole_number("floor_max", 0),
        "facing": raw.get("facing"),
        "senior_friendly": raw.get("senior_friendly") or False,
        "available_only": True,
    }
    if filters["bhk"] not in (None, 1, 2, 3):
        raise ValueError("bad bhk")
    if filters["facing"] not in (None, "north", "south", "east", "west"):
        raise ValueError("bad facing")
    if not isinstance(filters["senior_friendly"], bool):
        raise ValueError("bad senior_friendly")
    low, high = filters["min_price"], filters["max_price"]
    if low is not None and high is not None and low >= high:
        raise ValueError("bad price range")
    low, high = filters["floor_min"], filters["floor_max"]
    if low is not None and high is not None and low > high:
        raise ValueError("bad floor range")
    return filters


def understand(q: str) -> tuple[dict, str, str]:
    """(filters, language, source). Never fails: any AI problem means the keyword parser."""
    language = detect_language(q)
    if ai_accounts():
        try:
            raw = llm_parse(q)
            filters = clean_filters(raw)
            if raw.get("language") in ("en", "hi", "gu"):
                language = raw["language"]
            return filters, language, "ai"
        except Exception as e:
            # Only the error type: the message could contain request details.
            log.warning("AI failed (%s), using the keyword parser", type(e).__name__)
    return fallback_parse(q), language, "fallback"


# ---------- Reply ----------
SHOWN_FLATS = 5

NO_FLATS = {
    "en": "No flats match. Try a bigger budget or another BHK.",
    "hi": "कोई फ्लैट नहीं मिला। बजट बढ़ाकर या दूसरा BHK आज़माएँ।",
    "gu": "કોઈ ફ્લેટ મળ્યો નથી. બજેટ વધારીને અથવા બીજો BHK અજમાવો.",
}
FOUND = {
    "en": "Found {n} flats for you: {flats}",
    "hi": "आपके लिए {n} फ्लैट मिले: {flats}",
    "gu": "તમારા માટે {n} ફ્લેટ મળ્યા: {flats}",
}
MORE = {"en": "… and {more} more.", "hi": "… और {more} और।", "gu": "… અને બીજા {more}."}
END = {"en": ".", "hi": "।", "gu": "."}
LAKH = {"en": "L", "hi": "लाख", "gu": "લાખ"}


def build_reply(language: str, units: list) -> str:
    """units = rows from our database, so the reply can't contain an invented flat or price."""
    if not units:
        return NO_FLATS[language]
    flats = ", ".join(
        f"{u['unit_no']} (₹{round_half_up(total_price(u) / 10_000) / 10:.1f} {LAKH[language]})"
        for u in units[:SHOWN_FLATS]
    )
    reply = FOUND[language].format(n=len(units), flats=flats)
    if language == "en" and len(units) == 1:
        reply = reply.replace("1 flats", "1 flat", 1)
    more = len(units) - SHOWN_FLATS
    return reply + (MORE[language].format(more=more) if more > 0 else END[language])

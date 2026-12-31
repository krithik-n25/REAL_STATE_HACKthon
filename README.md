<div align="center">

<img src="docs/images/hero.jpg" alt="Aashray home page: the name Aashray over a lamp-lit courtyard with carved wooden pillars" width="100%">

<br><br>

<img src="client/public/favicon.svg" alt="" width="64">

# Aashray

### *A Little help, A better Life*

**Honest home buying in 3D.**<br>
Real area. True price. No double booking. Pay only against proof.

ગુજરાતી &nbsp;·&nbsp; हिन्दी &nbsp;·&nbsp; English

<br>

![React 19](https://img.shields.io/badge/React_19-F6C28B?style=flat-square&logo=react&logoColor=141414)
![Three.js](https://img.shields.io/badge/Three.js-F6C28B?style=flat-square&logo=threedotjs&logoColor=141414)
![FastAPI](https://img.shields.io/badge/FastAPI-E9A25F?style=flat-square&logo=fastapi&logoColor=141414)
![SQLite](https://img.shields.io/badge/SQLite-E9A25F?style=flat-square&logo=sqlite&logoColor=141414)
![Python 3.11+](https://img.shields.io/badge/Python_3.11+-6B3A26?style=flat-square&logo=python&logoColor=white)

[**Four promises**](#four-promises) &nbsp;·&nbsp;
[**Tour**](#a-walk-through-aashray) &nbsp;·&nbsp;
[**Journey**](#from-first-look-to-front-door) &nbsp;·&nbsp;
[**Run it**](#run-it) &nbsp;·&nbsp;
[**Under the hood**](#under-the-hood)

</div>

<br>

*Aashray* (આશ્રય) means **shelter**. Buying one in India often starts with an inflated area, a price that keeps growing, and instalments paid on trust. Aashray puts the whole building on screen, flat by flat, and shows the buyer the truth before asking for a rupee.

<br>

## Four promises

| | The usual way | With Aashray |
|:--|:--|:--|
| **Real area** | Flats sold on "super" area | The carpet area you can actually use, and the price per sq ft of it |
| **True price** | GST, stamp duty and parking appear later | One total with every charge included, from the first look |
| **No double booking** | Two buyers, one flat | A 15-minute hold, and a database that refuses a second booking |
| **Proof, then payment** | Pay by the calendar | No demand letter until the engineer uploads a photo of the finished stage |

<br>

## A walk through Aashray

### The live tower

Every flat in the building, live. Green is free, amber is on hold, red is sold, and see-through floors are still being built. Book a flat in one window and it turns red in the next within seconds.

<img src="docs/images/live-tower.jpg" alt="Two courtyard-style towers in 3D with each flat coloured by its status" width="100%">

<br>

<table>
<tr>
<td width="50%" valign="top">
<img src="docs/images/honest-flat-card.jpg" alt="A flat selected in the tower, with its details and floor plan alongside">
<h4>The honest flat card</h4>
Tap a flat for its real area, full price breakdown and floor plan. It can also read itself aloud.
</td>
<td width="50%" valign="top">
<img src="docs/images/walk-inside.jpg" alt="The furnished interior of a flat in 3D">
<h4>Walk inside</h4>
Open the floor plan as a furnished 3D home, before a single wall is up.
</td>
</tr>
<tr>
<td width="50%" valign="top">
<img src="docs/images/ask-aashray.jpg" alt="A Gujarati question answered in Gujarati, with the matching flats listed">
<h4>Ask Aashray</h4>
Type or speak: <em>"2BHK 60 lakh ni andar?"</em> The answer comes back in your language and the tower shows only the flats that match.
</td>
<td width="50%" valign="top">
<img src="docs/images/senior-mode.jpg" alt="Senior Mode with larger text and stronger contrast">
<h4>Senior Citizen Mode</h4>
One switch for larger text, stronger contrast, and only the easy-access flats: low floor, near the lift.
</td>
</tr>
<tr>
<td width="50%" valign="top">
<img src="docs/images/slim-tower.jpg" alt="An eighteen-floor slim tower in 3D">
<h4>Every building has a face</h4>
Courtyard, modern glass, brick classic or slim tower. Six demo buildings are pinned on a map of India, and an admin can add more.
</td>
<td width="50%" valign="top">
<img src="docs/images/my-home.jpg" alt="The My Home page showing step 9 of 10 and the amount paid so far">
<h4>My Home</h4>
Always one clear next step, with every payment, receipt and letter in one place, ready to print.
</td>
</tr>
</table>

<br>

## From first look to front door

Ten steps, modelled on how a home is really bought in India.

```mermaid
flowchart TB
    subgraph S1 ["Look, then decide"]
        direction LR
        A["1 · Explore"] --> B["2 · Book a<br>free visit"] --> C["3 · Visit<br>with OTP"] --> D["4 · Satisfied?<br>Say yes"] --> E["5 · Token<br>₹51,000"]
    end
    subgraph S2 ["Make it yours"]
        direction LR
        F["6 · Allotment<br>letter"] --> G["7 · Agreement<br>for Sale"] --> H["8 · Payment<br>plan"] --> I["9 · Stage<br>payments"] --> J["10 · Possession"]
    end
    S1 --> S2

    classDef look fill:#F4EBDD,stroke:#E9A25F,color:#141414
    classDef book fill:#F6C28B,stroke:#E9A25F,color:#141414
    classDef home fill:#A9533A,stroke:#6B3A26,color:#FFFFFF
    class A,B,C,D look
    class E,F,G,H,I book
    class J home
    style S1 fill:none,stroke:#E9A25F
    style S2 fill:none,stroke:#E9A25F
```

The rules protect the buyer at each step:

- **Visit before money.** Booking opens only after a visit to that building and a clear "yes".
- **A token you can take back.** Full refund within 15 days, as long as the agreement amount is unpaid.
- **10% before the agreement, never more.** Token plus agreement amount equals exactly the RERA limit.
- **Loans within RBI limits.** Up to 90%, 80% or 75% of the property cost, depending on the loan size.
- **Your share first, then the bank's.** Each demand letter shows who pays what.

<br>

## Run it

You need [Node.js](https://nodejs.org) 20.19+ or 22.12+, and [uv](https://docs.astral.sh/uv/).

**1. Backend**, on port 5000

```bash
cd server
uv sync
uv run python -m app.seed
uv run uvicorn app.main:app --reload --port 5000
```

> [!WARNING]
> `app.seed` deletes the local database and creates fresh demo data. Run it the first time, or whenever you want a clean start.

**2. Frontend**, in a second terminal

```bash
cd client
npm install
npm run dev
```

**3.** Open **http://localhost:5173**

### Demo logins

Each account works only on its own role's login page.

| Role | Email | Password | Try this |
|:--|:--|:--|:--|
| **Buyer** | `riya@aashray.in` | `buyer@123` | Start fresh: book a visit, then a flat |
| **Buyer** | `arjun@aashray.in` | `buyer@123` | Already at step 9: see payments and documents |
| **Site Engineer** | `engineer@aashray.in` | `engineer@123` | Verify a stage with a photo |
| **Admin** | `admin@aashray.in` | `admin@123` | Issue letters, or add a building |

> [!TIP]
> Logins are kept per browser tab. Open a buyer and an admin side by side and watch each step reach the other.

### Optional settings

The app runs without any keys. To turn on AI and voice, copy `server/.env.example` to `server/.env`:

| Variable | What it does | Without it |
|:--|:--|:--|
| `AI_API_KEY`, `AI_MODEL` | Understands questions, through [Groq](https://groq.com) | A built-in parser answers instead |
| `AI_API_KEY_FALLBACK`, `AI_MODEL_FALLBACK` | Takes over when the first key is refused | The built-in parser takes over |
| `SARVAM_API_KEY` | Voice questions and replies, through [Sarvam AI](https://www.sarvam.ai) | No microphone input; replies use the device's voice |
| `JWT_SECRET` | Signs logins | A demo value. Set your own before deploying |

To try the frontend with no backend, copy `client/.env.example` to `client/.env`. It turns on mock data; set `VITE_USE_MOCK=false` to go back to the real server.

<br>

## Under the hood

```mermaid
flowchart LR
    U(["Buyer · Engineer · Admin"]) --> C["<b>client</b><br>React · Three.js · Leaflet"]
    C -->|"JSON over /api"| S["<b>server</b><br>FastAPI"]
    S --> D[("SQLite")]
    S -.->|"optional"| G["Groq<br>questions to filters"]
    S -.->|"optional"| V["Sarvam AI<br>speech"]

    classDef ours fill:#F6C28B,stroke:#E9A25F,color:#141414
    classDef soft fill:#F4EBDD,stroke:#E9A25F,color:#141414
    class C,S ours
    class U,D,G,V soft
```

**How the promises are kept**

| Promise | In the code |
|:--|:--|
| One true price | Every total comes from a single module: [`pricing.py`](server/app/pricing.py) |
| No double booking | A locked transaction plus a unique index on confirmed bookings: [`bookings.py`](server/app/routers/bookings.py), [`schema.sql`](server/app/schema.sql) |
| Proof before payment | The server rejects a demand for any stage without a photo: [`payment_demands.py`](server/app/routers/payment_demands.py) |
| An AI that can't invent flats | The model only produces search filters; flats, prices and replies come from the database: [`ai_service.py`](server/app/ai_service.py) |

**Where things live**

```text
client/src/
  pages/        one file per screen
  components/   tower/ · flat/ · map/ and shared UI
  api/          the only place that talks to the server
  styles/       theme.css holds every colour and font
server/
  app/          routers, pricing, payments, AI and voice
  tests/        the backend test suite
CONTRACT.md     data shapes, endpoints and rules
```

**Run the tests**

```bash
cd server
uv run pytest
```

With the server running, interactive API docs are at http://localhost:5000/docs. The full agreement between frontend and backend is in [CONTRACT.md](CONTRACT.md).

<br>

## The look

The palette comes from the courtyard at the top of this page: plaster walls, evening lamps, terracotta and teak.

<img src="docs/images/palette.svg" alt="Palette: lime plaster, lamp glow, peach, amber, terracotta and carved teak" width="100%">

**Poppins** for headings, *Playfair Display* for the italic accents, and Inter for everything you read.

<br>

## Good to know

Aashray is a hackathon prototype. Buildings, people and tax rates are demo values. No real money moves: payments are recorded by reference number. The visit OTP can be skipped for the demo.

<br>

<div align="center">

**Aashray**<br>
<em>A Little help, A better Life</em>

</div>
